use serde::{Deserialize, Serialize};
use std::collections::{BTreeMap, HashMap};

/// A single message in the chat. `content` is a plain string, or an array of content parts
/// (`text`, `image_url`, `input_audio`) for a message with attachments.
/// `tool_calls` (on an assistant turn) and `tool_call_id` / `name` (on a `tool` reply) keep the
/// OpenAI wire names, so the history can be sent back to the server unchanged.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ChatMessage {
    pub role: String,
    pub content: serde_json::Value,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub tool_calls: Option<serde_json::Value>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub tool_call_id: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub name: Option<String>,
}

/// The request JSON for one message. Tool fields are added only when they are set, so a plain
/// message is sent exactly as before.
pub(super) fn message_json(message: &ChatMessage) -> serde_json::Value {
    let mut json = serde_json::json!({
        "role": message.role,
        "content": message.content.clone(),
    });
    if let Some(ref calls) = message.tool_calls {
        json["tool_calls"] = calls.clone();
    }
    if let Some(ref id) = message.tool_call_id {
        json["tool_call_id"] = serde_json::json!(id);
    }
    if let Some(ref name) = message.name {
        json["name"] = serde_json::json!(name);
    }
    json
}

/// Offer `tools` to the model. An empty list leaves the body untouched, so no tools are sent.
/// `tool_choice` and `parallel_tool_calls` are never sent: the server does not force or forbid calls.
pub(super) fn apply_tools(body: &mut serde_json::Value, tools: &[serde_json::Value]) {
    if !tools.is_empty() {
        body["tools"] = serde_json::json!(tools);
    }
}

/// One tool call while its stream is still arriving. Arguments are concatenated as they come.
#[derive(Debug, Default, PartialEq, Eq)]
struct PartialToolCall {
    id: Option<String>,
    name: String,
    arguments: String,
}

/// Where a streamed call is kept. A call with an `index` is keyed by it. A call without one is keyed
/// by its place in the stream, so calls without an index keep their first-seen order.
#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord)]
enum CallKey {
    Index(u64),
    Sequence(usize),
}

impl CallKey {
    /// The id of a call that streamed none: `call_<index>`, or `call_seq_<n>` for a call without one.
    fn fallback_id(self) -> String {
        match self {
            Self::Index(index) => format!("call_{index}"),
            Self::Sequence(number) => format!("call_seq_{number}"),
        }
    }
}

/// Folds the `delta.tool_calls` entries of streamed chunks into whole calls. A call with an `index`
/// is keyed by it. A call without one is keyed by its `id`, and one without either continues the
/// most recent call. The server sends each call in one chunk, but the fold also handles a call
/// split across chunks.
#[derive(Debug, Default)]
pub(super) struct ToolCallAccumulator {
    calls: BTreeMap<CallKey, PartialToolCall>,
    /// The key of each call that streamed an id but no index.
    ids: HashMap<String, CallKey>,
    /// The call the most recent entry belonged to.
    last: Option<CallKey>,
}

impl ToolCallAccumulator {
    /// Add the tool-call deltas of one parsed SSE chunk. A name replaces the earlier one; argument
    /// strings are appended in order.
    pub(super) fn absorb_chunk(&mut self, parsed: &serde_json::Value) {
        let Some(choices) = parsed["choices"].as_array() else {
            return;
        };
        for entry in choices
            .iter()
            .filter_map(|choice| choice["delta"]["tool_calls"].as_array())
            .flatten()
        {
            let key = self.key_for(entry);
            self.last = Some(key);
            let call = self.calls.entry(key).or_default();
            if let Some(id) = entry["id"].as_str().filter(|id| !id.is_empty()) {
                call.id = Some(id.to_string());
            }
            if let Some(name) = entry["function"]["name"].as_str().filter(|n| !n.is_empty()) {
                call.name = name.to_string();
            }
            match &entry["function"]["arguments"] {
                serde_json::Value::String(text) => call.arguments.push_str(text),
                serde_json::Value::Null => {}
                other => call.arguments = other.to_string(),
            }
        }
    }

    /// The call an entry belongs to: its `index`; else its `id` (a new id starts a new call); else
    /// the most recent call, or a new one when there is none.
    fn key_for(&mut self, entry: &serde_json::Value) -> CallKey {
        if let Some(index) = entry["index"].as_u64() {
            return CallKey::Index(index);
        }
        // Calls are never removed, so the next sequence number is the current count.
        let next = CallKey::Sequence(self.calls.len());
        match entry["id"].as_str().filter(|id| !id.is_empty()) {
            Some(id) => *self.ids.entry(id.to_string()).or_insert(next),
            None => self.last.unwrap_or(next),
        }
    }

