use std::collections::HashMap;
use std::path::Path;

use base64::{engine::general_purpose::STANDARD, Engine};
use sea_orm::{ColumnTrait, DatabaseConnection, EntityTrait, QueryFilter, QueryOrder};
use serde::Serialize;
use tauri::{AppHandle, State};
use tauri_plugin_dialog::DialogExt;
use tokio::sync::oneshot;

use crate::entities::{benchmark_run, benchmark_run_step};

/// One finished or running benchmark run, as the runs table shows it.
#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct BenchmarkRunSummaryDto {
    pub id: String,
    pub suite_id: Option<String>,
    pub suite_name: String,
    pub model_name: String,
    pub model_key: String,
    pub compute: String,
    pub mode: String,
    pub warmup_runs: i32,
    pub repetitions: i32,
    pub status: String,
    pub error: Option<String>,
    pub started_at: i64,
    pub finished_at: Option<i64>,
    pub metrics: RunMetrics,
    pub config: RunConfigDto,
}

/// The configuration a run was made with. `config_recorded` is false for runs made before the
/// configuration was saved; their other fields are whatever the run row holds.
#[derive(Debug, Clone, Default, Serialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct RunConfigDto {
    pub config_recorded: bool,
    pub precision: Option<String>,
    pub nctx: Option<i64>,
    pub ngl: Option<i32>,
    pub seed: Option<i64>,
    pub temperature: Option<f64>,
    pub top_p: Option<f64>,
    pub max_tokens: Option<i64>,
    pub power_mode: Option<String>,
    pub windows_power_plan: Option<String>,
    pub on_battery: Option<bool>,
    pub spec_type: Option<String>,
    pub spec_draft_model: Option<String>,
    pub spec_n_max: Option<i32>,
    pub spec_n_min: Option<i32>,
    pub spec_p_min: Option<f64>,
    pub geniex_version: Option<String>,
    pub chipset: Option<String>,
    pub total_memory_bytes: Option<i64>,
}

impl From<&benchmark_run::Model> for RunConfigDto {
    fn from(run: &benchmark_run::Model) -> Self {
        Self {
            config_recorded: run.config_recorded.unwrap_or(false),
            precision: run.precision.clone(),
            nctx: run.nctx,
            ngl: run.ngl,
            seed: run.seed,
            temperature: run.temperature,
            top_p: run.top_p,
            max_tokens: run.max_tokens,
            power_mode: run.power_mode.clone(),
            windows_power_plan: run.windows_power_plan.clone(),
            on_battery: run.on_battery,
            spec_type: run.spec_type.clone(),
            spec_draft_model: run.spec_draft_model.clone(),
            spec_n_max: run.spec_n_max,
            spec_n_min: run.spec_n_min,
            spec_p_min: run.spec_p_min,
            geniex_version: run.geniex_version.clone(),
            chipset: run.chipset.clone(),
            total_memory_bytes: run.total_memory_bytes,
        }
    }
}

/// Figures for one run. Means and peaks use the timed passes that completed; the counts cover
/// every step of the run.
#[derive(Debug, Clone, Default, Serialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct RunMetrics {
    pub steps_completed: i64,
    pub steps_failed: i64,
    pub steps_skipped: i64,
    pub mean_ttft_ms: Option<f64>,
    pub mean_tokens_per_sec: Option<f64>,
    pub mean_total_ms: Option<f64>,
    /// Keyword checks that passed, out of the checks made.
    pub keyword_passed: i64,
    pub keyword_checked: i64,
    pub peak_model_memory_bytes: Option<i64>,
    pub mean_cpu: Option<f64>,
    pub mean_gpu: Option<f64>,
    pub mean_npu: Option<f64>,
}

