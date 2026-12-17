//! One run, pass by pass. Each step is one streamed chat request, sampled for its resources and saved
//! as it finishes. Conversation mode carries the history from one step to the next.

use super::events::{emit, emit_finished_step};
use super::keywords::evaluate_keywords;
use super::persist::{save_step, StepRow};
use super::plan::{Cursor, Plan, PlanStep};
use super::sampler::{summarize, Sampler};
use super::stream::{StepOutput, StreamReader};
use super::StartRunRequest;
use crate::commands::attachments::AttachmentKind;
use crate::commands::chat_helpers::{build_chat_body, strip_precision, GenerationSettings};
use crate::commands::AppState;
use sea_orm::DatabaseConnection;
use serde_json::{json, Value};
use std::sync::atomic::{AtomicBool, Ordering};
use std::time::{Duration, Instant};
use tauri::{AppHandle, Manager};

/// How often a waiting request checks whether the user cancelled.
const CANCEL_POLL: Duration = Duration::from_millis(200);
/// Longest one prompt may take before it is recorded as failed.
const STEP_TIMEOUT: Duration = Duration::from_secs(600);

/// Outcome of the whole run, written to the run row and the finished event.
pub(super) struct RunResult {
    pub(super) status: &'static str,
    pub(super) error: Option<String>,
    pub(super) total_memory: Option<u64>,
}

/// Runs every pass: warmup passes first (not counted), then the timed repetitions. Each pass goes
/// through the steps in order. Conversation mode carries the history from one step to the next
/// within a pass; a failed step stops the run there and the rest are recorded as skipped.
pub(super) async fn execute(
    app: &AppHandle,
    db: &DatabaseConnection,
    request: &StartRunRequest,
    plan: &Plan,
    cancel: &AtomicBool,
) -> RunResult {
    let client = app.state::<AppState>().http_client.clone();
    let pid = app
        .state::<AppState>()
        .server_process
        .lock()
        .ok()
        .and_then(|guard| *guard);
    let url = format!("http://127.0.0.1:{}/v1/chat/completions", request.port);
    let settings = match settings_for(request) {
        Ok(settings) => settings,
        Err(e) => {
            return RunResult {
                status: "failed",
                error: Some(e),
                total_memory: None,
            }
        }
    };
    let conversation = plan.mode == "conversation";
    let total_passes = plan.warmup_runs + plan.repetitions;
    let total_steps = plan.steps.len() as i32;

    let mut status = "completed";
    let mut error: Option<String> = None;
    let mut stop_rest = false;
    let mut total_memory = None;

    'passes: for pass in 0..total_passes {
        let mut history: Vec<Value> = Vec::new();
        for (index, step) in plan.steps.iter().enumerate() {
            let cursor = Cursor {
                pass,
                total_passes,
                index: index as i32,
                total_steps,
                is_warmup: pass < plan.warmup_runs,
            };
            if cancel.load(Ordering::SeqCst) {
                status = "cancelled";
                break 'passes;
            }
            if stop_rest {
                save_step(db, &request.run_id, cursor, step, StepRow::skipped()).await;
                emit(app, &request.run_id, cursor, step, "skipped", None);
                continue;
            }

            eprintln!(
                "[benchmark] run {}: pass {} step {} ({})",
                request.run_id,
                pass + 1,
                index + 1,
                step.prompt_name
            );
            emit(app, &request.run_id, cursor, step, "started", None);
            let user = user_message(step);
            let messages = if conversation {
                let mut messages = history.clone();
                messages.push(user.clone());
                messages
            } else {
                vec![user.clone()]
            };
            // The server takes the model without its precision suffix, as chat sends it.
            let model = strip_precision(&request.model_name).to_string();
            let body = build_chat_body(messages, Some(model), &settings);

            let sampler = Sampler::start(pid, request.port);
            let outcome = run_request(&client, &url, &body, cancel).await;
            let samples = sampler.finish().await;
            let resources = summarize(&samples);
            if resources.total_memory.is_some() {
                total_memory = resources.total_memory;
            }

            match outcome {
                Err(StepError::Cancelled) => {
                    status = "cancelled";
                    break 'passes;
                }
                Err(StepError::Failed(message)) => {
                    eprintln!("[benchmark] run {}: step failed: {message}", request.run_id);
                    save_step(
                        db,
                        &request.run_id,
                        cursor,
                        step,
                        StepRow::failed(&message, &resources),
                    )
                    .await;
                    emit(
                        app,
                        &request.run_id,
                        cursor,
                        step,
                        "failed",
                        Some(message.clone()),
                    );
                    if conversation {
                        stop_rest = true;
                        status = "failed";
                        error = Some(message);
                    }
                }
                Ok(output) => {
                    let keyword =
                        evaluate_keywords(&output.output, &step.keywords, &step.match_rule);
                    save_step(
                        db,
                        &request.run_id,
                        cursor,
                        step,
                        StepRow::completed(output.clone(), &resources, keyword),
                    )
                    .await;
                    emit_finished_step(app, &request.run_id, cursor, step, &output, keyword.passed);
                    if conversation {
                        history.push(user);
                        history.push(json!({ "role": "assistant", "content": output.output }));
                    }
                }
            }
        }
    }

    RunResult {
        status,
        error,
        total_memory,
    }
}

