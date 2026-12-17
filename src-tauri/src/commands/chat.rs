use tauri::{AppHandle, Emitter, State};

use super::chat_helpers::{
    apply_load_params, apply_tools, build_chat_body, chat_done_payload, finish_reason_from_chunk,
    is_first_output, message_json, no_output_error, resolve_model_for_server, strip_precision,
    usage_from_chunk, ChatMessage, GenerationSettings, ModelLoadParams, ReplyUsage,
    ToolCallAccumulator,
};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex as StdMutex};
use tauri::Manager;

/// Cancel flag shared between the cancel command and a streaming loop.
type CancelFlag = Arc<AtomicBool>;

/// Registry entry: stream id → its cancel flag.
type CancelEntry = (String, CancelFlag);

/// Per-request cancel flags. `chat_completion` registers a flag before
/// streaming and removes it when done; `cancel_chat_completion` flips all
/// registered flags, and each streaming loop aborts on the next chunk.
static CANCEL_FLAGS: std::sync::LazyLock<StdMutex<Vec<CancelEntry>>> =
    std::sync::LazyLock::new(|| StdMutex::new(Vec::new()));

fn lock_cancel_flags() -> Result<std::sync::MutexGuard<'static, Vec<CancelEntry>>, String> {
    CANCEL_FLAGS
        .lock()
        .map_err(|_| "chat cancel registry is unavailable".to_string())
}

/// Removes a stream's cancel flag when the stream ends, including on early errors.
struct CancelGuard(String);

impl Drop for CancelGuard {
    fn drop(&mut self) {
        if let Ok(mut flags) = lock_cancel_flags() {
            flags.retain(|(id, _)| *id != self.0);
        }
    }
}

/// Request the in-flight chat completion to stop at the next chunk boundary.
#[tauri::command]
pub async fn cancel_chat_completion() -> Result<(), String> {
    let flags = lock_cancel_flags()?;
    for (_, flag) in flags.iter() {
        flag.store(true, Ordering::SeqCst);
    }
    eprintln!(
        "[chat] cancel requested for {} in-flight stream(s)",
        flags.len()
    );
    Ok(())
}

/// Load a model into the GenieX server by sending a minimal chat request.
/// The server loads models on-demand; this warmup triggers that loading.
/// Returns the refreshed ServerStatus after loading completes.
#[tauri::command]
pub async fn load_model(
    state: State<'_, super::AppState>,
    run_state: State<'_, super::benchmark_runner::BenchmarkRunState>,
    model: String,
    base_url: Option<String>,
    load: Option<ModelLoadParams>,
) -> Result<super::server::ServerStatus, String> {
    super::benchmark_runner::ensure_no_active_run(&run_state)?;
    let resolved_base = base_url.unwrap_or_else(|| super::constants::DEFAULT_BASE_URL.into());
    let clean_model = strip_precision(&model);

    eprintln!(
        "[load] loading model '{}' (stripped: '{}')",
        model, clean_model
    );

    // Parse port from the base URL for the returned status
    let port: u16 = resolved_base
        .rsplit(':')
        .next()
        .and_then(|s| s.parse::<u16>().ok())
        .unwrap_or(super::constants::DEFAULT_PORT);

    let url = format!("{}/v1/chat/completions", resolved_base);
    let mut body = serde_json::json!({
        "model": clean_model,
        "messages": [{"role": "user", "content": "hi"}],
        "max_tokens": 1,
        "stream": false,
    });
    // The warmup must load with the same parameters as chat, or the first message reloads the model.
    apply_load_params(&mut body, &load.unwrap_or_default());

    let response = state
        .http_client
        .post(&url)
        .timeout(std::time::Duration::from_secs(
            super::constants::HTTP_TIMEOUT_SECS,
        ))
        .header("Content-Type", "application/json")
        .json(&body)
        .send()
        .await
        .map_err(|e| format!("Failed to connect to server at {url}: {e}"))?;

    let status = response.status();
    if !status.is_success() {
        let text = response.text().await.unwrap_or_default();
        eprintln!("[load] server error: {} {}", status, text);
        return Err(format!("Server returned {status}: {text}"));
    }

    eprintln!("[load] model '{}' loaded successfully", clean_model);

    // Refresh server status to reflect newly loaded models
    let models = super::server::fetch_loaded_models(&state.http_client, &resolved_base).await?;

    // Verify the model actually appears in the loaded list
    let found = models
        .iter()
        .any(|m| m == clean_model || m.starts_with(&format!("{}:", clean_model)));
    if !found {
        return Err(format!(
            "Model '{}' does not appear loaded on the server. Loaded models: {:?}",
            clean_model, models
        ));
    }

    Ok(super::server::ServerStatus {
        running: true,
        port,
        models,
    })
}