/// Figures for one run from its steps. Pure, so it can be tested without a database.
pub(super) fn summarize(steps: &[benchmark_run_step::Model]) -> RunMetrics {
    let mut metrics = RunMetrics::default();
    for step in steps {
        match step.status.as_str() {
            "completed" => metrics.steps_completed += 1,
            "failed" => metrics.steps_failed += 1,
            _ => metrics.steps_skipped += 1,
        }
    }

    let timed: Vec<&benchmark_run_step::Model> = steps
        .iter()
        .filter(|s| s.status == "completed" && !s.is_warmup)
        .collect();
    metrics.mean_ttft_ms = mean(timed.iter().filter_map(|s| s.ttft_ms));
    metrics.mean_tokens_per_sec = mean(timed.iter().filter_map(|s| s.tokens_per_sec));
    metrics.mean_total_ms = mean(timed.iter().filter_map(|s| s.total_ms.map(|v| v as f64)));
    metrics.mean_cpu = mean(timed.iter().filter_map(|s| s.avg_cpu));
    metrics.mean_gpu = mean(timed.iter().filter_map(|s| s.avg_gpu));
    metrics.mean_npu = mean(timed.iter().filter_map(|s| s.avg_npu));
    metrics.peak_model_memory_bytes = timed.iter().filter_map(|s| s.peak_model_memory_bytes).max();

    for step in &timed {
        if let Some(passed) = step.passed {
            metrics.keyword_checked += 1;
            if passed {
                metrics.keyword_passed += 1;
            }
        }
    }
    metrics
}

fn mean(values: impl Iterator<Item = f64>) -> Option<f64> {
    let values: Vec<f64> = values.collect();
    if values.is_empty() {
        return None;
    }
    Some(values.iter().sum::<f64>() / values.len() as f64)
}

/// Every run, newest first, with its figures.
#[tauri::command]
pub async fn list_benchmark_runs(
    db: State<'_, DatabaseConnection>,
) -> Result<Vec<BenchmarkRunSummaryDto>, String> {
    list_runs(&db).await
}

/// One step of a run, with the model's reply, as the runs table's response view shows it.
#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct BenchmarkRunStepDto {
    pub id: String,
    pub run_id: String,
    pub position: i32,
    pub repetition_index: i32,
    pub is_warmup: bool,
    pub prompt_name: String,
    pub prompt_text: String,
    pub output_text: Option<String>,
    pub ttft_ms: Option<f64>,
    pub total_ms: Option<i64>,
    pub tokens_per_sec: Option<f64>,
    pub prompt_tokens: Option<i64>,
    pub completion_tokens: Option<i64>,
    pub peak_model_memory_bytes: Option<i64>,
    pub avg_model_memory_bytes: Option<i64>,
    pub peak_memory_used_bytes: Option<i64>,
    pub avg_cpu: Option<f64>,
    pub avg_gpu: Option<f64>,
    pub avg_npu: Option<f64>,
    pub passed: Option<bool>,
    pub matched_keywords: Option<i32>,
    pub expected_keywords: Option<i32>,
    pub status: String,
    pub error: Option<String>,
}

impl From<benchmark_run_step::Model> for BenchmarkRunStepDto {
    fn from(step: benchmark_run_step::Model) -> Self {
        Self {
            id: step.id,
            run_id: step.run_id,
            position: step.position,
            repetition_index: step.repetition_index,
            is_warmup: step.is_warmup,
            prompt_name: step.prompt_name,
            prompt_text: step.prompt_text,
            output_text: step.output_text,
            ttft_ms: step.ttft_ms,
            total_ms: step.total_ms,
            tokens_per_sec: step.tokens_per_sec,
            prompt_tokens: step.prompt_tokens,
            completion_tokens: step.completion_tokens,
            peak_model_memory_bytes: step.peak_model_memory_bytes,
            avg_model_memory_bytes: step.avg_model_memory_bytes,
            peak_memory_used_bytes: step.peak_memory_used_bytes,
            avg_cpu: step.avg_cpu,
            avg_gpu: step.avg_gpu,
            avg_npu: step.avg_npu,
            passed: step.passed,
            matched_keywords: step.matched_keywords,
            expected_keywords: step.expected_keywords,
            status: step.status,
            error: step.error,
        }
    }
}

