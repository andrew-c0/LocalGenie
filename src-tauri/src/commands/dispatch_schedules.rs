//! Dispatch schedules. A schedule is a recurring Dispatch conversation. The frontend runs the timer and
//! starts each run; Rust only stores the schedule, checks what the user sends and records the last run.
//! `recurrence` is a JSON object the frontend reads, stored exactly as it was sent.

use std::collections::HashSet;

use sea_orm::{
    ActiveModelTrait, DatabaseConnection, EntityTrait, QueryOrder, Set, TransactionTrait,
};
use serde::{Deserialize, Serialize};

use super::database::now_millis;
use super::tools::delete_watch_scope;
use crate::entities::dispatch_schedule;

/// Most schedules the user can keep.
pub const MAX_SCHEDULES: usize = 20;
/// Longest schedule name, in characters.
pub const MAX_NAME_CHARS: usize = 60;
/// Longest schedule goal (what each run asks Dispatch to do), in characters.
pub const MAX_GOAL_CHARS: usize = 4000;
/// Longest recurrence JSON text, in characters.
pub const MAX_RECURRENCE_CHARS: usize = 500;
/// Most skills one schedule can attach.
pub const MAX_SKILLS_PER_SCHEDULE: usize = 8;
/// Longest outcome text recorded for a run, in characters.
pub const MAX_OUTCOME_CHARS: usize = 300;

// ─── Types ─────────────────────────────────────────────────────────

/// A schedule as the frontend sees it.
#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DispatchSchedule {
    pub id: String,
    pub name: String,
    pub goal: String,
    pub recurrence: String,
    pub skill_ids: Vec<String>,
    pub model_id: Option<String>,
    pub enabled: bool,
    pub same_conversation: bool,
    pub use_history: bool,
    pub use_memory: bool,
    pub next_run_at: Option<i64>,
    pub last_run_at: Option<i64>,
    pub last_task_id: Option<String>,
    pub last_outcome: Option<String>,
    pub created_at: i64,
    pub updated_at: i64,
}

/// The fields the user sends to create or update a schedule. No `id` creates a schedule.
#[derive(Debug, Clone, PartialEq, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DispatchScheduleInput {
    pub id: Option<String>,
    pub name: String,
    pub goal: String,
    pub recurrence: String,
    pub skill_ids: Vec<String>,
    pub model_id: Option<String>,
    pub enabled: bool,
    /// Missing reads as false, so a save from an older frontend starts a new conversation per run.
    #[serde(default)]
    pub same_conversation: bool,
    /// Missing reads as false. Stored as false unless `same_conversation` is also true.
    #[serde(default)]
    pub use_history: bool,
    /// Missing reads as true, so a save from an older frontend keeps the runs on Dispatch memory.
    #[serde(default = "default_use_memory")]
    pub use_memory: bool,
    pub next_run_at: Option<i64>,
}

/// The default for a save that leaves `useMemory` out: memory is on.
fn default_use_memory() -> bool {
    true
}

/// What the frontend records after a run starts. The run fields of a schedule are set only here.
#[derive(Debug, Clone, PartialEq)]
pub struct ScheduleRun {
    pub last_run_at: i64,
    pub next_run_at: Option<i64>,
    pub last_task_id: Option<String>,
    pub outcome: String,
}

// ─── Pure rules ────────────────────────────────────────────────────

/// The name without its surrounding spaces. A name is 1 to `MAX_NAME_CHARS` characters.
fn validate_name(name: &str) -> Result<String, String> {
    let name = name.trim();
    if name.is_empty() {
        return Err("A schedule needs a name.".to_owned());
    }
    if name.chars().count() > MAX_NAME_CHARS {
        return Err(format!(
            "A schedule name can be at most {MAX_NAME_CHARS} characters."
        ));
    }
    Ok(name.to_owned())
}

/// The goal without its surrounding spaces. A goal is 1 to `MAX_GOAL_CHARS` characters.
fn validate_goal(goal: &str) -> Result<String, String> {
    let goal = goal.trim();
    if goal.is_empty() {
        return Err("A schedule needs a goal (what Dispatch should do).".to_owned());
    }
    if goal.chars().count() > MAX_GOAL_CHARS {
        return Err(format!(
            "A schedule's goal can be at most {MAX_GOAL_CHARS} characters."
        ));
    }
    Ok(goal.to_owned())
}

/// The recurrence must be a JSON object of at most `MAX_RECURRENCE_CHARS` characters.
fn validate_recurrence(recurrence: &str) -> Result<(), String> {
    if recurrence.chars().count() > MAX_RECURRENCE_CHARS {
        return Err(format!(
            "A schedule's recurrence can be at most {MAX_RECURRENCE_CHARS} characters."
        ));
    }
    match serde_json::from_str::<serde_json::Value>(recurrence) {
        Ok(serde_json::Value::Object(_)) => Ok(()),
        _ => Err("A schedule's recurrence must be a JSON object.".to_owned()),
    }
}

