//! The suite as a run reads it: its steps, with each prompt, its keywords and its files, and where a step
//! sits in the run.

use crate::commands::attachments::{read_attachment_file, AttachmentFile};
use crate::commands::chat_helpers::strip_precision;
use crate::entities::{
    benchmark_file, benchmark_prompt, benchmark_prompt_file, benchmark_prompt_keyword,
    benchmark_step_file, benchmark_suite, benchmark_suite_step,
};
use sea_orm::{ColumnTrait, DatabaseConnection, EntityTrait, QueryFilter, QueryOrder};
use std::collections::HashMap;
use std::path::Path;

/// Where a step sits in the run: which pass and which position.
#[derive(Debug, Clone, Copy)]
pub(super) struct Cursor {
    pub(super) pass: i32,
    pub(super) total_passes: i32,
    pub(super) index: i32,
    pub(super) total_steps: i32,
    pub(super) is_warmup: bool,
}

/// The suite as the runner needs it, read once when the run starts.
#[derive(Debug, Clone)]
pub(super) struct Plan {
    pub(super) suite_id: String,
    pub(super) suite_name: String,
    pub(super) mode: String,
    pub(super) warmup_runs: i32,
    pub(super) repetitions: i32,
    pub(super) steps: Vec<PlanStep>,
    /// Each prompt once, for the run counter.
    pub(super) prompt_ids: Vec<String>,
}

#[derive(Debug, Clone)]
pub(super) struct PlanStep {
    pub(super) prompt_name: String,
    pub(super) prompt_text: String,
    pub(super) keywords: Vec<String>,
    pub(super) match_rule: String,
    /// The prompt's files, then the step's extra files.
    pub(super) attachments: Vec<AttachmentFile>,
    /// Snapshots of the same files, kept with the run.
    pub(super) files: Vec<FileRecord>,
}

#[derive(Debug, Clone)]
pub(super) struct FileRecord {
    pub(super) name: String,
    pub(super) kind: String,
    pub(super) size: Option<i64>,
    pub(super) sha256: String,
}

/// True when two names are the same model: equal once the precision suffix is removed, or with the
/// same repository name under another org.
pub(super) fn same_model(loaded: &str, wanted: &str) -> bool {
    let a = strip_precision(loaded);
    let b = strip_precision(wanted);
    a == b || short_name(a) == short_name(b)
}

/// The repository name without its org: "unsloth/Qwen3.5-0.8B-GGUF" -> "Qwen3.5-0.8B-GGUF".
fn short_name(name: &str) -> &str {
    name.rsplit('/').next().unwrap_or(name)
}

/// The rows a plan reads, fetched once per table for all the steps of a suite.
#[derive(Default)]
struct PlanRows {
    prompts: HashMap<String, benchmark_prompt::Model>,
    /// Keywords by prompt id, in position order.
    keywords: HashMap<String, Vec<String>>,
    /// File ids by prompt id, in position order.
    prompt_files: HashMap<String, Vec<String>>,
    /// File ids by step id, in position order.
    step_files: HashMap<String, Vec<String>>,
    files: HashMap<String, benchmark_file::Model>,
}

impl PlanRows {
    /// Reads the prompts, keywords and files of the steps. Missing rows are left out here; the
    /// caller reports them in step order.
    async fn load(
        db: &DatabaseConnection,
        steps: &[benchmark_suite_step::Model],
    ) -> Result<Self, String> {
        if steps.is_empty() {
            return Ok(Self::default());
        }
        let prompt_ids: Vec<String> = steps.iter().map(|s| s.prompt_id.clone()).collect();
        let step_ids: Vec<String> = steps.iter().map(|s| s.id.clone()).collect();

        let prompts: HashMap<String, benchmark_prompt::Model> = benchmark_prompt::Entity::find()
            .filter(benchmark_prompt::Column::Id.is_in(prompt_ids.clone()))
            .all(db)
            .await
            .map_err(|e| e.to_string())?
            .into_iter()
            .map(|prompt| (prompt.id.clone(), prompt))
            .collect();
        let keywords = benchmark_prompt_keyword::Entity::find()
            .filter(benchmark_prompt_keyword::Column::PromptId.is_in(prompt_ids.clone()))
            .order_by_asc(benchmark_prompt_keyword::Column::Position)
            .all(db)
            .await
            .map_err(|e| e.to_string())?;
        let prompt_file_rows = benchmark_prompt_file::Entity::find()
            .filter(benchmark_prompt_file::Column::PromptId.is_in(prompt_ids))
            .order_by_asc(benchmark_prompt_file::Column::Position)
            .all(db)
            .await
            .map_err(|e| e.to_string())?;
        let step_file_rows = benchmark_step_file::Entity::find()
            .filter(benchmark_step_file::Column::StepId.is_in(step_ids))
            .order_by_asc(benchmark_step_file::Column::Position)
            .all(db)
            .await
            .map_err(|e| e.to_string())?;

        let file_ids: Vec<String> = prompt_file_rows
            .iter()
            .map(|l| l.file_id.clone())
            .chain(step_file_rows.iter().map(|l| l.file_id.clone()))
            .collect();
        let files: HashMap<String, benchmark_file::Model> = if file_ids.is_empty() {
            HashMap::new()
        } else {
            benchmark_file::Entity::find()
                .filter(benchmark_file::Column::Id.is_in(file_ids))
                .all(db)
                .await
                .map_err(|e| e.to_string())?
                .into_iter()
                .map(|file| (file.id.clone(), file))
                .collect()
        };
        Ok(Self {
            prompts,
            keywords: group_in_order(keywords, |k| k.prompt_id.as_str(), |k| k.keyword),
            prompt_files: group_in_order(prompt_file_rows, |l| l.prompt_id.as_str(), |l| l.file_id),
            step_files: group_in_order(step_file_rows, |l| l.step_id.as_str(), |l| l.file_id),
            files,
        })
    }
}

