//! The server-sent events of one streamed reply: its text, the time to the first token and the token counts.

use crate::commands::chat_helpers::usage_from_chunk;
use crate::commands::sse::{SseLines, MAX_LINE_BYTES};
use serde_json::Value;
use std::time::Instant;

/// What one streamed request measured.
#[derive(Debug, Clone)]
pub(super) struct StepOutput {
    pub(super) output: String,
    pub(super) ttft_ms: Option<f64>,
    pub(super) total_ms: i64,
    pub(super) prompt_tokens: Option<i64>,
    pub(super) completion_tokens: Option<i64>,
    pub(super) tokens_per_sec: Option<f64>,
}

/// Reads the server-sent events of one reply: the text, the time to the first token, and the exact
/// token counts from the usage chunk.
pub(super) struct StreamReader {
    lines: SseLines,
    output: String,
    usage: Option<crate::commands::chat_helpers::ReplyUsage>,
    chunks: i64,
    first_token_ms: Option<f64>,
    started: Instant,
}

impl StreamReader {
    pub(super) fn new(started: Instant) -> Self {
        Self {
            lines: SseLines::new(MAX_LINE_BYTES),
            output: String::new(),
            usage: None,
            chunks: 0,
            first_token_ms: None,
            started,
        }
    }

    pub(super) fn push(&mut self, bytes: &[u8]) {
        self.lines.push(bytes);
        loop {
            match self.lines.next_line() {
                Ok(Some(line)) => self.line(&line),
                Ok(None) => break,
                // An over-long line cannot be read as an event. It is dropped, and the lines after it read.
                Err(_) => {}
            }
        }
    }

    fn line(&mut self, text: &str) {
        let Some(data) = text.trim().strip_prefix("data:") else {
            return;
        };
        let data = data.trim();
        if data.is_empty() || data == "[DONE]" {
            return;
        }
        let Ok(value) = serde_json::from_str::<Value>(data) else {
            return;
        };
        if let Some(usage) = usage_from_chunk(&value) {
            self.usage = Some(usage);
        }
        if let Some(content) = value["choices"][0]["delta"]["content"]
            .as_str()
            .filter(|c| !c.is_empty())
        {
            if self.first_token_ms.is_none() {
                self.first_token_ms = Some(self.started.elapsed().as_secs_f64() * 1000.0);
            }
            self.output.push_str(content);
            self.chunks += 1;
        }
    }

    pub(super) fn finish(mut self) -> StepOutput {
        // A stream may end on a line with no newline; that line still counts.
        if let Some(rest) = self.lines.take_unterminated() {
            self.line(&rest);
        }
        let total_ms = self.started.elapsed().as_millis() as i64;
        let completion_tokens = self.usage.map(|u| u.completion_tokens as i64);
        // Without a usage chunk (a stream the server cut short) count the text chunks instead.
        let tokens = completion_tokens.unwrap_or(self.chunks);
        let tokens_per_sec =
            (total_ms > 0 && tokens > 0).then(|| tokens as f64 / (total_ms as f64 / 1000.0));
        StepOutput {
            output: self.output,
            ttft_ms: self.first_token_ms,
            total_ms,
            prompt_tokens: self.usage.map(|u| u.prompt_tokens as i64),
            completion_tokens,
            tokens_per_sec,
        }
    }
}
