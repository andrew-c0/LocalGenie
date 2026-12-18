//! Resource samples of a step: CPU, GPU, NPU and memory, taken every second while the request runs, and
//! their summary.

use crate::commands::system_usage::{sample_usage_until, SampleStop, SystemUsage};
use std::sync::Arc;
use std::time::{Duration, Instant};
use sysinfo::MINIMUM_CPU_UPDATE_INTERVAL;

/// A sample with its window: the usage and how long the window ran.
type TimedSample = (SystemUsage, Duration);

/// Samples CPU, GPU, NPU and memory every second while a step runs.
pub(super) struct Sampler {
    stop: Arc<SampleStop>,
    task: tokio::task::JoinHandle<Vec<SystemUsage>>,
}

impl Sampler {
    pub(super) fn start(pid: Option<u32>, port: u16) -> Self {
        let stop = Arc::new(SampleStop::default());
        let sampling = stop.clone();
        let task = tokio::spawn(async move {
            let mut samples = Vec::new();
            while !sampling.is_requested() {
                let window_stop = sampling.clone();
                match tokio::task::spawn_blocking(move || timed_sample(pid, port, &window_stop))
                    .await
                {
                    Ok(sample) => samples.push(sample),
                    Err(_) => break,
                }
            }
            kept_samples(samples)
        });
        Self { stop, task }
    }

    /// Stops sampling and returns what was collected. A sample in progress ends at once, with the
    /// window it has run so far.
    pub(super) async fn finish(self) -> Vec<SystemUsage> {
        self.stop.request();
        self.task.await.unwrap_or_default()
    }
}

fn timed_sample(pid: Option<u32>, port: u16, stop: &SampleStop) -> TimedSample {
    let started = Instant::now();
    let usage = sample_usage_until(pid, port, stop);
    (usage, started.elapsed())
}

/// The samples to average. A last sample cut short by `finish` is dropped when others exist: a CPU
/// reading over less than the counter's minimum interval is too noisy to average. A step that
/// stopped that early keeps its only sample.
fn kept_samples(mut samples: Vec<TimedSample>) -> Vec<SystemUsage> {
    let last_too_short = samples
        .last()
        .is_some_and(|(_, window)| *window < MINIMUM_CPU_UPDATE_INTERVAL);
    if samples.len() > 1 && last_too_short {
        samples.pop();
    }
    samples.into_iter().map(|(usage, _)| usage).collect()
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::commands::system_usage::SAMPLE_WINDOW;

    #[tokio::test]
    async fn finish_does_not_wait_out_the_sample_window() {
        let sampler = Sampler::start(None, 0);
        tokio::time::sleep(Duration::from_millis(50)).await;
        let started = Instant::now();
        let samples = sampler.finish().await;
        // Waiting out the window would take all of it; the margin keeps a loaded machine from failing the test.
        assert!(started.elapsed() < SAMPLE_WINDOW * 9 / 10);
        // The only sample is kept even though it was cut short.
        assert_eq!(samples.len(), 1);
    }

    #[test]
    fn a_short_last_sample_is_dropped_when_others_exist() {
        let full = (sample(10.0), SAMPLE_WINDOW);
        let short = (sample(90.0), Duration::from_millis(5));
        let kept = kept_samples(vec![full, short]);
        assert_eq!(kept.len(), 1);
        assert_eq!(kept[0].cpu, 10.0);
    }

    fn sample(cpu: f64) -> SystemUsage {
        SystemUsage {
            cpu,
            gpu: None,
            npu: None,
            memory_used_bytes: 0,
            memory_total_bytes: 0,
            model_memory_bytes: None,
        }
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
