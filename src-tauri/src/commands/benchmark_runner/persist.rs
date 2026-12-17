//! What a run writes to the database: the run row, each step with its files, the outcome, and the counters
//! of the suite and its prompts.

use super::execute::RunResult;
use super::keywords::KeywordResult;
use super::plan::{Cursor, Plan, PlanStep};
use super::sampler::ResourceSummary;
use super::stream::StepOutput;
use super::StartRunRequest;
use crate::commands::chat_helpers::strip_precision;
use crate::commands::power::PowerState;
use crate::entities::{
    benchmark_prompt, benchmark_run, benchmark_run_step, benchmark_run_step_file, benchmark_suite,
};
use sea_orm::{ActiveModelTrait, DatabaseConnection, EntityTrait, Set, TransactionTrait};

/// Facts about the model and the machine, read when a run starts. Each one is read on its own and is
/// None when it cannot be read, so a failed read never stops the run.
#[derive(Debug, Default, Clone, PartialEq)]
pub(super) struct RunSetup {
    /// The precision suffix of the model name, for example `W4A16`.
    pub(super) precision: Option<String>,
    pub(super) geniex_version: Option<String>,
    pub(super) chipset: Option<String>,
    pub(super) total_memory_bytes: Option<i64>,
}

/// The text of an optional load setting, or None when it is unset or empty (the server default applies).
fn non_empty(value: Option<&str>) -> Option<String> {
    value.filter(|s| !s.is_empty()).map(str::to_string)
}

pub(super) async fn create_run_row(
    db: &DatabaseConnection,
    request: &StartRunRequest,
    plan: &Plan,
    power: &PowerState,
    setup: &RunSetup,
) -> Result<(), String> {
    let load = request.load.as_ref();
    benchmark_run::ActiveModel {
        id: Set(request.run_id.clone()),
        suite_id: Set(Some(plan.suite_id.clone())),
        suite_name: Set(plan.suite_name.clone()),
        model_name: Set(request.model_name.clone()),
        model_key: Set(strip_precision(&request.model_name).to_string()),
        compute: Set(request.compute.clone()),
        precision: Set(setup.precision.clone()),
        // None means the server default, as the load settings leave it.
        nctx: Set(load.and_then(|l| l.nctx).map(i64::from)),
        ngl: Set(load.and_then(|l| l.ngl)),
        // The GenieX power mode the model was loaded with, when one was set.
        power_mode: Set(load.and_then(|l| non_empty(l.power_mode.as_deref()))),
        windows_power_plan: Set(power.windows_power_plan.clone()),
        on_battery: Set(power.on_battery),
        temperature: Set(Some(request.temperature)),
        top_p: Set(Some(request.top_p)),
        seed: Set(None),
        max_tokens: Set(Some(i64::from(request.max_tokens))),
        spec_type: Set(load.and_then(|l| non_empty(l.spec_type.as_deref()))),
        spec_draft_model: Set(load.and_then(|l| non_empty(l.spec_draft_model.as_deref()))),
        spec_n_max: Set(load.and_then(|l| l.spec_n_max)),
        spec_n_min: Set(load.and_then(|l| l.spec_n_min)),
        spec_p_min: Set(load.and_then(|l| l.spec_p_min).map(f64::from)),
        config_recorded: Set(Some(true)),
        mode: Set(plan.mode.clone()),
        warmup_runs: Set(plan.warmup_runs),
        repetitions: Set(plan.repetitions),
        geniex_version: Set(setup.geniex_version.clone()),
        chipset: Set(setup.chipset.clone()),
        total_memory_bytes: Set(setup.total_memory_bytes),
        status: Set("running".to_string()),
        error: Set(None),
        started_at: Set(now_millis()),
        finished_at: Set(None),
    }
    .insert(db)
    .await
    .map(|_| ())
    .map_err(|e| e.to_string())
}

/// Saves the outcome and, for a completed run, adds one to the suite's and each prompt's counter.
pub(super) async fn finish_run(
    db: &DatabaseConnection,
    run_id: &str,
    plan: &Plan,
    result: &RunResult,
) -> Result<(), String> {
    let txn = db.begin().await.map_err(|e| e.to_string())?;
    let run = benchmark_run::Entity::find_by_id(run_id)
        .one(&txn)
        .await
        .map_err(|e| e.to_string())?
        .ok_or_else(|| "the run row is missing".to_string())?;
    let mut run = benchmark_run::ActiveModel::from(run);
    run.status = Set(result.status.to_string());
    run.error = Set(result.error.clone());
    run.finished_at = Set(Some(now_millis()));
    // Keep the figure read at start when the run sampled no memory.
    if let Some(total) = result.total_memory {
        run.total_memory_bytes = Set(i64::try_from(total).ok());
    }
    run.update(&txn).await.map_err(|e| e.to_string())?;

    if result.status == "completed" {
        if let Some(suite) = benchmark_suite::Entity::find_by_id(plan.suite_id.as_str())
            .one(&txn)
            .await
            .map_err(|e| e.to_string())?
        {
            let next = suite.run_count + 1;
            let mut suite = benchmark_suite::ActiveModel::from(suite);
            suite.run_count = Set(next);
            suite.update(&txn).await.map_err(|e| e.to_string())?;
        }
        for prompt_id in &plan.prompt_ids {
            if let Some(prompt) = benchmark_prompt::Entity::find_by_id(prompt_id.as_str())
                .one(&txn)
                .await
                .map_err(|e| e.to_string())?
            {
                let next = prompt.run_count + 1;
                let mut prompt = benchmark_prompt::ActiveModel::from(prompt);
                prompt.run_count = Set(next);
                prompt.update(&txn).await.map_err(|e| e.to_string())?;
            }
        }
    }

    txn.commit().await.map_err(|e| e.to_string())
}