/// Every step of one run, in pass order: warm-up and timed passes, then the position in each pass.
#[tauri::command]
pub async fn get_benchmark_run_steps(
    db: State<'_, DatabaseConnection>,
    run_id: String,
) -> Result<Vec<BenchmarkRunStepDto>, String> {
    let steps = benchmark_run_step::Entity::find()
        .filter(benchmark_run_step::Column::RunId.eq(&run_id))
        .order_by_asc(benchmark_run_step::Column::RepetitionIndex)
        .order_by_asc(benchmark_run_step::Column::Position)
        .all(&*db)
        .await
        .map_err(|e| e.to_string())?;
    Ok(steps.into_iter().map(BenchmarkRunStepDto::from).collect())
}

/// Run ids per step query. Keeps each `IN (...)` list well under SQLite's bound-parameter limit.
const RUN_ID_BATCH: usize = 500;

async fn list_runs(db: &DatabaseConnection) -> Result<Vec<BenchmarkRunSummaryDto>, String> {
    let runs = benchmark_run::Entity::find()
        .order_by_desc(benchmark_run::Column::StartedAt)
        .all(db)
        .await
        .map_err(|e| e.to_string())?;
    let run_ids: Vec<String> = runs.iter().map(|run| run.id.clone()).collect();
    let mut steps_by_run = steps_by_run(db, &run_ids, RUN_ID_BATCH).await?;
    let mut out = Vec::with_capacity(runs.len());
    for run in runs {
        let steps = steps_by_run.remove(&run.id).unwrap_or_default();
        let metrics = summarize(&steps);
        let config = RunConfigDto::from(&run);
        out.push(BenchmarkRunSummaryDto {
            id: run.id,
            suite_id: run.suite_id,
            suite_name: run.suite_name,
            model_name: run.model_name,
            model_key: run.model_key,
            compute: run.compute,
            mode: run.mode,
            warmup_runs: run.warmup_runs,
            repetitions: run.repetitions,
            status: run.status,
            error: run.error,
            started_at: run.started_at,
            finished_at: run.finished_at,
            metrics,
            config,
        });
    }
    Ok(out)
}

/// The steps of each run, keyed by run id, read `batch` runs at a time. Rows keep the order the
/// database returns them in, so a run's figures match a single-run query.
async fn steps_by_run(
    db: &DatabaseConnection,
    run_ids: &[String],
    batch: usize,
) -> Result<HashMap<String, Vec<benchmark_run_step::Model>>, String> {
    let mut grouped: HashMap<String, Vec<benchmark_run_step::Model>> = HashMap::new();
    for ids in run_ids.chunks(batch.max(1)) {
        let steps = benchmark_run_step::Entity::find()
            .filter(benchmark_run_step::Column::RunId.is_in(ids.to_vec()))
            .all(db)
            .await
            .map_err(|e| e.to_string())?;
        for step in steps {
            grouped.entry(step.run_id.clone()).or_default().push(step);
        }
    }
    Ok(grouped)
}

/// Ask where to save, then write `bytes` there. Resolves to the saved path, or null when the user cancels.
pub(super) async fn save_with_dialog(
    app: &AppHandle,
    bytes: Vec<u8>,
    default_name: &str,
    filter_label: &str,
    extension: &str,
) -> Result<Option<String>, String> {
    let (tx, rx) = oneshot::channel();
    app.dialog()
        .file()
        .add_filter(filter_label, &[extension])
        .set_file_name(default_name)
        .save_file(move |picked| {
            let _ = tx.send(picked);
        });
    let picked = rx
        .await
        .map_err(|e| format!("save dialog closed unexpectedly: {e}"))?;
    match picked {
        None => Ok(None),
        Some(file) => {
            let path = file
                .into_path()
                .map_err(|e| format!("the chosen location has no local path: {e}"))?;
            tokio::fs::write(&path, &bytes)
                .await
                .map_err(|e| format!("could not write the file: {e}"))?;
            Ok(Some(path.to_string_lossy().into_owned()))
        }
    }
}

/// Save the CSV text of the runs table.
#[tauri::command]
pub async fn save_benchmark_export(
    app: AppHandle,
    content: String,
    default_name: String,
) -> Result<Option<String>, String> {
    save_with_dialog(&app, content.into_bytes(), &default_name, "CSV", "csv").await
}