    /// Payload for the `chat-tool-calls` event, or `None` when no call was streamed. A call
    /// without an id gets a generated one (see `CallKey::fallback_id`).
    pub(super) fn event_payload(&self, stream_id: &str) -> Option<serde_json::Value> {
        if self.calls.is_empty() {
            return None;
        }
        let tool_calls: Vec<serde_json::Value> = self
            .calls
            .iter()
            .map(|(key, call)| {
                serde_json::json!({
                    "id": call.id.clone().unwrap_or_else(|| key.fallback_id()),
                    "name": call.name,
                    "arguments": call.arguments,
                })
            })
            .collect();
        Some(serde_json::json!({
            "streamId": stream_id,
            "toolCalls": tool_calls,
        }))
    }
}

/// Sampler / generation settings.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct GenerationSettings {
    pub temperature: Option<f64>,
    pub top_p: Option<f64>,
    pub top_k: Option<u32>,
    pub min_p: Option<f64>,
    pub repetition_penalty: Option<f64>,
    pub presence_penalty: Option<f64>,
    pub frequency_penalty: Option<f64>,
    pub max_tokens: Option<u32>,
    pub seed: Option<i64>,
    pub think: Option<bool>,
    /// GBNF grammar for constrained output. Sent inline; the server takes no file path.
    pub grammar_string: Option<String>,
    pub system_prompt: Option<String>,
    /// Model load parameters, sent with every request. The server reloads the model when they change.
    #[serde(flatten)]
    pub load: ModelLoadParams,
}

/// Load-time parameters the server keys its model cache on. Sent with the warmup and with
/// each chat request, so a model is loaded with the same parameters it is used with.
#[derive(Debug, Clone, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ModelLoadParams {
    pub nctx: Option<i32>,
    pub ngl: Option<i32>,
    /// `cpu`, `gpu`, `npu`, `hybrid`, or an explicit device list.
    pub compute: Option<String>,
    /// HTP power mode, for example `burst`.
    pub power_mode: Option<String>,
    /// Speculative decoding type, llama.cpp only. Empty or None disables it.
    pub spec_type: Option<String>,
    pub spec_draft_model: Option<String>,
    pub spec_n_max: Option<i32>,
    pub spec_n_min: Option<i32>,
    pub spec_p_min: Option<f32>,
}

/// Write the load parameters that are set into a request body, using the server's field names.
/// Empty strings are skipped so the server default applies.
pub(super) fn apply_load_params(body: &mut serde_json::Value, load: &ModelLoadParams) {
    if let Some(n) = load.nctx {
        body["nctx"] = serde_json::json!(n);
    }
    if let Some(n) = load.ngl {
        body["ngl"] = serde_json::json!(n);
    }
    if let Some(ref c) = load.compute.as_deref().filter(|s| !s.is_empty()) {
        body["compute"] = serde_json::json!(c);
    }
    if let Some(ref p) = load.power_mode.as_deref().filter(|s| !s.is_empty()) {
        body["power_mode"] = serde_json::json!(p);
    }
    if let Some(ref t) = load.spec_type.as_deref().filter(|s| !s.is_empty()) {
        body["spec_type"] = serde_json::json!(t);
    }
    if let Some(ref m) = load.spec_draft_model.as_deref().filter(|s| !s.is_empty()) {
        body["spec_draft_model"] = serde_json::json!(m);
    }
    if let Some(n) = load.spec_n_max {
        body["spec_n_max"] = serde_json::json!(n);
    }
    if let Some(n) = load.spec_n_min {
        body["spec_n_min"] = serde_json::json!(n);
    }
    if let Some(p) = load.spec_p_min {
        body["spec_p_min"] = serde_json::json!(p);
    }
}

/// Strip precision suffix from a model name.
/// e.g. "qualcomm/Qwen3-4B-Instruct-2507:W4A16" -> "qualcomm/Qwen3-4B-Instruct-2507"
pub(super) fn strip_precision(name: &str) -> &str {
    match name.rfind(':') {
        Some(pos) => &name[..pos],
        None => name,
    }
}

/// The precision suffix of a model name, the part `strip_precision` removes, for example `W4A16`.
/// None when the name has no suffix.
pub(super) fn precision_suffix(name: &str) -> Option<&str> {
    name.rfind(':')
        .map(|pos| &name[pos + 1..])
        .filter(|suffix| !suffix.is_empty())
}

/// Remove the model's thinking from `text`: closed `<think>` blocks, a lone closing tag and what
/// comes before it, and a block that never closed.
pub(super) fn strip_think(text: &str) -> String {
    const OPEN: &str = "<think>";
    const CLOSE: &str = "</think>";
    let mut rest = text.to_string();
    while let Some(start) = rest.find(OPEN) {
        let Some(length) = rest[start..].find(CLOSE) else {
            break;
        };
        rest.replace_range(start..start + length + CLOSE.len(), "");
    }
    if let Some(end) = rest.rfind(CLOSE) {
        rest = rest[end + CLOSE.len()..].to_string();
    }
    if let Some(start) = rest.find(OPEN) {
        rest.truncate(start);
    }
    rest
}