/// Unload all models by stopping the GenieX server on `port`: this app's own child and, on Windows, any
/// `geniex.exe` left listening there by an earlier app run (its model stays in memory otherwise).
/// The server has no per-model unload endpoint, so this is the only option.
#[tauri::command]
pub async fn unload_all_models(
    state: tauri::State<'_, super::AppState>,
    run_state: tauri::State<'_, super::benchmark_runner::BenchmarkRunState>,
    port: Option<u16>,
) -> Result<super::server::ServerStatus, String> {
    super::benchmark_runner::ensure_no_active_run(&run_state)?;
    eprintln!("[unload] stopping server to unload all models");
    let serve_port = port.unwrap_or(super::constants::DEFAULT_PORT);
    super::server::unload_server(&state, serve_port).await
}

/// Stream a chat completion from the GenieX OpenAI-compatible API.
/// Emits `chat-chunk` events for each streamed token, `chat-tool-calls` when the model calls
/// tools (before `chat-done`), and `chat-done` when finished. `tools` are OpenAI tool objects;
/// when none are given the request carries no `tools`.
// Each argument is a separate Tauri IPC field; bundling them would change the frontend contract.
#[allow(clippy::too_many_arguments)]
#[tauri::command]
pub async fn chat_completion(
    app: AppHandle,
    state: State<'_, super::AppState>,
    messages: Vec<ChatMessage>,
    settings: GenerationSettings,
    model: Option<String>,
    base_url: Option<String>,
    stream_id: String,
    tools: Option<Vec<serde_json::Value>>,
) -> Result<(), String> {
    super::benchmark_runner::ensure_no_active_run(&app.state())?;
    let resolved_base = base_url.unwrap_or_else(|| super::constants::DEFAULT_BASE_URL.into());
    let url = format!("{}/v1/chat/completions", resolved_base);

    eprintln!(
        "[chat] called: model={:?}, messages={}, tools={}, url={}",
        model,
        messages.len(),
        tools.as_ref().map_or(0, Vec::len),
        url
    );

    let mut messages_json = request_messages(&messages, settings.system_prompt.as_deref());

    // Resolve model name — strip precision if present, or auto-detect from server
    let model_name = resolve_request_model(&state, model.as_deref(), &resolved_base).await;
    if let Some(ref m) = model_name {
        eprintln!("[chat] sending model '{}' to server", m);
    } else {
        eprintln!("[chat] WARNING: no model resolved");
    }

    apply_think_token(
        &mut messages_json,
        model_name.as_deref(),
        settings.think == Some(true),
    )
    .await;

    let mut body = build_chat_body(messages_json, model_name, &settings);
    apply_tools(&mut body, tools.as_deref().unwrap_or_default());

    // Time-to-first-output limit. It covers the wait for response headers and the
    // wait for the first chunk with content or a finish_reason. Once output has
    // started, the stream runs with no time limit (no per-request `.timeout()`,
    // which would also cut the body).
    let limit_secs = super::constants::HTTP_TIMEOUT_SECS;
    let first_output_by = tokio::time::Instant::now() + std::time::Duration::from_secs(limit_secs);

    let cancel_flag: CancelFlag = Arc::new(AtomicBool::new(false));
    lock_cancel_flags()?.push((stream_id.clone(), Arc::clone(&cancel_flag)));
    // Deregisters on every exit path below, including `?` errors.
    let _cancel_guard = CancelGuard(stream_id.clone());

    let send = state
        .http_client
        .post(&url)
        .header("Content-Type", "application/json")
        .json(&body)
        .send();
    let response = match unless_cancelled(&cancel_flag, bounded(send, Some(first_output_by))).await
    {
        None => {
            emit_cancelled(&app, &stream_id);
            return Ok(());
        }
        Some(Err(_elapsed)) => return Err(no_output_error(&url, limit_secs)),
        Some(Ok(sent)) => {
            sent.map_err(|e| format!("Failed to connect to GenieX server at {url}: {e}"))?
        }
    };

    let response = success_response(response).await?;
    let limit = FirstOutputLimit {
        by: first_output_by,
        secs: limit_secs,
        url: &url,
    };
    read_reply(&app, &stream_id, &cancel_flag, response, limit).await
}