/// Save a chart image. `data_base64` is the PNG's bytes, base64 encoded.
#[tauri::command]
pub async fn save_benchmark_image(
    app: AppHandle,
    data_base64: String,
    default_name: String,
) -> Result<Option<String>, String> {
    let bytes = STANDARD
        .decode(data_base64)
        .map_err(|e| format!("invalid image data: {e}"))?;
    save_with_dialog(&app, bytes, &default_name, "PNG image", "png").await
}

/// Open an exported CSV or PNG in its default app. Only .csv and .png files that still exist are opened.
#[tauri::command]
pub async fn open_benchmark_export(path: String) -> Result<(), String> {
    let file = Path::new(&path);
    let is_export = file
        .extension()
        .and_then(|e| e.to_str())
        .is_some_and(|e| e.eq_ignore_ascii_case("csv") || e.eq_ignore_ascii_case("png"));
    if !is_export {
        return Err("Only exported CSV and PNG files can be opened here.".to_string());
    }
    if !file.is_file() {
        return Err(format!("{path} is no longer there."));
    }
    open_in_default_app(file)
}

/// Explorer opens a file in the app registered for its type.
#[cfg(target_os = "windows")]
fn open_in_default_app(file: &Path) -> Result<(), String> {
    use std::os::windows::process::CommandExt;
    const CREATE_NO_WINDOW: u32 = 0x0800_0000;
    std::process::Command::new("explorer")
        .arg(file)
        .creation_flags(CREATE_NO_WINDOW)
        .spawn()
        .map(|_| ())
        .map_err(|e| format!("could not open the file: {e}"))
}