/// Resolve the model name to send to the server.
/// The chat server expects "org/repo" WITHOUT precision suffix.
pub(super) fn resolve_model_for_server(model: Option<&str>) -> Option<String> {
    match model {
        Some(m) if !m.is_empty() => {
            let clean = strip_precision(m);
            eprintln!("[chat] model resolved: input={:?} -> clean={}", m, clean);
            Some(clean.to_string())
        }
        _ => {
            eprintln!("[chat] no model provided or empty string");
            None
        }
    }
}

/// The token that switches thinking on in templates such as Gemma 4's. Those templates ignore the
/// `enable_think` field, so the token has to be in the prompt.
pub(super) const THINK_TOKEN: &str = "<|think|>";

/// Put the think token at the start of the system turn, where the template reads it. The first
/// message gets the token when it is a system turn with text; otherwise a system turn is added.
pub(super) fn with_think_token(messages: &mut Vec<serde_json::Value>) {
    if let Some(first) = messages.first_mut() {
        if first["role"] == "system" {
            if let Some(text) = first["content"].as_str() {
                first["content"] = serde_json::json!(format!("{THINK_TOKEN}\n{text}"));
                return;
            }
        }
    }
    messages.insert(
        0,
        serde_json::json!({ "role": "system", "content": THINK_TOKEN }),
    );
}

/// Whether a message's text (plain or in content parts) contains the think token.
fn mentions_think_token(message: &serde_json::Value) -> bool {
    match &message["content"] {
        serde_json::Value::String(text) => text.contains(THINK_TOKEN),
        serde_json::Value::Array(parts) => parts.iter().any(|part| {
            part["text"]
                .as_str()
                .is_some_and(|t| t.contains(THINK_TOKEN))
        }),
        _ => false,
    }
}

/// Removes the think token from every message's text, so a token typed into a message or the system
/// prompt cannot switch thinking on while the switch is off.
fn strip_think_token(messages: &mut [serde_json::Value]) {
    for message in messages.iter_mut() {
        match message["content"].clone() {
            serde_json::Value::String(text) if text.contains(THINK_TOKEN) => {
                message["content"] =
                    serde_json::json!(text.replace(THINK_TOKEN, "").trim_start_matches('\n'));
            }
            serde_json::Value::Array(mut parts) => {
                for part in parts.iter_mut() {
                    if let Some(text) = part["text"].as_str().filter(|t| t.contains(THINK_TOKEN)) {
                        part["text"] = serde_json::json!(text
                            .replace(THINK_TOKEN, "")
                            .trim_start_matches('\n'));
                    }
                }
                message["content"] = serde_json::Value::Array(parts);
            }
            _ => {}
        }
    }
}

/// Sets the think token for a template that reads it. On: the token is added once, unless a message
/// already has it. Off: it is removed everywhere.
pub(super) fn set_think_token(messages: &mut Vec<serde_json::Value>, think: bool) {
    if think {
        if !messages.iter().any(mentions_think_token) {
            with_think_token(messages);
        }
    } else {
        strip_think_token(messages);
    }
}

/// Build the JSON body for a chat completion request.
pub(super) fn build_chat_body(
    messages_json: Vec<serde_json::Value>,
    model_name: Option<String>,
    settings: &GenerationSettings,
) -> serde_json::Value {
    let mut body = serde_json::json!({
        "messages": messages_json,
        "stream": true,
        // The server sends a final usage chunk with the exact prompt and reply token counts.
        "stream_options": { "include_usage": true },
    });

    if let Some(ref m) = model_name {
        body["model"] = serde_json::json!(m);
    }

    if let Some(t) = settings.temperature {
        body["temperature"] = serde_json::json!(t);
    }
    if let Some(tp) = settings.top_p {
        body["top_p"] = serde_json::json!(tp);
    }
    if let Some(tk) = settings.top_k {
        body["top_k"] = serde_json::json!(tk);
    }
    if let Some(mp) = settings.min_p {
        body["min_p"] = serde_json::json!(mp);
    }
    if let Some(rp) = settings.repetition_penalty {
        body["repetition_penalty"] = serde_json::json!(rp);
    }
    if let Some(pp) = settings.presence_penalty {
        body["presence_penalty"] = serde_json::json!(pp);
    }
    if let Some(fp) = settings.frequency_penalty {
        body["frequency_penalty"] = serde_json::json!(fp);
    }
    if let Some(mt) = settings.max_tokens {
        body["max_tokens"] = serde_json::json!(mt);
    }
    if let Some(seed) = settings.seed {
        body["seed"] = serde_json::json!(seed);
    }
    if let Some(think) = settings.think {
        body["enable_think"] = serde_json::json!(think);
    }
    // Keep thinking inline in `content`: the UI splits `<think>` blocks out of the text, and the
    // server's default ("deepseek") would move them into `reasoning_content`, which the UI does not read.
    body["reasoning_format"] = serde_json::json!("none");

    apply_load_params(&mut body, &settings.load);
    if let Some(ref grammar) = settings.grammar_string.as_deref().filter(|s| !s.is_empty()) {
        body["grammar_string"] = serde_json::json!(grammar);
    }

    body
}

