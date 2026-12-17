//! Resource samples of a step: CPU, GPU, NPU and memory, taken every second while the request runs, and
//! their summary.

use crate::commands::system_usage::{sample_usage, SystemUsage};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Arc;

/// Samples CPU, GPU, NPU and memory every second while a step runs.
pub(super) struct Sampler {
    stop: Arc<AtomicBool>,
    task: tokio::task::JoinHandle<Vec<SystemUsage>>,
}

impl Sampler {
    pub(super) fn start(pid: Option<u32>, port: u16) -> Self {
        let stop = Arc::new(AtomicBool::new(false));
        let flag = stop.clone();
        let task = tokio::spawn(async move {
            let mut samples = Vec::new();
            while !flag.load(Ordering::SeqCst) {
                match tokio::task::spawn_blocking(move || sample_usage(pid, port)).await {
                    Ok(sample) => samples.push(sample),
                    Err(_) => break,
                }
            }
            samples
        });
        Self { stop, task }
    }

    /// Stops sampling and returns what was collected. A sample in progress finishes first.
    pub(super) async fn finish(self) -> Vec<SystemUsage> {
        self.stop.store(true, Ordering::SeqCst);
        self.task.await.unwrap_or_default()
    }
}

/// Summary of one step's samples. Model memory is the server process tree.
#[derive(Debug, Clone, Default, PartialEq)]
pub(super) struct ResourceSummary {
    pub(super) peak_model_memory: Option<i64>,
    pub(super) avg_model_memory: Option<i64>,
    pub(super) peak_memory_used: Option<i64>,
    pub(super) avg_cpu: Option<f64>,
    pub(super) avg_gpu: Option<f64>,
    pub(super) avg_npu: Option<f64>,
    pub(super) total_memory: Option<u64>,
}

pub(super) fn summarize(samples: &[SystemUsage]) -> ResourceSummary {
    if samples.is_empty() {
        return ResourceSummary::default();
    }
    let model: Vec<u64> = samples
        .iter()
        .filter_map(|s| s.model_memory_bytes)
        .collect();
    let (peak_model_memory, avg_model_memory) = if model.is_empty() {
        (None, None)
    } else {
        let peak = model.iter().copied().max().unwrap_or(0);
        let avg = model.iter().sum::<u64>() / model.len() as u64;
        (Some(peak as i64), Some(avg as i64))
    };
    ResourceSummary {
        peak_model_memory,
        avg_model_memory,
        peak_memory_used: samples
            .iter()
            .map(|s| s.memory_used_bytes)
            .max()
            .map(|v| v as i64),
        avg_cpu: mean(samples.iter().map(|s| s.cpu)),
        avg_gpu: mean(samples.iter().filter_map(|s| s.gpu)),
        avg_npu: mean(samples.iter().filter_map(|s| s.npu)),
        total_memory: samples.last().map(|s| s.memory_total_bytes),
    }
}

fn mean(values: impl Iterator<Item = f64>) -> Option<f64> {
    let values: Vec<f64> = values.collect();
    if values.is_empty() {
        return None;
    }
    Some(values.iter().sum::<f64>() / values.len() as f64)
}
