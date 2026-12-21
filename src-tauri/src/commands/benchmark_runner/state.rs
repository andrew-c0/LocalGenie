//! The run in progress: one at a time, cancelled by its id, and the guard that keeps chat and model changes
//! waiting until it ends.

use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex};

/// The run in progress. Only one run executes at a time; chat and model changes wait for it.
#[derive(Default)]
pub struct BenchmarkRunState {
    active: Mutex<Option<ActiveRun>>,
}

struct ActiveRun {
    run_id: String,
    cancel: Arc<AtomicBool>,
}

impl BenchmarkRunState {
    /// Id of the run in progress, if any.
    pub(super) fn active_run_id(&self) -> Option<String> {
        self.active
            .lock()
            .ok()
            .and_then(|guard| guard.as_ref().map(|run| run.run_id.clone()))
    }

    pub(super) fn begin(&self, run_id: &str) -> Result<Arc<AtomicBool>, String> {
        let mut guard = self
            .active
            .lock()
            .map_err(|_| "benchmark state is unavailable".to_string())?;
        if guard.is_some() {
            return Err("A benchmark run is already in progress.".to_string());
        }
        let cancel = Arc::new(AtomicBool::new(false));
        *guard = Some(ActiveRun {
            run_id: run_id.to_string(),
            cancel: cancel.clone(),
        });
        Ok(cancel)
    }

    /// True while a benchmark run is in progress.
    pub fn is_running(&self) -> bool {
        self.active_run_id().is_some()
    }

    /// Ask the run in progress to stop. Returns `false` when no run is in progress.
    pub fn cancel_active(&self) -> Result<bool, String> {
        let guard = self
            .active
            .lock()
            .map_err(|_| "benchmark state is unavailable".to_string())?;
        match guard.as_ref() {
            Some(run) => {
                run.cancel.store(true, Ordering::SeqCst);
                Ok(true)
            }
            None => Ok(false),
        }
    }

    pub(super) fn end(&self) {
        if let Ok(mut guard) = self.active.lock() {
            *guard = None;
        }
    }

    pub(super) fn request_cancel(&self, run_id: &str) -> Result<(), String> {
        let guard = self
            .active
            .lock()
            .map_err(|_| "benchmark state is unavailable".to_string())?;
        match guard.as_ref() {
            Some(run) if run.run_id == run_id => {
                run.cancel.store(true, Ordering::SeqCst);
                Ok(())
            }
            _ => Err("That run is not in progress.".to_string()),
        }
    }
}

/// Refuse work that would disturb a run in progress: chat and model loads or unloads.
pub(in crate::commands) fn ensure_no_active_run(state: &BenchmarkRunState) -> Result<(), String> {
    match state.active_run_id() {
        Some(_) => Err(
            "A benchmark run is in progress. Chat and model changes wait until it finishes."
                .to_string(),
        ),
        None => Ok(()),
    }
}