/// Return the `finish_reason` of a streamed SSE chunk, if the server set one.
/// Intermediate chunks carry `null` or omit the field, which yields `None`.
pub(super) fn finish_reason_from_chunk(parsed: &serde_json::Value) -> Option<String> {
    parsed["choices"]
        .as_array()?
        .iter()
        .find_map(|choice| choice["finish_reason"].as_str())
        .map(str::to_string)
}

/// Exact token counts the server reports for one reply. The prompt count covers the whole request:
/// the system prompt, the history, the files and the images.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub(super) struct ReplyUsage {
    pub prompt_tokens: u64,
    pub completion_tokens: u64,
}

/// The usage of a streamed SSE chunk, if it is the usage chunk. The chunk has `usage` and no choices.
pub(super) fn usage_from_chunk(parsed: &serde_json::Value) -> Option<ReplyUsage> {
    let usage = parsed.get("usage").filter(|u| u.is_object())?;
    Some(ReplyUsage {
        prompt_tokens: usage["prompt_tokens"].as_u64()?,
        completion_tokens: usage["completion_tokens"].as_u64()?,
    })
}

/// Payload for the `chat-done` event. `finish_reason` is the server's value,
/// or `"cancelled"` when the user stopped the stream; `None` serializes as null. `usage` is null
/// when the server did not report counts, such as after a stop.
pub(super) fn chat_done_payload(
    stream_id: &str,
    finish_reason: Option<&str>,
    usage: Option<ReplyUsage>,
) -> serde_json::Value {
    serde_json::json!({
        "streamId": stream_id,
        "finishReason": finish_reason,
        "promptTokens": usage.map(|u| u.prompt_tokens),
        "completionTokens": usage.map(|u| u.completion_tokens),
    })
}

/// True when a streamed SSE chunk is the first real output: it carries non-empty
/// `content`, a non-empty `tool_calls` delta or a `finish_reason`. Role-only and empty chunks do not count.
pub(super) fn is_first_output(parsed: &serde_json::Value) -> bool {
    parsed["choices"].as_array().is_some_and(|choices| {
        choices.iter().any(|choice| {
            choice["delta"]["content"]
                .as_str()
                .is_some_and(|content| !content.is_empty())
                || choice["delta"]["tool_calls"]
                    .as_array()
                    .is_some_and(|calls| !calls.is_empty())
                || choice["finish_reason"].is_string()
        })
    })
}

/// Error shown when no output started within the first-output limit.
pub(super) fn no_output_error(url: &str, limit_secs: u64) -> String {
    format!("No response started within {limit_secs} s from GenieX server at {url}")
}

#[cfg(test)]
mod tests {
    use super::{
        apply_tools, build_chat_body, chat_done_payload, finish_reason_from_chunk, is_first_output,
        message_json, no_output_error, precision_suffix, strip_precision, strip_think,
        usage_from_chunk, ChatMessage, GenerationSettings, ModelLoadParams, ReplyUsage,
        ToolCallAccumulator,
    };

    fn plain_message(role: &str, content: serde_json::Value) -> ChatMessage {
        ChatMessage {
            role: role.into(),
            content,
            tool_calls: None,
            tool_call_id: None,
            name: None,
        }
    }

    #[test]
    fn chat_message_without_tool_fields_serializes_as_before() {
        let message = plain_message("user", serde_json::json!("hi"));
        let json = serde_json::to_value(&message).expect("serialize");
        assert_eq!(json, serde_json::json!({"role": "user", "content": "hi"}));
        assert_eq!(
            message_json(&message),
            serde_json::json!({"role": "user", "content": "hi"})
        );
    }

    #[test]
    fn chat_message_reads_and_writes_tool_fields() {
        let raw = serde_json::json!({
            "role": "assistant",
            "content": "",
            "tool_calls": [{"id": "c1", "type": "function", "function": {"name": "f", "arguments": "{}"}}]
        });
        let message: ChatMessage = serde_json::from_value(raw.clone()).expect("parse");
        assert_eq!(message.tool_calls, raw.get("tool_calls").cloned());
        assert!(message.tool_call_id.is_none());
        assert_eq!(message_json(&message)["tool_calls"], raw["tool_calls"]);

        let reply: ChatMessage = serde_json::from_value(serde_json::json!({
            "role": "tool",
            "content": "file list",
            "tool_call_id": "c1",
            "name": "list_directory"
        }))
        .expect("parse reply");
        let json = message_json(&reply);
        assert_eq!(json["tool_call_id"], "c1");
        assert_eq!(json["name"], "list_directory");
        assert!(json.get("tool_calls").is_none());
    }