/// When a reply's first output must arrive. `secs` and `url` go into the error if it does not.
#[derive(Clone, Copy)]
struct FirstOutputLimit<'a> {
    by: tokio::time::Instant,
    secs: u64,
    url: &'a str,
}

/// The messages as the request carries them: the chat messages, with the system prompt first when
/// one is set and not empty.
fn request_messages(
    messages: &[ChatMessage],
    system_prompt: Option<&str>,
) -> Vec<serde_json::Value> {
    let mut messages_json: Vec<serde_json::Value> = messages.iter().map(message_json).collect();
    if let Some(sp) = system_prompt {
        if !sp.is_empty() {
            messages_json.insert(
                0,
                serde_json::json!({
                    "role": "system",
                    "content": sp
                }),
            );
        }
    }
    messages_json
}

/// The model a request names, with its precision stripped. Without one, the first model the server
/// has loaded. `None` when neither is known.
async fn resolve_request_model(
    state: &super::AppState,
    model: Option<&str>,
    base_url: &str,
) -> Option<String> {
    match resolve_model_for_server(model) {
        Some(name) => Some(name),
        None => super::server::fetch_loaded_models(&state.http_client, base_url)
            .await
            .ok()
            .and_then(|models| models.into_iter().next())
            .map(|id| strip_precision(&id).to_string()),
    }
}

/// Sets the think token in the messages when the model's template reads it from the prompt, not
/// the `enable_think` field. A template such as Gemma 4's does.
async fn apply_think_token(
    messages_json: &mut Vec<serde_json::Value>,
    model_name: Option<&str>,
    think: bool,
) {
    let token_template = match model_name {
        Some(name) => super::capabilities::summary_for(name)
            .await
            .map(|summary| summary.think_token)
            .unwrap_or(false),
        None => false,
    };
    if token_template {
        super::chat_helpers::set_think_token(messages_json, think);
    }
}

/// The response when the server answered with success. Otherwise the error the webview shows, with
/// the server's body.
async fn success_response(response: reqwest::Response) -> Result<reqwest::Response, String> {
    let status = response.status();
    eprintln!("[chat] server response status: {}", status);

    if status.is_success() {
        return Ok(response);
    }
    let text = response.text().await.unwrap_or_default();
    eprintln!("[chat] server error: {} {}", status, text);
    Err(format!("Server returned {status}: {text}"))
}

/// What a streamed reply has gathered so far, folded in chunk by chunk.
#[derive(Default)]
struct ReplyState {
    chunk_count: u32,
    /// Set from the server's `finish_reason` ("stop", "length", ...) when it arrives.
    finish_reason: Option<String>,
    /// Exact token counts from the usage chunk, sent just before `[DONE]`.
    reply_usage: Option<ReplyUsage>,
    /// Tool calls folded from the `delta.tool_calls` of every chunk.
    tool_calls: ToolCallAccumulator,
    /// False until the first content, tool-call or finish_reason chunk; then the limit is lifted.
    answered: bool,
}

/// Whether the SSE loop goes on after a line. `Stop` means the reply has ended, by `[DONE]` or a
/// cancel, and its events are already out.
enum LineFlow {
    Continue,
    Stop,
}