/// At most `MAX_SKILLS_PER_SCHEDULE` skill ids, none listed twice.
fn validate_skill_ids(skill_ids: &[String]) -> Result<(), String> {
    if skill_ids.len() > MAX_SKILLS_PER_SCHEDULE {
        return Err(format!(
            "A schedule can use at most {MAX_SKILLS_PER_SCHEDULE} skills."
        ));
    }
    let distinct: HashSet<&str> = skill_ids.iter().map(String::as_str).collect();
    if distinct.len() != skill_ids.len() {
        return Err("A schedule cannot list the same skill twice.".to_owned());
    }
    Ok(())
}

/// The outcome text is at most `MAX_OUTCOME_CHARS` characters.
fn validate_outcome(outcome: &str) -> Result<(), String> {
    if outcome.chars().count() > MAX_OUTCOME_CHARS {
        return Err(format!(
            "A schedule's outcome can be at most {MAX_OUTCOME_CHARS} characters."
        ));
    }
    Ok(())
}

/// The JSON text stored in `dispatch_schedules.skill_ids`.
fn skill_ids_to_json(skill_ids: &[String]) -> Result<String, String> {
    serde_json::to_string(skill_ids).map_err(|e| e.to_string())
}

/// Reads the stored skill ids. A value that is not a list of strings reads as no skills, never an error.
fn skill_ids_from_json(text: &str) -> Vec<String> {
    serde_json::from_str(text).unwrap_or_default()
}

// ─── Rows ──────────────────────────────────────────────────────────

fn schedule_from_row(row: dispatch_schedule::Model) -> DispatchSchedule {
    DispatchSchedule {
        skill_ids: skill_ids_from_json(&row.skill_ids),
        id: row.id,
        name: row.name,
        goal: row.goal,
        recurrence: row.recurrence,
        model_id: row.model_id,
        enabled: row.enabled,
        same_conversation: row.same_conversation,
        use_history: row.use_history,
        use_memory: row.use_memory,
        next_run_at: row.next_run_at,
        last_run_at: row.last_run_at,
        last_task_id: row.last_task_id,
        last_outcome: row.last_outcome,
        created_at: row.created_at,
        updated_at: row.updated_at,
    }
}

/// Every column set, so an insert or update writes the whole row.
fn active_row(row: dispatch_schedule::Model) -> dispatch_schedule::ActiveModel {
    dispatch_schedule::ActiveModel {
        id: Set(row.id),
        name: Set(row.name),
        goal: Set(row.goal),
        recurrence: Set(row.recurrence),
        skill_ids: Set(row.skill_ids),
        model_id: Set(row.model_id),
        enabled: Set(row.enabled),
        same_conversation: Set(row.same_conversation),
        use_history: Set(row.use_history),
        use_memory: Set(row.use_memory),
        next_run_at: Set(row.next_run_at),
        last_run_at: Set(row.last_run_at),
        last_task_id: Set(row.last_task_id),
        last_outcome: Set(row.last_outcome),
        created_at: Set(row.created_at),
        updated_at: Set(row.updated_at),
    }
}

// ─── Database ──────────────────────────────────────────────────────

/// Every schedule, oldest first.
pub async fn list_schedules(db: &DatabaseConnection) -> Result<Vec<DispatchSchedule>, String> {
    dispatch_schedule::Entity::find()
        .order_by_asc(dispatch_schedule::Column::CreatedAt)
        .order_by_asc(dispatch_schedule::Column::Id)
        .all(db)
        .await
        .map(|rows| rows.into_iter().map(schedule_from_row).collect())
        .map_err(|e| e.to_string())
}

/// The write a save makes: a new row, or the replacement of an existing one.
enum ScheduleWrite {
    Insert(dispatch_schedule::Model),
    Update(dispatch_schedule::Model),
}

/// Checks a save against the stored schedules and returns the row to write. It does no database work,
/// so the rules stand apart from the writes. `new_id` is used only when the input has no id. An update
/// keeps the run fields and `created_at` of the stored row.
fn plan_schedule_write(
    existing: &[dispatch_schedule::Model],
    input: DispatchScheduleInput,
    new_id: String,
    now: i64,
) -> Result<ScheduleWrite, String> {
    let name = validate_name(&input.name)?;
    let goal = validate_goal(&input.goal)?;
    validate_recurrence(&input.recurrence)?;
    validate_skill_ids(&input.skill_ids)?;
    let skill_ids = skill_ids_to_json(&input.skill_ids)?;
    // History only means something when the runs share one conversation.
    let same_conversation = input.same_conversation;
    let use_history = input.same_conversation && input.use_history;
    match input.id {
        None => {
            if existing.len() >= MAX_SCHEDULES {
                return Err(format!("You can keep up to {MAX_SCHEDULES} schedules."));
            }
            Ok(ScheduleWrite::Insert(dispatch_schedule::Model {
                id: new_id,
                name,
                goal,
                recurrence: input.recurrence,
                skill_ids,
                model_id: input.model_id,
                enabled: input.enabled,
                same_conversation,
                use_history,
                use_memory: input.use_memory,
                next_run_at: input.next_run_at,
                last_run_at: None,
                last_task_id: None,
                last_outcome: None,
                created_at: now,
                updated_at: now,
            }))
        }
        Some(id) => {
            let stored = existing
                .iter()
                .find(|r| r.id == id)
                .ok_or_else(|| "Dispatch schedule not found.".to_owned())?;
            Ok(ScheduleWrite::Update(dispatch_schedule::Model {
                id,
                name,
                goal,
                recurrence: input.recurrence,
                skill_ids,
                model_id: input.model_id,
                enabled: input.enabled,
                same_conversation,
                use_history,
                use_memory: input.use_memory,
                next_run_at: input.next_run_at,
                last_run_at: stored.last_run_at,
                last_task_id: stored.last_task_id.clone(),
                last_outcome: stored.last_outcome.clone(),
                created_at: stored.created_at,
                updated_at: now,
            }))
        }
    }
}