    #[test]
    fn apply_tools_sets_tools_only_when_some_are_given() {
        let tool = serde_json::json!({"type": "function", "function": {"name": "f"}});
        let mut body = serde_json::json!({"stream": true});
        apply_tools(&mut body, std::slice::from_ref(&tool));
        assert_eq!(body["tools"], serde_json::json!([tool]));
        assert!(body.get("tool_choice").is_none());
        assert!(body.get("parallel_tool_calls").is_none());

        let mut empty = serde_json::json!({"stream": true});
        apply_tools(&mut empty, &[]);
        assert!(empty.get("tools").is_none());
    }

    #[test]
    fn tool_calls_arriving_whole_in_one_chunk_are_one_call() {
        let chunk = serde_json::json!({"choices": [{"delta": {"tool_calls": [{
            "index": 0,
            "id": "call_a",
            "type": "function",
            "function": {"name": "read_text_file", "arguments": "{\"path\":\"C:\\\\notes.txt\"}"}
        }]}}]});
        let mut calls = ToolCallAccumulator::default();
        calls.absorb_chunk(&chunk);
        let payload = calls.event_payload("s1").expect("one call");
        assert_eq!(payload["streamId"], "s1");
        assert_eq!(payload["toolCalls"][0]["id"], "call_a");
        assert_eq!(payload["toolCalls"][0]["name"], "read_text_file");
        assert_eq!(
            payload["toolCalls"][0]["arguments"],
            "{\"path\":\"C:\\\\notes.txt\"}"
        );
        assert_eq!(payload["toolCalls"].as_array().map(Vec::len), Some(1));
    }

    #[test]
    fn arguments_split_across_chunks_are_joined() {
        let first = serde_json::json!({"choices": [{"delta": {"tool_calls": [{
            "index": 0, "id": "c1", "function": {"name": "list_directory", "arguments": "{\"pa"}
        }]}}]});
        let second = serde_json::json!({"choices": [{"delta": {"tool_calls": [{
            "index": 0, "function": {"arguments": "th\": \"C:\\\\\"}"}
        }]}, "finish_reason": "tool_calls"}]});
        let mut calls = ToolCallAccumulator::default();
        calls.absorb_chunk(&first);
        calls.absorb_chunk(&second);
        let payload = calls.event_payload("s1").expect("one call");
        assert_eq!(payload["toolCalls"].as_array().map(Vec::len), Some(1));
        assert_eq!(payload["toolCalls"][0]["id"], "c1");
        assert_eq!(payload["toolCalls"][0]["name"], "list_directory");
        assert_eq!(
            payload["toolCalls"][0]["arguments"],
            "{\"path\": \"C:\\\\\"}"
        );
    }

    #[test]
    fn two_calls_with_different_indexes_stay_apart_in_index_order() {
        let chunk = serde_json::json!({"choices": [{"delta": {"tool_calls": [
            {"index": 1, "id": "c2", "function": {"name": "read_text_file", "arguments": "{\"path\":\"b\"}"}},
            {"index": 0, "id": "c1", "function": {"name": "list_directory", "arguments": "{\"path\":\"a\"}"}}
        ]}}]});
        let mut calls = ToolCallAccumulator::default();
        calls.absorb_chunk(&chunk);
        let payload = calls.event_payload("s1").expect("two calls");
        let list = payload["toolCalls"].as_array().expect("array");
        assert_eq!(list.len(), 2);
        assert_eq!(list[0]["id"], "c1");
        assert_eq!(list[0]["name"], "list_directory");
        assert_eq!(list[1]["id"], "c2");
        assert_eq!(list[1]["arguments"], "{\"path\":\"b\"}");
    }

    #[test]
    fn call_without_id_gets_a_generated_one() {
        let chunk = serde_json::json!({"choices": [{"delta": {"tool_calls": [
            {"index": 3, "function": {"name": "list_directory", "arguments": "{}"}}
        ]}}]});
        let mut calls = ToolCallAccumulator::default();
        calls.absorb_chunk(&chunk);
        let payload = calls.event_payload("s1").expect("one call");
        assert_eq!(payload["toolCalls"][0]["id"], "call_3");
    }

    #[test]
    fn calls_without_index_but_with_distinct_ids_stay_two() {
        let chunk = serde_json::json!({"choices": [{"delta": {"tool_calls": [
            {"id": "c1", "function": {"name": "list_directory", "arguments": "{\"path\":\"a\"}"}},
            {"id": "c2", "function": {"name": "read_text_file", "arguments": "{\"path\":\"b\"}"}}
        ]}}]});
        let mut calls = ToolCallAccumulator::default();
        calls.absorb_chunk(&chunk);
        let payload = calls.event_payload("s1").expect("two calls");
        let list = payload["toolCalls"].as_array().expect("array");
        assert_eq!(list.len(), 2);
        assert_eq!(list[0]["id"], "c1");
        assert_eq!(list[0]["name"], "list_directory");
        assert_eq!(list[0]["arguments"], "{\"path\":\"a\"}");
        assert_eq!(list[1]["id"], "c2");
        assert_eq!(list[1]["name"], "read_text_file");
        assert_eq!(list[1]["arguments"], "{\"path\":\"b\"}");
    }