/// Groups rows by `key`. Each group keeps the order the rows came in.
fn group_in_order<R>(
    rows: Vec<R>,
    key: impl Fn(&R) -> &str,
    value: impl Fn(R) -> String,
) -> HashMap<String, Vec<String>> {
    let mut grouped: HashMap<String, Vec<String>> = HashMap::new();
    for row in rows {
        let owner = key(&row).to_owned();
        grouped.entry(owner).or_default().push(value(row));
    }
    grouped
}

/// Reads the suite's steps in order, with each prompt, its keywords and its files.
pub(super) async fn build_plan(db: &DatabaseConnection, suite_id: &str) -> Result<Plan, String> {
    let suite = benchmark_suite::Entity::find_by_id(suite_id)
        .one(db)
        .await
        .map_err(|e| e.to_string())?
        .ok_or_else(|| "This suite no longer exists.".to_string())?;
    let step_rows = benchmark_suite_step::Entity::find()
        .filter(benchmark_suite_step::Column::SuiteId.eq(suite_id))
        .order_by_asc(benchmark_suite_step::Column::Position)
        .all(db)
        .await
        .map_err(|e| e.to_string())?;

    let rows = PlanRows::load(db, &step_rows).await?;
    let mut steps = Vec::with_capacity(step_rows.len());
    let mut prompt_ids: Vec<String> = Vec::new();
    for row in &step_rows {
        let prompt = rows
            .prompts
            .get(&row.prompt_id)
            .ok_or_else(|| "A prompt in this suite is no longer in the library.".to_string())?;
        let keywords = rows.keywords.get(&prompt.id).cloned().unwrap_or_default();
        let prompt_file_ids = rows
            .prompt_files
            .get(&prompt.id)
            .cloned()
            .unwrap_or_default();
        let step_file_ids = rows.step_files.get(&row.id).cloned().unwrap_or_default();

        let mut attachments = Vec::new();
        let mut files = Vec::new();
        for id in prompt_file_ids.iter().chain(step_file_ids.iter()) {
            let file = rows
                .files
                .get(id)
                .ok_or_else(|| "A file in this suite is no longer in the library.".to_string())?;
            // Reading decodes and scales images, which is too slow for an async worker.
            let path = file.stored_path.clone();
            let read_outcome =
                tokio::task::spawn_blocking(move || read_attachment_file(Path::new(&path)))
                    .await
                    .map_err(|e| format!("{}: {e}", file.name))?;
            let attachment = read_outcome.map_err(|e| format!("{}: {e}", file.name))?;
            files.push(FileRecord {
                name: file.name.clone(),
                kind: file.kind.clone(),
                size: file.size,
                sha256: file.sha256.clone(),
            });
            attachments.push(attachment);
        }

        if !prompt_ids.contains(&prompt.id) {
            prompt_ids.push(prompt.id.clone());
        }
        steps.push(PlanStep {
            prompt_name: prompt.name.clone(),
            prompt_text: prompt.text.clone(),
            keywords,
            match_rule: prompt.match_rule.clone(),
            attachments,
            files,
        });
    }

    Ok(Plan {
        suite_id: suite.id,
        suite_name: suite.name,
        mode: suite.mode,
        warmup_runs: suite.warmup_runs,
        repetitions: suite.repetitions,
        steps,
        prompt_ids,
    })
}