/// Creates a schedule when `input.id` is None, otherwise updates that schedule. The checks and the write
/// run in one transaction, so two saves cannot both pass the schedule limit.
pub async fn save_schedule(
    db: &DatabaseConnection,
    input: DispatchScheduleInput,
) -> Result<DispatchSchedule, String> {
    let txn = db.begin().await.map_err(|e| e.to_string())?;
    let existing = dispatch_schedule::Entity::find()
        .all(&txn)
        .await
        .map_err(|e| e.to_string())?;
    let write = plan_schedule_write(
        &existing,
        input,
        uuid::Uuid::new_v4().to_string(),
        now_millis(),
    )?;
    let row = match write {
        ScheduleWrite::Insert(row) => active_row(row).insert(&txn).await,
        ScheduleWrite::Update(row) => active_row(row).update(&txn).await,
    }
    .map_err(|e| e.to_string())?;
    txn.commit().await.map_err(|e| e.to_string())?;
    Ok(schedule_from_row(row))
}

/// Deletes a schedule and the page versions its `web_fetch` watch stored. A missing schedule is a no-op.
pub async fn delete_schedule(db: &DatabaseConnection, id: &str) -> Result<(), String> {
    let txn = db.begin().await.map_err(|e| e.to_string())?;
    dispatch_schedule::Entity::delete_by_id(id)
        .exec(&txn)
        .await
        .map_err(|e| e.to_string())?;
    delete_watch_scope(&txn, id).await?;
    txn.commit().await.map_err(|e| e.to_string())
}

/// Records a run: sets the run fields and `updated_at`, and leaves the rest of the schedule alone.
pub async fn record_schedule_run(
    db: &DatabaseConnection,
    id: &str,
    run: ScheduleRun,
) -> Result<DispatchSchedule, String> {
    validate_outcome(&run.outcome)?;
    let txn = db.begin().await.map_err(|e| e.to_string())?;
    let mut row = dispatch_schedule::Entity::find_by_id(id)
        .one(&txn)
        .await
        .map_err(|e| e.to_string())?
        .ok_or_else(|| "Dispatch schedule not found.".to_owned())?;
    row.last_run_at = Some(run.last_run_at);
    row.next_run_at = run.next_run_at;
    row.last_task_id = run.last_task_id;
    row.last_outcome = Some(run.outcome);
    row.updated_at = now_millis();
    let saved = active_row(row)
        .update(&txn)
        .await
        .map_err(|e| e.to_string())?;
    txn.commit().await.map_err(|e| e.to_string())?;
    Ok(schedule_from_row(saved))
}

// ─── Commands ──────────────────────────────────────────────────────

#[tauri::command]
pub async fn dispatch_schedule_list(
    db: tauri::State<'_, DatabaseConnection>,
) -> Result<Vec<DispatchSchedule>, String> {
    list_schedules(&db).await
}

#[tauri::command]
pub async fn dispatch_schedule_save(
    db: tauri::State<'_, DatabaseConnection>,
    schedule: DispatchScheduleInput,
) -> Result<DispatchSchedule, String> {
    save_schedule(&db, schedule).await
}

#[tauri::command]
pub async fn dispatch_schedule_delete(
    db: tauri::State<'_, DatabaseConnection>,
    id: String,
) -> Result<(), String> {
    delete_schedule(&db, &id).await
}

#[tauri::command]
pub async fn dispatch_schedule_record_run(
    db: tauri::State<'_, DatabaseConnection>,
    id: String,
    last_run_at: i64,
    next_run_at: Option<i64>,
    last_task_id: Option<String>,
    outcome: String,
) -> Result<DispatchSchedule, String> {
    let run = ScheduleRun {
        last_run_at,
        next_run_at,
        last_task_id,
        outcome,
    };
    record_schedule_run(&db, &id, run).await
}

// ─── Tests ─────────────────────────────────────────────────────────

#[cfg(test)]
mod tests;