/// Reads the SSE body and emits its events, until `[DONE]`, a cancel, or the end of the stream.
async fn read_reply(
    app: &AppHandle,
    stream_id: &str,
    cancel_flag: &CancelFlag,
    response: reqwest::Response,
    limit: FirstOutputLimit<'_>,
) -> Result<(), String> {
    use futures_util::StreamExt;

    let mut stream = response.bytes_stream();
    // Bytes, not text: a character split across two network chunks is decoded only once its line is complete.
    let mut buffer: Vec<u8> = Vec::new();
    let mut reply = ReplyState::default();

    loop {
        let deadline = if reply.answered { None } else { Some(limit.by) };
        let next = match unless_cancelled(cancel_flag, bounded(stream.next(), deadline)).await {
            None => {
                emit_cancelled(app, stream_id);
                return Ok(());
            }
            Some(Err(_elapsed)) => return Err(no_output_error(limit.url, limit.secs)),
            Some(Ok(next)) => next,
        };
        let Some(chunk_result) = next else { break };
        let chunk = chunk_result.map_err(|e| format!("Stream error: {e}"))?;
        buffer.extend_from_slice(&chunk);

        // Process complete SSE lines
        while let Some(line) = pop_sse_line(&mut buffer) {
            let flow = handle_sse_line(app, stream_id, cancel_flag, &line, &mut reply);
            if matches!(flow, LineFlow::Stop) {
                return Ok(());
            }
        }

        // Cancel checked between network chunks too — a user stop should not
        // wait for more tokens to arrive over the wire.
        if cancel_flag.load(Ordering::SeqCst) {
            emit_cancelled(app, stream_id);
            return Ok(());
        }
    }

    // Stream ended without `[DONE]`; report whatever finish reason was seen.
    finish_reply(app, stream_id, &reply);
    Ok(())
}

/// Handles one SSE line: skips blanks, stops on a cancel, ends the reply on `[DONE]`, and folds
/// any JSON chunk into the reply.
fn handle_sse_line(
    app: &AppHandle,
    stream_id: &str,
    cancel_flag: &CancelFlag,
    line: &str,
    reply: &mut ReplyState,
) -> LineFlow {
    let trimmed = line.trim();
    if trimmed.is_empty() {
        return LineFlow::Continue;
    }

    if cancel_flag.load(Ordering::SeqCst) {
        emit_cancelled(app, stream_id);
        return LineFlow::Stop;
    }

    let Some(data) = trimmed.strip_prefix("data:") else {
        return LineFlow::Continue;
    };
    let data = data.trim();
    if data == "[DONE]" {
        eprintln!("[chat] stream complete: {} chunks", reply.chunk_count);
        finish_reply(app, stream_id, reply);
        return LineFlow::Stop;
    }

    // Parse the SSE JSON chunk
    if let Ok(parsed) = serde_json::from_str::<serde_json::Value>(data) {
        fold_chunk(app, stream_id, &parsed, reply);
    }
    LineFlow::Continue
}

/// Folds one parsed SSE chunk into the reply, and emits each content delta as `chat-chunk`.
fn fold_chunk(
    app: &AppHandle,
    stream_id: &str,
    parsed: &serde_json::Value,
    reply: &mut ReplyState,
) {
    if is_first_output(parsed) {
        reply.answered = true;
    }
    reply.tool_calls.absorb_chunk(parsed);
    if let Some(reason) = finish_reason_from_chunk(parsed) {
        reply.finish_reason = Some(reason);
    }
    if let Some(usage) = usage_from_chunk(parsed) {
        reply.reply_usage = Some(usage);
    }
    if let Some(choices) = parsed["choices"].as_array() {
        for choice in choices {
            if let Some(delta) = choice.get("delta") {
                if let Some(content) = delta["content"].as_str() {
                    if !content.is_empty() {
                        reply.chunk_count += 1;
                        let _ = app.emit(
                            "chat-chunk",
                            serde_json::json!({
                                "streamId": stream_id,
                                "content": content,
                            }),
                        );
                    }
                }
            }
        }
    }
}

/// Ends a reply: the tool calls folded so far, then `chat-done` with the finish reason and usage.
fn finish_reply(app: &AppHandle, stream_id: &str, reply: &ReplyState) {
    emit_tool_calls(app, stream_id, &reply.tool_calls);
    let _ = app.emit(
        "chat-done",
        chat_done_payload(stream_id, reply.finish_reason.as_deref(), reply.reply_usage),
    );
}

/// Emit `chat-tool-calls` for the calls streamed so far, if there are any.
fn emit_tool_calls(app: &AppHandle, stream_id: &str, tool_calls: &ToolCallAccumulator) {
    if let Some(payload) = tool_calls.event_payload(stream_id) {
        let _ = app.emit("chat-tool-calls", payload);
    }
}