    #[test]
    fn a_repeated_id_without_index_continues_its_own_call() {
        let first = serde_json::json!({"choices": [{"delta": {"tool_calls": [
            {"id": "c1", "function": {"name": "list_directory", "arguments": "{\"pa"}}
        ]}}]});
        let other = serde_json::json!({"choices": [{"delta": {"tool_calls": [
            {"id": "c2", "function": {"name": "read_text_file", "arguments": "{\"path\":\"b\"}"}}
        ]}}]});
        let rest = serde_json::json!({"choices": [{"delta": {"tool_calls": [
            {"id": "c1", "function": {"arguments": "th\":\"a\"}"}}
        ]}}]});
        let mut calls = ToolCallAccumulator::default();
        calls.absorb_chunk(&first);
        calls.absorb_chunk(&other);
        calls.absorb_chunk(&rest);
        let payload = calls.event_payload("s1").expect("two calls");
        let list = payload["toolCalls"].as_array().expect("array");
        assert_eq!(list.len(), 2);
        assert_eq!(list[0]["id"], "c1");
        assert_eq!(list[0]["arguments"], "{\"path\":\"a\"}");
        assert_eq!(list[1]["id"], "c2");
        assert_eq!(list[1]["arguments"], "{\"path\":\"b\"}");
    }

    #[test]
    fn arguments_without_index_or_id_join_the_last_call() {
        let first = serde_json::json!({"choices": [{"delta": {"tool_calls": [
            {"function": {"name": "list_directory", "arguments": "{\"pa"}}
        ]}}]});
        let second = serde_json::json!({"choices": [{"delta": {"tool_calls": [
            {"function": {"arguments": "th\": \"C:\\\\\"}"}}
        ]}, "finish_reason": "tool_calls"}]});
        let mut calls = ToolCallAccumulator::default();
        calls.absorb_chunk(&first);
        calls.absorb_chunk(&second);
        let payload = calls.event_payload("s1").expect("one call");
        assert_eq!(payload["toolCalls"].as_array().map(Vec::len), Some(1));
        assert_eq!(payload["toolCalls"][0]["id"], "call_seq_0");
        assert_eq!(payload["toolCalls"][0]["name"], "list_directory");
        assert_eq!(
            payload["toolCalls"][0]["arguments"],
            "{\"path\": \"C:\\\\\"}"
        );
    }

    #[test]
    fn an_indexed_call_is_not_merged_with_an_id_only_call() {
        let indexed = serde_json::json!({"choices": [{"delta": {"tool_calls": [
            {"index": 0, "id": "c1", "function": {"name": "list_directory", "arguments": "{}"}}
        ]}}]});
        let id_only = serde_json::json!({"choices": [{"delta": {"tool_calls": [
            {"id": "c2", "function": {"name": "read_text_file", "arguments": "{\"path\":\"b\"}"}}
        ]}}]});
        let mut calls = ToolCallAccumulator::default();
        calls.absorb_chunk(&indexed);
        calls.absorb_chunk(&id_only);
        let payload = calls.event_payload("s1").expect("two calls");
        let list = payload["toolCalls"].as_array().expect("array");
        assert_eq!(list.len(), 2);
        assert_eq!(list[0]["id"], "c1");
        assert_eq!(list[0]["arguments"], "{}");
        assert_eq!(list[1]["id"], "c2");
    }

    #[test]
    fn stream_without_tool_calls_has_no_payload() {
        let content = serde_json::json!({"choices": [{"delta": {"content": "hi"}}]});
        let mut calls = ToolCallAccumulator::default();
        calls.absorb_chunk(&content);
        assert!(calls.event_payload("s1").is_none());
    }

    #[test]
    fn first_output_counts_a_tool_calls_chunk() {
        let tool_chunk = serde_json::json!({"choices": [{"delta": {"tool_calls": [
            {"index": 0, "id": "c1", "function": {"name": "f", "arguments": "{}"}}
        ]}}]});
        assert!(is_first_output(&tool_chunk));

        let empty_tool_chunk = serde_json::json!({"choices": [{"delta": {"tool_calls": []}}]});
        assert!(!is_first_output(&empty_tool_chunk));
    }

    #[test]
    fn first_output_is_content_or_finish_reason() {
        let content = serde_json::json!({"choices": [{"delta": {"content": "hi"}}]});
        assert!(is_first_output(&content));

        let finish = serde_json::json!({"choices": [{"delta": {}, "finish_reason": "stop"}]});
        assert!(is_first_output(&finish));

        let role_only = serde_json::json!({"choices": [{"delta": {"role": "assistant"}}]});
        assert!(!is_first_output(&role_only));

        let empty =
            serde_json::json!({"choices": [{"delta": {"content": ""}, "finish_reason": null}]});
        assert!(!is_first_output(&empty));

        let no_choices = serde_json::json!({"usage": {}});
        assert!(!is_first_output(&no_choices));
    }

