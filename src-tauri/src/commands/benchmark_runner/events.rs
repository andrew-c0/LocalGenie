//! The events a run sends to the window: one for each step as it starts and ends, and one when the run finishes.

use super::plan::{Cursor, PlanStep};
use super::stream::StepOutput;
use serde::Serialize;
use tauri::{AppHandle, Emitter};

const EVENT_PROGRESS: &str = "benchmark-progress";
pub(super) const EVENT_FINISHED: &str = "benchmark-finished";

/// Progress for one step. `state` is `started`, `completed`, `failed` or `skipped`.
#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct ProgressEvent {
    run_id: String,
    pass: i32,
    total_passes: i32,
    step_index: i32,
    total_steps: i32,
    prompt_name: String,
    is_warmup: bool,
    state: &'static str,
    ttft_ms: Option<f64>,
    total_ms: Option<i64>,
    tokens_per_sec: Option<f64>,
    passed: Option<bool>,
    error: Option<String>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub(super) struct FinishedEvent {
    pub(super) run_id: String,
    pub(super) status: String,
    pub(super) error: Option<String>,
}

pub(super) fn emit(
    app: &AppHandle,
    run_id: &str,
    cursor: Cursor,
    step: &PlanStep,
    state: &'static str,
    error: Option<String>,
) {
    emit_event(
        app,
        ProgressEvent {
            run_id: run_id.to_string(),
            pass: cursor.pass,
            total_passes: cursor.total_passes,
            step_index: cursor.index,
            total_steps: cursor.total_steps,
            prompt_name: step.prompt_name.clone(),
            is_warmup: cursor.is_warmup,
            state,
            ttft_ms: None,
            total_ms: None,
            tokens_per_sec: None,
            passed: None,
            error,
        },
    );
}

pub(super) fn emit_finished_step(
    app: &AppHandle,
    run_id: &str,
    cursor: Cursor,
    step: &PlanStep,
    output: &StepOutput,
    passed: Option<bool>,
) {
    emit_event(
        app,
        ProgressEvent {
            run_id: run_id.to_string(),
            pass: cursor.pass,
            total_passes: cursor.total_passes,
            step_index: cursor.index,
            total_steps: cursor.total_steps,
            prompt_name: step.prompt_name.clone(),
            is_warmup: cursor.is_warmup,
            state: "completed",
            ttft_ms: output.ttft_ms,
            total_ms: Some(output.total_ms),
            tokens_per_sec: output.tokens_per_sec,
            passed,
            error: None,
        },
    );
}

fn emit_event(app: &AppHandle, event: ProgressEvent) {
    let _ = app.emit(EVENT_PROGRESS, event);
}