#[cfg(not(target_os = "windows"))]
fn open_in_default_app(_file: &Path) -> Result<(), String> {
    Err("Opening the file is only supported on Windows.".to_string())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn step(
        status: &str,
        warmup: bool,
        ttft: Option<f64>,
        tps: Option<f64>,
    ) -> benchmark_run_step::Model {
        benchmark_run_step::Model {
            id: format!("s-{status}-{warmup}-{ttft:?}"),
            run_id: "r1".into(),
            position: 0,
            repetition_index: 0,
            is_warmup: warmup,
            prompt_name: "P".into(),
            prompt_text: "T".into(),
            output_text: None,
            ttft_ms: ttft,
            total_ms: Some(1000),
            tokens_per_sec: tps,
            prompt_tokens: None,
            completion_tokens: None,
            peak_model_memory_bytes: Some(100),
            avg_model_memory_bytes: None,
            peak_memory_used_bytes: None,
            avg_cpu: Some(10.0),
            avg_gpu: None,
            avg_npu: Some(50.0),
            passed: Some(true),
            matched_keywords: None,
            expected_keywords: None,
            status: status.into(),
            error: None,
        }
    }

    #[test]
    fn means_use_completed_timed_steps_only() {
        let steps = vec![
            step("completed", true, Some(900.0), Some(1.0)),
            step("completed", false, Some(100.0), Some(20.0)),
            step("completed", false, Some(300.0), Some(40.0)),
            step("failed", false, None, None),
            step("skipped", false, None, None),
        ];
        let m = summarize(&steps);
        assert_eq!(m.steps_completed, 3);
        assert_eq!(m.steps_failed, 1);
        assert_eq!(m.steps_skipped, 1);
        assert_eq!(m.mean_ttft_ms, Some(200.0));
        assert_eq!(m.mean_tokens_per_sec, Some(30.0));
        assert_eq!(m.keyword_checked, 2);
        assert_eq!(m.keyword_passed, 2);
        assert_eq!(m.mean_npu, Some(50.0));
        assert_eq!(m.mean_gpu, None);
    }

    #[test]
    fn a_run_with_no_completed_timed_steps_has_no_means() {
        let m = summarize(&[step("failed", false, None, None)]);
        assert_eq!(m.mean_ttft_ms, None);
        assert_eq!(m.peak_model_memory_bytes, None);
    }

    #[test]
    fn config_uses_the_contract_field_names() {
        let value = serde_json::to_value(RunConfigDto::default()).expect("json");
        let mut keys: Vec<&str> = value
            .as_object()
            .expect("an object")
            .keys()
            .map(String::as_str)
            .collect();
        keys.sort_unstable();
        let mut expected = vec![
            "configRecorded",
            "precision",
            "nctx",
            "ngl",
            "seed",
            "temperature",
            "topP",
            "maxTokens",
            "powerMode",
            "windowsPowerPlan",
            "onBattery",
            "specType",
            "specDraftModel",
            "specNMax",
            "specNMin",
            "specPMin",
            "geniexVersion",
            "chipset",
            "totalMemoryBytes",
        ];
        expected.sort_unstable();
        assert_eq!(keys, expected);
    }

    #[tokio::test]
    async fn runs_list_their_configuration_and_old_runs_say_it_was_not_recorded() {
        use crate::commands::benchmark_files::tests::TempStore;
        use sea_orm::{ActiveModelTrait, Set};

        let store = TempStore::new("runs-config");
        let db = store.db().await;
        benchmark_run::ActiveModel {
            id: Set("old".into()),
            suite_name: Set("Old".into()),
            model_name: Set("org/model".into()),
            model_key: Set("org/model".into()),
            compute: Set("cpu".into()),
            mode: Set("independent".into()),
            warmup_runs: Set(0),
            repetitions: Set(1),
            status: Set("completed".into()),
            started_at: Set(1),
            temperature: Set(Some(0.2)),
            ..Default::default()
        }
        .insert(&db)
        .await
        .expect("old run");
        benchmark_run::ActiveModel {
            id: Set("new".into()),
            suite_name: Set("New".into()),
            model_name: Set("org/model:W4A16".into()),
            model_key: Set("org/model".into()),
            compute: Set("npu".into()),
            mode: Set("independent".into()),
            warmup_runs: Set(0),
            repetitions: Set(1),
            status: Set("completed".into()),
            started_at: Set(2),
            temperature: Set(Some(0.2)),
            precision: Set(Some("W4A16".into())),
            nctx: Set(Some(4096)),
            ngl: Set(Some(99)),
            spec_type: Set(Some("ngram".into())),
            spec_p_min: Set(Some(0.75)),
            config_recorded: Set(Some(true)),
            geniex_version: Set(Some("0.3.17".into())),
            total_memory_bytes: Set(Some(16)),
            ..Default::default()
        }
        .insert(&db)
        .await
        .expect("new run");

        let runs = list_runs(&db).await.expect("list");
        let new = runs.iter().find(|r| r.id == "new").expect("new run");
        assert!(new.config.config_recorded);
        assert_eq!(new.config.precision.as_deref(), Some("W4A16"));
        assert_eq!(new.config.nctx, Some(4096));
        assert_eq!(new.config.ngl, Some(99));
        assert_eq!(new.config.spec_type.as_deref(), Some("ngram"));
        assert_eq!(new.config.spec_p_min, Some(0.75));
        assert_eq!(new.config.geniex_version.as_deref(), Some("0.3.17"));
        assert_eq!(new.config.total_memory_bytes, Some(16));

        let old = runs.iter().find(|r| r.id == "old").expect("old run");
        assert!(!old.config.config_recorded);
        assert_eq!(old.config.precision, None);
        assert_eq!(old.config.nctx, None);
        assert_eq!(old.config.temperature, Some(0.2));
    }

    async fn insert_run(db: &DatabaseConnection, id: &str, started_at: i64) {
        use sea_orm::{ActiveModelTrait, Set};
        benchmark_run::ActiveModel {
            id: Set(id.into()),
            suite_name: Set("Suite".into()),
            model_name: Set("org/model".into()),
            model_key: Set("org/model".into()),
            compute: Set("cpu".into()),
            mode: Set("independent".into()),
            warmup_runs: Set(1),
            repetitions: Set(1),
            status: Set("completed".into()),
            started_at: Set(started_at),
            ..Default::default()
        }
        .insert(db)
        .await
        .expect("run");
    }

    async fn insert_step(
        db: &DatabaseConnection,
        id: &str,
        run_id: &str,
        status: &str,
        is_warmup: bool,
        ttft_ms: Option<f64>,
    ) {
        use sea_orm::{ActiveModelTrait, Set};
        benchmark_run_step::ActiveModel {
            id: Set(id.into()),
            run_id: Set(run_id.into()),
            position: Set(0),
            repetition_index: Set(0),
            is_warmup: Set(is_warmup),
            prompt_name: Set("P".into()),
            prompt_text: Set("T".into()),
            ttft_ms: Set(ttft_ms),
            status: Set(status.into()),
            ..Default::default()
        }
        .insert(db)
        .await
        .expect("step");
    }

    #[tokio::test]
    async fn each_run_is_summarised_from_its_own_steps() {
        use crate::commands::benchmark_files::tests::TempStore;

        let store = TempStore::new("runs-own-steps");
        let db = store.db().await;
        insert_run(&db, "a", 3).await;
        insert_run(&db, "b", 2).await;
        insert_run(&db, "c", 1).await;
        insert_step(&db, "a-warm", "a", "completed", true, Some(900.0)).await;
        insert_step(&db, "a-1", "a", "completed", false, Some(100.0)).await;
        insert_step(&db, "a-2", "a", "completed", false, Some(300.0)).await;
        insert_step(&db, "c-1", "c", "failed", false, None).await;

        let runs = list_runs(&db).await.expect("list");
        let ids: Vec<&str> = runs.iter().map(|r| r.id.as_str()).collect();
        assert_eq!(ids, ["a", "b", "c"], "newest first");

        let a = &runs[0].metrics;
        assert_eq!(a.steps_completed, 3);
        assert_eq!(a.mean_ttft_ms, Some(200.0), "warm-up pass is not timed");

        let b = &runs[1].metrics;
        assert_eq!(b.steps_completed, 0);
        assert_eq!(b.steps_failed, 0);
        assert_eq!(b.mean_ttft_ms, None);
        assert_eq!(
            *b,
            RunMetrics::default(),
            "a run with no steps has empty figures"
        );

        let c = &runs[2].metrics;
        assert_eq!(c.steps_completed, 0);
        assert_eq!(c.steps_failed, 1);
        assert_eq!(c.mean_ttft_ms, None);
    }

    #[tokio::test]
    async fn an_empty_database_lists_no_runs() {
        use crate::commands::benchmark_files::tests::TempStore;

        let store = TempStore::new("runs-empty");
        let db = store.db().await;
        assert!(list_runs(&db).await.expect("list").is_empty());
        assert!(steps_by_run(&db, &[], RUN_ID_BATCH)
            .await
            .expect("steps")
            .is_empty());
    }

    #[tokio::test]
    async fn steps_are_the_same_whatever_the_batch_size() {
        use crate::commands::benchmark_files::tests::TempStore;

        let store = TempStore::new("runs-batches");
        let db = store.db().await;
        insert_run(&db, "r1", 3).await;
        insert_run(&db, "r2", 2).await;
        insert_run(&db, "r3", 1).await;
        insert_step(&db, "r1-a", "r1", "completed", false, Some(1.0)).await;
        insert_step(&db, "r1-b", "r1", "skipped", false, None).await;
        insert_step(&db, "r3-a", "r3", "completed", true, Some(2.0)).await;
        let ids: Vec<String> = ["r1", "r2", "r3"].iter().map(|s| s.to_string()).collect();

        let one_at_a_time = steps_by_run(&db, &ids, 1).await.expect("batch of one");
        let all_at_once = steps_by_run(&db, &ids, RUN_ID_BATCH)
            .await
            .expect("one batch");
        assert_eq!(one_at_a_time, all_at_once);
        assert_eq!(all_at_once.get("r1").map(Vec::len), Some(2));
        assert!(
            !all_at_once.contains_key("r2"),
            "a run with no steps has no entry"
        );
    }
}