/// Tell the frontend a stream was stopped by the user.
fn emit_cancelled(app: &AppHandle, stream_id: &str) {
    eprintln!("[chat] stream {stream_id} cancelled by user");
    let _ = app.emit(
        "chat-done",
        chat_done_payload(stream_id, Some("cancelled"), None),
    );
}

/// Removes the first complete line (through its `\n`) from `pending` and decodes it. Bytes after
/// the last newline stay in `pending`, so a multi-byte character split across chunks decodes intact.
fn pop_sse_line(pending: &mut Vec<u8>) -> Option<String> {
    let newline_pos = pending.iter().position(|b| *b == b'\n')?;
    let line: Vec<u8> = pending.drain(..=newline_pos).collect();
    Some(String::from_utf8_lossy(&line).into_owned())
}

/// How often a waiting request re-checks its cancel flag.
const CANCEL_POLL: std::time::Duration = std::time::Duration::from_millis(100);

/// Await `fut`, failing with `Elapsed` if `deadline` passes first. `None` means no limit.
async fn bounded<F: std::future::Future>(
    fut: F,
    deadline: Option<tokio::time::Instant>,
) -> Result<F::Output, tokio::time::error::Elapsed> {
    match deadline {
        Some(at) => tokio::time::timeout_at(at, fut).await,
        None => Ok(fut.await),
    }
}

/// Await `fut`, returning `None` as soon as the cancel flag is set.
pub(super) async fn unless_cancelled<F: std::future::Future>(
    cancel: &AtomicBool,
    fut: F,
) -> Option<F::Output> {
    tokio::pin!(fut);
    loop {
        tokio::select! {
            out = &mut fut => return Some(out),
            _ = tokio::time::sleep(CANCEL_POLL) => {
                if cancel.load(Ordering::SeqCst) {
                    return None;
                }
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::{bounded, pop_sse_line, unless_cancelled};
    use std::sync::atomic::AtomicBool;

    /// Feeds `chunks` in order and collects every line that completes.
    fn lines_from_chunks(chunks: &[&[u8]]) -> Vec<String> {
        let mut pending = Vec::new();
        let mut lines = Vec::new();
        for chunk in chunks {
            pending.extend_from_slice(chunk);
            while let Some(line) = pop_sse_line(&mut pending) {
                lines.push(line);
            }
        }
        lines
    }

    #[test]
    fn multibyte_characters_split_across_chunks_decode_intact() {
        let text = "data: {\"content\":\"café €\"}\n";
        let bytes = text.as_bytes();
        // Split inside the 2-byte 'é' and inside the 3-byte '€'.
        let first_cut = text.find('é').unwrap_or(0) + 1;
        let second_cut = text.find('€').unwrap_or(0) + 2;
        let lines = lines_from_chunks(&[
            &bytes[..first_cut],
            &bytes[first_cut..second_cut],
            &bytes[second_cut..],
        ]);
        assert_eq!(lines, vec![text.to_string()]);
        assert!(!lines[0].contains('\u{FFFD}'));
    }

    #[test]
    fn unterminated_final_line_is_not_emitted() {
        let lines = lines_from_chunks(&[b"data: one\ndata: tw".as_slice(), b"o".as_slice()]);
        assert_eq!(lines, vec!["data: one\n".to_string()]);
    }

    #[tokio::test]
    async fn deadline_in_the_past_elapses_a_pending_wait() {
        let result = bounded(
            std::future::pending::<()>(),
            Some(tokio::time::Instant::now()),
        )
        .await;
        assert!(result.is_err());
    }

    #[tokio::test]
    async fn no_deadline_waits_for_the_value() {
        assert_eq!(bounded(async { 7 }, None).await.ok(), Some(7));
    }

    #[tokio::test]
    async fn cancel_flag_interrupts_a_pending_wait() {
        let flag = AtomicBool::new(true);
        let out = unless_cancelled(&flag, std::future::pending::<()>()).await;
        assert!(out.is_none());
    }

    #[tokio::test]
    async fn completed_wait_is_returned_when_not_cancelled() {
        let flag = AtomicBool::new(false);
        assert_eq!(unless_cancelled(&flag, async { 3 }).await, Some(3));
    }
}