    #[test]
    fn no_output_error_names_the_limit() {
        let msg = no_output_error("http://127.0.0.1:18181/v1/chat/completions", 300);
        assert!(msg.starts_with("No response started within 300 s"));
    }

    #[test]
    fn reads_finish_reason_only_when_set() {
        let last = serde_json::json!({"choices": [{"delta": {}, "finish_reason": "length"}]});
        assert_eq!(finish_reason_from_chunk(&last).as_deref(), Some("length"));

        let middle =
            serde_json::json!({"choices": [{"delta": {"content": "hi"}, "finish_reason": null}]});
        assert_eq!(finish_reason_from_chunk(&middle), None);

        let missing = serde_json::json!({"choices": [{"delta": {"content": "hi"}}]});
        assert_eq!(finish_reason_from_chunk(&missing), None);
    }

    #[test]
    fn done_payload_uses_camel_case_and_null_when_unset() {
        let cancelled = chat_done_payload("s1", Some("cancelled"), None);
        assert_eq!(cancelled["streamId"], "s1");
        assert_eq!(cancelled["finishReason"], "cancelled");

        let unset = chat_done_payload("s1", None, None);
        assert!(unset["finishReason"].is_null());
        assert!(unset["promptTokens"].is_null());
    }

    #[test]
    fn done_payload_carries_the_exact_counts() {
        let usage = ReplyUsage {
            prompt_tokens: 1200,
            completion_tokens: 80,
        };
        let done = chat_done_payload("s1", Some("stop"), Some(usage));
        assert_eq!(done["promptTokens"], 1200);
        assert_eq!(done["completionTokens"], 80);
    }

    #[test]
    fn reads_usage_only_from_the_usage_chunk() {
        let usage = serde_json::json!({
            "choices": [],
            "usage": { "prompt_tokens": 1500, "completion_tokens": 42, "total_tokens": 1542 }
        });
        assert_eq!(
            usage_from_chunk(&usage),
            Some(ReplyUsage {
                prompt_tokens: 1500,
                completion_tokens: 42
            })
        );

        let text = serde_json::json!({"choices": [{"delta": {"content": "hi"}}]});
        assert_eq!(usage_from_chunk(&text), None);
    }

    #[test]
    fn chat_body_asks_for_the_usage_chunk() {
        let settings = GenerationSettings {
            temperature: None,
            top_p: None,
            top_k: None,
            min_p: None,
            repetition_penalty: None,
            presence_penalty: None,
            frequency_penalty: None,
            max_tokens: None,
            seed: None,
            think: None,
            grammar_string: None,
            system_prompt: None,
            load: ModelLoadParams::default(),
        };
        let body = build_chat_body(vec![], None, &settings);
        assert_eq!(body["stream_options"]["include_usage"], true);
    }

    #[test]
    fn thinking_is_removed() {
        assert_eq!(strip_think("<think>hmm</think>Hello"), "Hello");
        assert_eq!(strip_think("a<think>x</think>b<think>y</think>c"), "abc");
        assert_eq!(strip_think("hmm</think>Hello"), "Hello");
        assert_eq!(strip_think("Hello<think>never ends"), "Hello");
        assert_eq!(strip_think("no thinking"), "no thinking");
    }

    #[test]
    fn strips_precision_suffix() {
        assert_eq!(strip_precision("qualcomm/Qwen3:W4A16"), "qualcomm/Qwen3");
        assert_eq!(strip_precision("qualcomm/Qwen3"), "qualcomm/Qwen3");
    }

    #[test]
    fn reads_the_precision_suffix_the_same_way() {
        assert_eq!(precision_suffix("qualcomm/Qwen3:W4A16"), Some("W4A16"));
        assert_eq!(precision_suffix("qualcomm/Qwen3"), None);
        assert_eq!(precision_suffix("qualcomm/Qwen3:"), None);
    }

    #[test]
    fn chat_body_streams_and_omits_unset_settings() {
        let settings = GenerationSettings {
            temperature: Some(0.5),
            top_p: None,
            top_k: None,
            min_p: None,
            repetition_penalty: None,
            presence_penalty: None,
            frequency_penalty: None,
            max_tokens: None,
            seed: None,
            think: None,
            grammar_string: None,
            system_prompt: None,
            load: ModelLoadParams::default(),
        };
        let body = build_chat_body(vec![], Some("m".into()), &settings);
        assert_eq!(body["stream"], true);
        assert_eq!(body["model"], "m");
        assert_eq!(body["temperature"], 0.5);
        assert!(body.get("top_p").is_none());
        assert!(body.get("seed").is_none());
        assert!(body.get("enable_think").is_none());
        assert_eq!(body["reasoning_format"], "none");
    }