/// The message for one step: the prompt text, then its files. Text files are inlined with the
/// same `--- file: name ---` header the system prompt uses; images and audio become content parts.
pub(super) fn user_message(step: &PlanStep) -> Value {
    let mut text = step.prompt_text.clone();
    let mut media: Vec<Value> = Vec::new();
    for file in &step.attachments {
        match file.kind {
            AttachmentKind::Text => {
                if let Some(content) = &file.text {
                    text.push_str(&format!("\n\n--- file: {} ---\n{}", file.name, content));
                }
            }
            AttachmentKind::Image => {
                if let (Some(data), Some(mime)) = (&file.data, &file.mime) {
                    media.push(json!({
                        "type": "image_url",
                        "image_url": { "url": format!("data:{mime};base64,{data}") }
                    }));
                }
            }
            AttachmentKind::Audio => {
                if let Some(data) = &file.data {
                    let format = if file.mime.as_deref() == Some("audio/wav") {
                        "wav"
                    } else {
                        "mp3"
                    };
                    media.push(json!({
                        "type": "input_audio",
                        "input_audio": { "data": data, "format": format }
                    }));
                }
            }
        }
    }
    if media.is_empty() {
        return json!({ "role": "user", "content": text });
    }
    let mut parts = vec![json!({ "type": "text", "text": text })];
    parts.extend(media);
    json!({ "role": "user", "content": parts })
}

fn settings_for(request: &StartRunRequest) -> Result<GenerationSettings, String> {
    let mut value = match &request.load {
        Some(load) => {
            serde_json::to_value(load).map_err(|e| format!("invalid load settings: {e}"))?
        }
        None => json!({}),
    };
    let fields = value
        .as_object_mut()
        .ok_or_else(|| "load settings must be an object".to_string())?;
    fields.insert("temperature".into(), json!(request.temperature));
    fields.insert("topP".into(), json!(request.top_p));
    fields.insert("maxTokens".into(), json!(request.max_tokens));
    serde_json::from_value(value).map_err(|e| format!("invalid generation settings: {e}"))
}

enum StepError {
    Cancelled,
    Failed(String),
}

/// One streamed chat request. Timing starts when the request is sent. Stops on the cancel flag.
async fn run_request(
    client: &reqwest::Client,
    url: &str,
    body: &Value,
    cancel: &AtomicBool,
) -> Result<StepOutput, StepError> {
    let started = Instant::now();
    let mut response = client
        .post(url)
        .timeout(STEP_TIMEOUT)
        .json(body)
        .send()
        .await
        .map_err(|e| StepError::Failed(format!("request failed: {e}")))?;
    if !response.status().is_success() {
        return Err(StepError::Failed(format!(
            "the server returned {}",
            response.status()
        )));
    }

    let mut reader = StreamReader::new(started);
    loop {
        if cancel.load(Ordering::SeqCst) {
            return Err(StepError::Cancelled);
        }
        match tokio::time::timeout(CANCEL_POLL, response.chunk()).await {
            Err(_) => continue,
            Ok(Err(e)) => return Err(StepError::Failed(format!("stream failed: {e}"))),
            Ok(Ok(None)) => break,
            Ok(Ok(Some(bytes))) => reader.push(&bytes),
        }
    }
    Ok(reader.finish())
}