/// What a step row stores. Built by the constructors below; a skipped step has no measurements.
pub(super) struct StepRow {
    status: &'static str,
    output: Option<String>,
    timing: Option<StepOutput>,
    resources: ResourceSummary,
    keyword: Option<KeywordResult>,
    error: Option<String>,
}

impl StepRow {
    pub(super) fn completed(
        output: StepOutput,
        resources: &ResourceSummary,
        keyword: KeywordResult,
    ) -> Self {
        Self {
            status: "completed",
            output: Some(output.output.clone()),
            timing: Some(output),
            resources: resources.clone(),
            keyword: Some(keyword),
            error: None,
        }
    }

    pub(super) fn failed(message: &str, resources: &ResourceSummary) -> Self {
        Self {
            status: "failed",
            output: None,
            timing: None,
            resources: resources.clone(),
            keyword: None,
            error: Some(message.to_string()),
        }
    }

    pub(super) fn skipped() -> Self {
        Self {
            status: "skipped",
            output: None,
            timing: None,
            resources: ResourceSummary::default(),
            keyword: None,
            error: None,
        }
    }
}

/// Writes one step and its file snapshots. A database error is logged, not fatal: the run goes on.
pub(super) async fn save_step(
    db: &DatabaseConnection,
    run_id: &str,
    cursor: Cursor,
    step: &PlanStep,
    row: StepRow,
) {
    let id = format!("{run_id}-{}-{}", cursor.pass, cursor.index);
    let timing = row.timing.as_ref();
    let keyword = row.keyword.unwrap_or(KeywordResult {
        passed: None,
        matched: None,
        expected: None,
    });
    let result = benchmark_run_step::ActiveModel {
        id: Set(id.clone()),
        run_id: Set(run_id.to_string()),
        position: Set(cursor.index),
        repetition_index: Set(cursor.pass),
        is_warmup: Set(cursor.is_warmup),
        prompt_name: Set(step.prompt_name.clone()),
        prompt_text: Set(step.prompt_text.clone()),
        output_text: Set(row.output.clone()),
        ttft_ms: Set(timing.and_then(|t| t.ttft_ms)),
        total_ms: Set(timing.map(|t| t.total_ms)),
        tokens_per_sec: Set(timing.and_then(|t| t.tokens_per_sec)),
        prompt_tokens: Set(timing.and_then(|t| t.prompt_tokens)),
        completion_tokens: Set(timing.and_then(|t| t.completion_tokens)),
        peak_model_memory_bytes: Set(row.resources.peak_model_memory),
        avg_model_memory_bytes: Set(row.resources.avg_model_memory),
        peak_memory_used_bytes: Set(row.resources.peak_memory_used),
        avg_cpu: Set(row.resources.avg_cpu),
        avg_gpu: Set(row.resources.avg_gpu),
        avg_npu: Set(row.resources.avg_npu),
        passed: Set(keyword.passed),
        matched_keywords: Set(keyword.matched),
        expected_keywords: Set(keyword.expected),
        status: Set(row.status.to_string()),
        error: Set(row.error.clone()),
    }
    .insert(db)
    .await;
    if let Err(e) = result {
        eprintln!("[benchmark] could not save step {id}: {e}");
        return;
    }

    for (position, file) in step.files.iter().enumerate() {
        let saved = benchmark_run_step_file::ActiveModel {
            run_step_id: Set(id.clone()),
            position: Set(position as i32),
            name: Set(file.name.clone()),
            kind: Set(file.kind.clone()),
            size: Set(file.size),
            sha256: Set(file.sha256.clone()),
        }
        .insert(db)
        .await;
        if let Err(e) = saved {
            eprintln!("[benchmark] could not save file {} of {id}: {e}", file.name);
        }
    }
}

fn now_millis() -> i64 {
    std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|d| d.as_millis() as i64)
        .unwrap_or(0)
}