    #[test]
    fn chat_body_sends_seed_penalties_and_think() {
        let settings = GenerationSettings {
            temperature: None,
            top_p: None,
            top_k: None,
            min_p: None,
            repetition_penalty: None,
            presence_penalty: Some(0.2),
            frequency_penalty: Some(0.3),
            max_tokens: None,
            seed: Some(42),
            think: Some(false),
            grammar_string: None,
            system_prompt: None,
            load: ModelLoadParams::default(),
        };
        let body = build_chat_body(vec![], None, &settings);
        assert_eq!(body["seed"], 42);
        assert_eq!(body["enable_think"], false);
        assert_eq!(body["presence_penalty"], 0.2);
        assert_eq!(body["frequency_penalty"], 0.3);
        assert!(body.get("stop").is_none());
    }

    #[test]
    fn chat_body_sends_load_params_speculation_and_grammar() {
        let settings = GenerationSettings {
            temperature: None,
            top_p: None,
            top_k: None,
            min_p: None,
            repetition_penalty: None,
            presence_penalty: None,
            frequency_penalty: None,
            max_tokens: None,
            seed: None,
            think: None,
            grammar_string: Some("root ::= \"yes\"".into()),
            system_prompt: None,
            load: ModelLoadParams {
                nctx: Some(8192),
                ngl: Some(-1),
                compute: Some("npu".into()),
                power_mode: Some(String::new()),
                spec_type: Some("draft-mtp".into()),
                spec_draft_model: Some("org/draft:Q4_0".into()),
                spec_n_max: Some(3),
                spec_n_min: None,
                spec_p_min: Some(0.5),
            },
        };
        let body = build_chat_body(vec![], None, &settings);
        assert_eq!(body["nctx"], 8192);
        assert_eq!(body["ngl"], -1);
        assert_eq!(body["compute"], "npu");
        assert!(
            body.get("power_mode").is_none(),
            "empty power mode is omitted"
        );
        assert_eq!(body["spec_type"], "draft-mtp");
        assert_eq!(body["spec_draft_model"], "org/draft:Q4_0");
        assert_eq!(body["spec_n_max"], 3);
        assert!(body.get("spec_n_min").is_none());
        assert_eq!(body["spec_p_min"], 0.5);
        assert_eq!(body["grammar_string"], "root ::= \"yes\"");
    }

    #[test]
    fn settings_deserialize_load_params_from_camel_case() {
        let raw = serde_json::json!({
            "temperature": 0.4,
            "nctx": 2048,
            "powerMode": "burst",
            "specType": "ngram-simple",
            "specNMax": 5,
            "grammarString": "root ::= \"ok\""
        });
        let settings: GenerationSettings = serde_json::from_value(raw).expect("settings parse");
        assert_eq!(settings.load.nctx, Some(2048));
        assert_eq!(settings.load.power_mode.as_deref(), Some("burst"));
        assert_eq!(settings.load.spec_type.as_deref(), Some("ngram-simple"));
        assert_eq!(settings.load.spec_n_max, Some(5));
        assert_eq!(settings.grammar_string.as_deref(), Some("root ::= \"ok\""));
    }
}

#[cfg(test)]
mod think_token_tests {
    use super::*;

    #[test]
    fn think_token_goes_into_an_existing_system_turn() {
        let mut messages = vec![
            serde_json::json!({ "role": "system", "content": "Be brief." }),
            serde_json::json!({ "role": "user", "content": "Hi" }),
        ];
        with_think_token(&mut messages);
        assert_eq!(messages.len(), 2);
        assert_eq!(messages[0]["content"], "<|think|>\nBe brief.");
        assert_eq!(messages[1]["content"], "Hi");
    }

    #[test]
    fn think_token_adds_a_system_turn_when_there_is_none() {
        let mut messages = vec![serde_json::json!({ "role": "user", "content": "Hi" })];
        with_think_token(&mut messages);
        assert_eq!(
            messages[0],
            serde_json::json!({ "role": "system", "content": "<|think|>" })
        );
        assert_eq!(messages[1]["content"], "Hi");
    }

    #[test]
    fn think_off_removes_the_token_everywhere() {
        let mut messages = vec![
            serde_json::json!({ "role": "system", "content": "<|think|>
Be brief." }),
            serde_json::json!({ "role": "user", "content": "<|think|> Is 221 prime?" }),
        ];
        set_think_token(&mut messages, false);
        assert_eq!(messages[0]["content"], "Be brief.");
        assert_eq!(messages[1]["content"], " Is 221 prime?");
    }

    #[test]
    fn think_on_keeps_a_single_token_when_one_is_already_there() {
        let mut messages = vec![serde_json::json!({ "role": "user", "content": "<|think|> Hi" })];
        set_think_token(&mut messages, true);
        assert_eq!(messages.len(), 1);
        assert_eq!(messages[0]["content"], "<|think|> Hi");
    }
}
