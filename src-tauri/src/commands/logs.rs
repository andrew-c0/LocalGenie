//! Server output for the Logs page. The live view is the last `MAX_LOG_LINES` lines in memory; the
//! history is one file per local day for the last 7 days (`logs/history.rs`, written by
//! `logs/writer.rs`).

pub mod history;
pub mod writer;

use std::collections::VecDeque;
use std::sync::Arc;

use chrono::Local;
use serde::Serialize;
use tauri::{AppHandle, Emitter, Manager, State};

use super::AppState;
pub use writer::LogStore;

/// Most recent GenieX server output kept in memory for the Logs page.
const MAX_LOG_LINES: usize = 2000;

/// One line of `geniex serve` output, live or from the history.
#[derive(Debug, Clone, Serialize)]
pub struct LogLine {
    /// Increases by one per line in the live view, so the frontend can drop duplicates. In a day's
    /// history it is the line's index within that day, oldest first.
    pub seq: u64,
    /// Epoch milliseconds when the line was read from the server pipe.
    pub timestamp: i64,
    /// `stdout` or `stderr`. App-written lines (such as capability probe results) are `stdout`.
    pub stream: &'static str,
    pub message: String,
}

/// Bounded buffer of server output.
#[derive(Debug, Default)]
pub struct LogBuffer {
    lines: VecDeque<LogLine>,
    next_seq: u64,
}

impl LogBuffer {
    fn push(&mut self, stream: &'static str, message: String) -> LogLine {
        let line = LogLine {
            seq: self.next_seq,
            timestamp: Local::now().timestamp_millis(),
            stream,
            message,
        };
        self.next_seq += 1;
        self.lines.push_back(line.clone());
        while self.lines.len() > MAX_LOG_LINES {
            self.lines.pop_front();
        }
        line
    }
}

/// Store one output line and tell the frontend about it.
/// The buffer is pushed before the event is emitted, so a page that reads the
/// backlog and then listens never misses a line. The line is queued for the day file
/// without waiting; a missing history store does not stop the live view.
pub fn record(app: &AppHandle, stream: &'static str, message: String) {
    let state = app.state::<AppState>();
    let line = match state.server_logs.lock() {
        Ok(mut buffer) => buffer.push(stream, message),
        Err(_) => return,
    };
    if let Some(store) = app.try_state::<Arc<LogStore>>() {
        store.submit(&line);
    }
    let _ = app.emit("server-log", line);
}

/// Current backlog of server output, oldest first.
#[tauri::command]
pub fn get_server_logs(state: State<'_, AppState>) -> Result<Vec<LogLine>, String> {
    let buffer = state
        .server_logs
        .lock()
        .map_err(|_| "log buffer is unavailable".to_string())?;
    Ok(buffer.lines.iter().cloned().collect())
}

/// Days with stored server output, within the last 7 days, newest first (`YYYY-MM-DD`).
#[tauri::command]
pub async fn list_server_log_days(store: State<'_, Arc<LogStore>>) -> Result<Vec<String>, String> {
    let dir = store.dir().to_path_buf();
    let today = Local::now().date_naive();
    tauri::async_runtime::spawn_blocking(move || history::list_days(&dir, today))
        .await
        .map_err(|e| format!("The log history did not load: {e}"))
}

/// The stored lines of one day (`YYYY-MM-DD`), oldest first, at most the newest 5000. The day is
/// validated before any path is built.
#[tauri::command]
pub async fn get_server_log_day(
    day: String,
    store: State<'_, Arc<LogStore>>,
) -> Result<Vec<LogLine>, String> {
    let day = history::parse_day(&day)?;
    let dir = store.dir().to_path_buf();
    tauri::async_runtime::spawn_blocking(move || history::read_day(&dir, day))
        .await
        .map_err(|e| format!("The log day did not load: {e}"))?
}

/// Clear the live view and delete every stored day. Lines written after this are shown and stored
/// again.
#[tauri::command]
pub async fn clear_server_logs(
    state: State<'_, AppState>,
    store: State<'_, Arc<LogStore>>,
) -> Result<(), String> {
    {
        let mut buffer = state
            .server_logs
            .lock()
            .map_err(|_| "log buffer is unavailable".to_string())?;
        buffer.lines.clear();
    }
    let store = store.inner().clone();
    tauri::async_runtime::spawn_blocking(move || store.clear())
        .await
        .map_err(|e| format!("Clearing the log history did not finish: {e}"))?
}

#[cfg(test)]
mod tests {
    use super::{LogBuffer, MAX_LOG_LINES};

    #[test]
    fn keeps_only_the_newest_lines() {
        let mut buffer = LogBuffer::default();
        for i in 0..(MAX_LOG_LINES + 5) {
            buffer.push("stdout", format!("line {i}"));
        }
        assert_eq!(buffer.lines.len(), MAX_LOG_LINES);
        assert_eq!(buffer.lines.front().map(|l| l.seq), Some(5));
        assert_eq!(
            buffer.lines.back().map(|l| l.seq),
            Some(MAX_LOG_LINES as u64 + 4)
        );
    }

    #[test]
    fn sequence_numbers_increase_across_clears() {
        let mut buffer = LogBuffer::default();
        buffer.push("stderr", "a".into());
        buffer.lines.clear();
        let next = buffer.push("stderr", "b".into());
        assert_eq!(next.seq, 1);
    }

    #[test]
    fn each_line_has_a_timestamp_in_epoch_milliseconds() {
        let mut buffer = LogBuffer::default();
        let line = buffer.push("stdout", "a".into());
        // After 2020-01-01 and not in the far future: a seconds value or zero would fail this.
        assert!(line.timestamp > 1_577_836_800_000);
    }
}
