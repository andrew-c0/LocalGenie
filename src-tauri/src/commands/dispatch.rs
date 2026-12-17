//! Dispatch (agent mode). A task is a chat session of kind `dispatch` plus one `dispatch_tasks` row.
//! The runner is in the frontend; this module stores a task, its status, notes, report and error. A
//! task is a long-lived conversation with no step or time limit, so its stored limits are zeros. The
//! messages live in the task's session.

use std::str::FromStr;

use sea_orm::sea_query::Expr;
use sea_orm::{
    ActiveModelTrait, ColumnTrait, DatabaseConnection, EntityTrait, QueryFilter, QueryOrder, Set,
    TransactionTrait,
};
use serde::{Deserialize, Deserializer, Serialize};

use super::database::{now_millis, remove_session};
use super::dispatch_memories::normalize_content;
use super::dispatch_skills::{
    snapshot_from_json, snapshot_to_json, validate_attached, AttachedSkill,
};
use crate::entities::{chat_session, dispatch_task};

/// The session title is the goal cut to this many characters.
const TITLE_CHARS: usize = 60;
/// The notes a task keeps, in characters. A longer text is cut.
const NOTES_CHARS: usize = 1500;
/// The limits every new task stores. Zero means no limit.
const NO_LIMITS: Limits = Limits {
    max_steps: 0,
    max_minutes: 0,
};
/// The longest schedule id a task may store, in characters.
const SCHEDULE_ID_CHARS: usize = 100;
/// The most memory entries one task keeps. The entries are a snapshot of the active Dispatch memory.
pub const MAX_TASK_MEMORY: usize = 50;
/// Every task's session runs compaction on at the 70 percent threshold (the per-chat override).
const TASK_SESSION_OVERRIDES: &str = r#"{"compaction":true,"compactionThreshold":70}"#;

// ─── Types ─────────────────────────────────────────────────────────

/// Where a task stands. Stored and sent as its snake_case name.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum DispatchStatus {
    Queued,
    Running,
    NeedsYou,
    Done,
    Failed,
    Stopped,
    Interrupted,
}

impl DispatchStatus {
    pub fn as_str(self) -> &'static str {
        match self {
            Self::Queued => "queued",
            Self::Running => "running",
            Self::NeedsYou => "needs_you",
            Self::Done => "done",
            Self::Failed => "failed",
            Self::Stopped => "stopped",
            Self::Interrupted => "interrupted",
        }
    }
}

impl FromStr for DispatchStatus {
    type Err = String;

    fn from_str(text: &str) -> Result<Self, Self::Err> {
        match text {
            "queued" => Ok(Self::Queued),
            "running" => Ok(Self::Running),
            "needs_you" => Ok(Self::NeedsYou),
            "done" => Ok(Self::Done),
            "failed" => Ok(Self::Failed),
            "stopped" => Ok(Self::Stopped),
            "interrupted" => Ok(Self::Interrupted),
            other => Err(format!("unknown dispatch status: {other}")),
        }
    }
}

/// Step and minute caps stored with a task. A zero means no limit. New tasks store zeros.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Limits {
    pub max_steps: u32,
    pub max_minutes: u32,
}

/// The memory a new task starts with: the entries the user sent, and whether the task uses memory at all.
/// A task that does not use memory stores no entries, but the entries are still checked.
#[derive(Debug, Clone, PartialEq, Eq, Default)]
pub struct TaskMemory {
    pub entries: Vec<String>,
    pub use_memory: bool,
}

/// A task as the frontend sees it.
#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DispatchTask {
    pub id: String,
    pub session_id: String,
    pub goal: String,
    pub status: DispatchStatus,
    pub allowed_tools: Vec<String>,
    pub limits: Limits,
    /// The skills attached to the task, a snapshot. Replaced when a patch sends `skills`.
    pub skills: Vec<AttachedSkill>,
    /// The active Dispatch memory the task uses, a snapshot. Empty when `use_memory` is off.
    pub memory: Vec<String>,
    /// Whether the conversation uses Dispatch memory.
    pub use_memory: bool,
    /// The schedule that started this conversation, or none. Set once; deleting the schedule keeps it.
    pub schedule_id: Option<String>,
    pub notes: String,
    pub report: Option<String>,
    pub error: Option<String>,
    pub steps: u32,
    pub created_at: i64,
    pub started_at: Option<i64>,
    pub finished_at: Option<i64>,
}

/// The fields of a task that change. A field left out keeps its value. For `report` and `error`, an
/// explicit `null` clears the field and a value sets it. `allowed_tools`, `skills` and `memory` replace the
/// stored list when sent, and are checked the same way as on create.
#[derive(Debug, Clone, Default, PartialEq, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DispatchPatch {
    pub status: Option<DispatchStatus>,
    pub notes: Option<String>,
    #[serde(default, deserialize_with = "present_or_null")]
    pub report: Option<Option<String>>,
    #[serde(default, deserialize_with = "present_or_null")]
    pub error: Option<Option<String>>,
    pub steps: Option<u32>,
    pub started_at: Option<i64>,
    pub finished_at: Option<i64>,
    pub allowed_tools: Option<Vec<String>>,
    pub skills: Option<Vec<AttachedSkill>>,
    pub memory: Option<Vec<String>>,
    /// Turns memory on or off for the task. A missing value keeps the stored setting.
    pub use_memory: Option<bool>,
}

/// Reads a field that may be `null`. A `null` becomes `Some(None)`, so the patch clears the field. A
/// missing field stays `None` through `#[serde(default)]`, so the patch leaves it alone.
fn present_or_null<'de, D>(deserializer: D) -> Result<Option<Option<String>>, D::Error>
where
    D: Deserializer<'de>,
{
    Option::<String>::deserialize(deserializer).map(Some)
}

// ─── Pure rules ────────────────────────────────────────────────────

/// The goal without its surrounding spaces. An empty goal is refused.
pub fn validate_goal(goal: &str) -> Result<String, String> {
    let goal = goal.trim();
    if goal.is_empty() {
        return Err("A Dispatch task needs a goal.".to_owned());
    }
    Ok(goal.to_owned())
}

/// The schedule id as given. A blank id reads as none. An id longer than the limit is refused.
pub fn validate_schedule_id(schedule_id: Option<String>) -> Result<Option<String>, String> {
    let Some(schedule_id) = schedule_id.filter(|id| !id.trim().is_empty()) else {
        return Ok(None);
    };
    if schedule_id.chars().count() > SCHEDULE_ID_CHARS {
        return Err(format!(
            "A schedule id can be at most {SCHEDULE_ID_CHARS} characters."
        ));
    }
    Ok(Some(schedule_id))
}

/// Tool names, trimmed and without repeats, in the order given. An empty name is refused.
pub fn validate_tools(names: Vec<String>) -> Result<Vec<String>, String> {
    let mut kept: Vec<String> = Vec::with_capacity(names.len());
    for name in names {
        let name = name.trim();
        if name.is_empty() {
            return Err("A tool name cannot be empty.".to_owned());
        }
        if !kept.iter().any(|known| known == name) {
            kept.push(name.to_owned());
        }
    }
    Ok(kept)
}

/// The first `max` characters of `text`. The cut falls between characters, never inside one.
pub fn take_chars(text: &str, max: usize) -> String {
    text.chars().take(max).collect()
}

/// The memory entries a task keeps: at most `MAX_TASK_MEMORY`, each stored as `normalize_content` gives it
/// (trimmed, whitespace collapsed, 1 to 200 characters).
pub fn validate_task_memory(entries: Vec<String>) -> Result<Vec<String>, String> {
    if entries.len() > MAX_TASK_MEMORY {
        return Err(format!(
            "A Dispatch task can keep at most {MAX_TASK_MEMORY} memory entries."
        ));
    }
    entries
        .iter()
        .map(|entry| normalize_content(entry))
        .collect()
}

/// The JSON text stored in `dispatch_tasks.memory`.
fn memory_to_json(memory: &[String]) -> Result<String, String> {
    serde_json::to_string(memory).map_err(|e| e.to_string())
}

/// Reads the stored memory snapshot. A value that is not a list of strings reads as no memory, never an
/// error.
fn memory_from_json(text: &str) -> Vec<String> {
    serde_json::from_str(text).unwrap_or_default()
}

/// Checks the tool list, skills and memory a patch sends, with the same rules as create. A list left out
/// stays `None`, so the patch keeps the stored list.
pub fn validate_patch(patch: DispatchPatch) -> Result<DispatchPatch, String> {
    Ok(DispatchPatch {
        allowed_tools: patch.allowed_tools.map(validate_tools).transpose()?,
        skills: patch.skills.map(validate_attached).transpose()?,
        memory: patch.memory.map(validate_task_memory).transpose()?,
        ..patch
    })
}

/// Applies `patch` to `task`. Notes are cut to the notes length. A task that ends up without memory stores
/// no entries. The patch must have passed `validate_patch` first.
pub fn apply_patch(task: &mut DispatchTask, patch: DispatchPatch) {
    if let Some(status) = patch.status {
        task.status = status;
    }
    if let Some(notes) = patch.notes {
        task.notes = take_chars(&notes, NOTES_CHARS);
    }
    if let Some(report) = patch.report {
        task.report = report;
    }
    if let Some(error) = patch.error {
        task.error = error;
    }
    if let Some(steps) = patch.steps {
        task.steps = steps;
    }
    if let Some(started_at) = patch.started_at {
        task.started_at = Some(started_at);
    }
    if let Some(finished_at) = patch.finished_at {
        task.finished_at = Some(finished_at);
    }
    if let Some(allowed_tools) = patch.allowed_tools {
        task.allowed_tools = allowed_tools;
    }
    if let Some(skills) = patch.skills {
        task.skills = skills;
    }
    if let Some(use_memory) = patch.use_memory {
        task.use_memory = use_memory;
    }
    // A task that does not use memory keeps no entries, whether or not the patch carried a list.
    if !task.use_memory {
        task.memory = Vec::new();
    } else if let Some(memory) = patch.memory {
        task.memory = memory;
    }
}

// ─── Rows ──────────────────────────────────────────────────────────

fn task_from_row(row: dispatch_task::Model) -> Result<DispatchTask, String> {
    Ok(DispatchTask {
        status: row.status.parse()?,
        allowed_tools: serde_json::from_str(&row.allowed_tools)
            .map_err(|e| format!("stored allowed tools are unreadable: {e}"))?,
        limits: serde_json::from_str(&row.limits)
            .map_err(|e| format!("stored limits are unreadable: {e}"))?,
        skills: snapshot_from_json(&row.skills),
        memory: memory_from_json(&row.memory),
        use_memory: row.use_memory,
        schedule_id: row.schedule_id,
        steps: u32::try_from(row.steps).unwrap_or(u32::MAX),
        id: row.id,
        session_id: row.session_id,
        goal: row.goal,
        notes: row.notes,
        report: row.report,
        error: row.error,
        created_at: row.created_at,
        started_at: row.started_at,
        finished_at: row.finished_at,
    })
}

fn row_from_task(task: &DispatchTask) -> Result<dispatch_task::Model, String> {
    Ok(dispatch_task::Model {
        id: task.id.clone(),
        session_id: task.session_id.clone(),
        goal: task.goal.clone(),
        status: task.status.as_str().to_owned(),
        allowed_tools: serde_json::to_string(&task.allowed_tools).map_err(|e| e.to_string())?,
        limits: serde_json::to_string(&task.limits).map_err(|e| e.to_string())?,
        skills: snapshot_to_json(&task.skills)?,
        memory: memory_to_json(&task.memory)?,
        use_memory: task.use_memory,
        schedule_id: task.schedule_id.clone(),
        notes: task.notes.clone(),
        report: task.report.clone(),
        error: task.error.clone(),
        steps: i64::from(task.steps),
        created_at: task.created_at,
        started_at: task.started_at,
        finished_at: task.finished_at,
    })
}

/// Every column set, so an update writes the whole row. `into_active_model` would mark them unchanged.
fn active_row(row: dispatch_task::Model) -> dispatch_task::ActiveModel {
    dispatch_task::ActiveModel {
        id: Set(row.id),
        session_id: Set(row.session_id),
        goal: Set(row.goal),
        status: Set(row.status),
        allowed_tools: Set(row.allowed_tools),
        limits: Set(row.limits),
        skills: Set(row.skills),
        memory: Set(row.memory),
        use_memory: Set(row.use_memory),
        schedule_id: Set(row.schedule_id),
        notes: Set(row.notes),
        report: Set(row.report),
        error: Set(row.error),
        steps: Set(row.steps),
        created_at: Set(row.created_at),
        started_at: Set(row.started_at),
        finished_at: Set(row.finished_at),
    }
}

// ─── Database ──────────────────────────────────────────────────────

/// Every task, newest first.
pub async fn list_tasks(db: &DatabaseConnection) -> Result<Vec<DispatchTask>, String> {
    dispatch_task::Entity::find()
        .order_by_desc(dispatch_task::Column::CreatedAt)
        .order_by_desc(dispatch_task::Column::Id)
        .all(db)
        .await
        .map_err(|e| e.to_string())?
        .into_iter()
        .map(task_from_row)
        .collect()
}

/// Creates a task and its dispatch session in one transaction. The task starts queued with no limits.
/// The attached skills and the memory are stored as snapshots on the task row. The memory is stored only
/// when the task uses memory. `schedule_id` names the schedule that started the conversation, if one did.
pub async fn create_task(
    db: &DatabaseConnection,
    goal: &str,
    allowed_tools: Vec<String>,
    skills: Vec<AttachedSkill>,
    schedule_id: Option<String>,
    memory: TaskMemory,
) -> Result<DispatchTask, String> {
    let goal = validate_goal(goal)?;
    let allowed_tools = validate_tools(allowed_tools)?;
    let skills = validate_attached(skills)?;
    let schedule_id = validate_schedule_id(schedule_id)?;
    let use_memory = memory.use_memory;
    let memory = validate_task_memory(memory.entries)?;
    let memory = if use_memory { memory } else { Vec::new() };
    let now = now_millis();
    let task = DispatchTask {
        id: uuid::Uuid::new_v4().to_string(),
        session_id: uuid::Uuid::new_v4().to_string(),
        goal,
        status: DispatchStatus::Queued,
        allowed_tools,
        limits: NO_LIMITS,
        skills,
        memory,
        use_memory,
        schedule_id,
        notes: String::new(),
        report: None,
        error: None,
        steps: 0,
        created_at: now,
        started_at: None,
        finished_at: None,
    };
    let session = chat_session::ActiveModel {
        id: Set(task.session_id.clone()),
        title: Set(take_chars(&task.goal, TITLE_CHARS)),
        model_id: Set(None),
        context_chars: Set(0),
        created_at: Set(now),
        updated_at: Set(now),
        pinned: Set(false),
        settings_overrides: Set(Some(TASK_SESSION_OVERRIDES.to_owned())),
        kind: Set(chat_session::KIND_DISPATCH.to_owned()),
    };
    let row = active_row(row_from_task(&task)?);

    let txn = db.begin().await.map_err(|e| e.to_string())?;
    session.insert(&txn).await.map_err(|e| e.to_string())?;
    row.insert(&txn).await.map_err(|e| e.to_string())?;
    txn.commit().await.map_err(|e| e.to_string())?;
    Ok(task)
}

/// Applies `patch` to a task and returns it as stored. A patch that fails the checks is refused before
/// anything is read or written. A missing task is an error.
pub async fn update_task(
    db: &DatabaseConnection,
    id: &str,
    patch: DispatchPatch,
) -> Result<DispatchTask, String> {
    let patch = validate_patch(patch)?;
    let txn = db.begin().await.map_err(|e| e.to_string())?;
    let row = dispatch_task::Entity::find_by_id(id)
        .one(&txn)
        .await
        .map_err(|e| e.to_string())?
        .ok_or_else(|| "Dispatch task not found.".to_owned())?;
    let mut task = task_from_row(row)?;
    apply_patch(&mut task, patch);
    active_row(row_from_task(&task)?)
        .update(&txn)
        .await
        .map_err(|e| e.to_string())?;
    txn.commit().await.map_err(|e| e.to_string())?;
    Ok(task)
}

/// Deletes a task, its session and the session's messages in one transaction. A missing task is a
/// no-op.
pub async fn delete_task(db: &DatabaseConnection, id: &str) -> Result<(), String> {
    let txn = db.begin().await.map_err(|e| e.to_string())?;
    let Some(row) = dispatch_task::Entity::find_by_id(id)
        .one(&txn)
        .await
        .map_err(|e| e.to_string())?
    else {
        return Ok(());
    };
    dispatch_task::Entity::delete_by_id(id)
        .exec(&txn)
        .await
        .map_err(|e| e.to_string())?;
    remove_session(&txn, &row.session_id).await?;
    txn.commit().await.map_err(|e| e.to_string())
}

/// Marks every task that was queued, running or waiting for an approval (`needs_you`) as interrupted.
/// Run once at startup, since a restart ended them. Returns how many tasks changed.
pub async fn interrupt_unfinished(db: &DatabaseConnection) -> Result<u64, String> {
    let unfinished = [
        DispatchStatus::Queued.as_str(),
        DispatchStatus::Running.as_str(),
        DispatchStatus::NeedsYou.as_str(),
    ];
    let result = dispatch_task::Entity::update_many()
        .col_expr(
            dispatch_task::Column::Status,
            Expr::value(DispatchStatus::Interrupted.as_str()),
        )
        .filter(dispatch_task::Column::Status.is_in(unfinished))
        .exec(db)
        .await
        .map_err(|e| e.to_string())?;
    Ok(result.rows_affected)
}

// ─── Commands ──────────────────────────────────────────────────────

#[tauri::command]
pub async fn dispatch_list(
    db: tauri::State<'_, DatabaseConnection>,
) -> Result<Vec<DispatchTask>, String> {
    list_tasks(&db).await
}

#[tauri::command]
pub async fn dispatch_create(
    db: tauri::State<'_, DatabaseConnection>,
    goal: String,
    allowed_tools: Vec<String>,
    skills: Option<Vec<AttachedSkill>>,
    schedule_id: Option<String>,
    memory: Option<Vec<String>>,
    use_memory: Option<bool>,
) -> Result<DispatchTask, String> {
    let memory = TaskMemory {
        entries: memory.unwrap_or_default(),
        use_memory: use_memory.unwrap_or(true),
    };
    create_task(
        &db,
        &goal,
        allowed_tools,
        skills.unwrap_or_default(),
        schedule_id,
        memory,
    )
    .await
}

#[tauri::command]
pub async fn dispatch_update(
    db: tauri::State<'_, DatabaseConnection>,
    id: String,
    patch: DispatchPatch,
) -> Result<DispatchTask, String> {
    update_task(&db, &id, patch).await
}

#[tauri::command]
pub async fn dispatch_delete(
    db: tauri::State<'_, DatabaseConnection>,
    id: String,
) -> Result<(), String> {
    delete_task(&db, &id).await
}

// ─── Tests ─────────────────────────────────────────────────────────

#[cfg(test)]
mod tests {
    use super::*;
    use crate::commands::database::init_database;
    use crate::commands::database::test_support::TempDb;
    use crate::entities::message;

    const ALL_STATUSES: [DispatchStatus; 7] = [
        DispatchStatus::Queued,
        DispatchStatus::Running,
        DispatchStatus::NeedsYou,
        DispatchStatus::Done,
        DispatchStatus::Failed,
        DispatchStatus::Stopped,
        DispatchStatus::Interrupted,
    ];

    fn limits(max_steps: u32, max_minutes: u32) -> Limits {
        Limits {
            max_steps,
            max_minutes,
        }
    }

    fn sample_task() -> DispatchTask {
        DispatchTask {
            id: "t1".into(),
            session_id: "s1".into(),
            goal: "Read the notes".into(),
            status: DispatchStatus::Running,
            allowed_tools: vec!["read".into()],
            limits: limits(40, 60),
            skills: vec![],
            memory: vec![],
            use_memory: true,
            schedule_id: None,
            notes: String::new(),
            report: Some("old report".into()),
            error: Some("old error".into()),
            steps: 3,
            created_at: 1,
            started_at: Some(2),
            finished_at: None,
        }
    }

    #[test]
    fn statuses_round_trip_through_their_text_and_json() {
        for status in ALL_STATUSES {
            let text = status.as_str();
            assert_eq!(text.parse::<DispatchStatus>(), Ok(status));
            assert_eq!(
                serde_json::to_string(&status).expect("serialize"),
                format!("\"{text}\"")
            );
            let read: DispatchStatus =
                serde_json::from_str(&format!("\"{text}\"")).expect("deserialize");
            assert_eq!(read, status);
        }
        assert!("Needs You".parse::<DispatchStatus>().is_err());
    }

    #[test]
    fn goal_is_trimmed_and_an_empty_goal_is_refused() {
        assert_eq!(
            validate_goal("  Find the notes \n").as_deref(),
            Ok("Find the notes")
        );
        assert!(validate_goal("   ").is_err());
        assert!(validate_goal("").is_err());
    }

    #[test]
    fn tools_are_trimmed_deduplicated_and_empty_names_refused() {
        let kept = validate_tools(vec![" read ".into(), "read".into(), "web".into()]);
        assert_eq!(kept, Ok(vec!["read".to_owned(), "web".to_owned()]));
        assert!(validate_tools(vec!["read".into(), " ".into()]).is_err());
        assert_eq!(validate_tools(vec![]), Ok(vec![]));
    }

    #[test]
    fn title_is_the_goal_cut_to_sixty_characters() {
        let long = "a".repeat(70);
        assert_eq!(take_chars(&long, TITLE_CHARS), "a".repeat(60));
        // Multi-byte characters count as one each, so the cut never splits one.
        let accents = "é".repeat(70);
        assert_eq!(take_chars(&accents, TITLE_CHARS), "é".repeat(60));
        assert_eq!(take_chars("short", TITLE_CHARS), "short");
    }

    #[test]
    fn notes_are_cut_to_the_notes_length_on_a_character_boundary() {
        let mut task = sample_task();
        apply_patch(
            &mut task,
            DispatchPatch {
                notes: Some("ü".repeat(1600)),
                ..DispatchPatch::default()
            },
        );
        assert_eq!(task.notes.chars().count(), NOTES_CHARS);
        assert!(task.notes.chars().all(|c| c == 'ü'));
    }

    #[test]
    fn patch_leaves_missing_fields_and_clears_on_null() {
        let mut task = sample_task();
        let patch: DispatchPatch =
            serde_json::from_str(r#"{"status":"needs_you","report":null,"steps":5}"#)
                .expect("patch");
        apply_patch(&mut task, patch);
        assert_eq!(task.status, DispatchStatus::NeedsYou);
        assert_eq!(task.report, None);
        assert_eq!(task.error.as_deref(), Some("old error"));
        assert_eq!(task.steps, 5);
        assert_eq!(task.started_at, Some(2));
        assert_eq!(task.notes, "");
    }

    #[test]
    fn patch_json_tells_a_missing_null_and_a_value_apart() {
        let missing: DispatchPatch = serde_json::from_str("{}").expect("empty");
        assert_eq!(missing.report, None);
        assert_eq!(missing.error, None);

        let null: DispatchPatch =
            serde_json::from_str(r#"{"report":null,"error":null}"#).expect("nulls");
        assert_eq!(null.report, Some(None));
        assert_eq!(null.error, Some(None));

        let value: DispatchPatch = serde_json::from_str(r#"{"report":"done"}"#).expect("value");
        assert_eq!(value.report, Some(Some("done".to_owned())));
    }

    #[test]
    fn patch_sets_a_report_and_an_error() {
        let mut task = sample_task();
        task.report = None;
        task.error = None;
        apply_patch(
            &mut task,
            DispatchPatch {
                report: Some(Some("Found it".into())),
                error: Some(Some("timed out".into())),
                finished_at: Some(9),
                ..DispatchPatch::default()
            },
        );
        assert_eq!(task.report.as_deref(), Some("Found it"));
        assert_eq!(task.error.as_deref(), Some("timed out"));
        assert_eq!(task.finished_at, Some(9));
    }

    #[test]
    fn task_json_is_camel_case_and_sends_empty_fields_as_null() {
        let mut task = sample_task();
        task.report = None;
        task.started_at = None;
        let json = serde_json::to_value(&task).expect("serialize");
        assert_eq!(json["sessionId"], "s1");
        assert_eq!(json["allowedTools"], serde_json::json!(["read"]));
        assert_eq!(
            json["limits"],
            serde_json::json!({"maxSteps": 40, "maxMinutes": 60})
        );
        assert_eq!(json["status"], "running");
        assert_eq!(json["createdAt"], 1);
        assert!(json["report"].is_null());
        assert!(json["startedAt"].is_null());
        assert!(json.get("session_id").is_none());
    }

    #[test]
    fn stored_limits_json_matches_the_frontend_shape() {
        let text = serde_json::to_string(&limits(40, 60)).expect("serialize");
        assert_eq!(text, r#"{"maxSteps":40,"maxMinutes":60}"#);
    }

    #[test]
    fn task_session_overrides_turn_compaction_on_at_seventy() {
        let value: serde_json::Value = serde_json::from_str(TASK_SESSION_OVERRIDES).expect("json");
        assert_eq!(value["compaction"], true);
        assert_eq!(value["compactionThreshold"], 70);
        assert!(crate::model_settings::validate_chat_overrides(TASK_SESSION_OVERRIDES).is_ok());
    }

    async fn open(name: &str) -> (TempDb, DatabaseConnection) {
        let tmp = TempDb::new(name);
        let db = init_database(&tmp.url()).await.expect("migrations apply");
        (tmp, db)
    }

    #[tokio::test]
    async fn create_update_and_delete_round_trip() {
        let (_tmp, db) = open("dispatch-round-trip").await;

        let created = create_task(
            &db,
            "  Find the report and summarise it for the team meeting tomorrow morning  ",
            vec!["read".into(), "read".into()],
            vec![],
            None,
            TaskMemory { entries: vec![], use_memory: true },
        )
        .await
        .expect("create");
        assert_eq!(created.status, DispatchStatus::Queued);
        assert_eq!(created.allowed_tools, vec!["read".to_owned()]);
        assert_eq!(created.steps, 0);
        assert_eq!(created.notes, "");

        let session = chat_session::Entity::find_by_id(created.session_id.as_str())
            .one(&db)
            .await
            .expect("query")
            .expect("session row");
        assert_eq!(session.kind, chat_session::KIND_DISPATCH);
        assert_eq!(session.title.chars().count(), TITLE_CHARS);
        assert!(session.title.starts_with("Find the report"));
        assert_eq!(session.model_id, None);
        assert_eq!(session.context_chars, 0);
        assert_eq!(
            session.settings_overrides.as_deref(),
            Some(TASK_SESSION_OVERRIDES)
        );

        message::ActiveModel {
            id: Set("m1".into()),
            session_id: Set(created.session_id.clone()),
            role: Set("user".into()),
            content: Set("hello".into()),
            created_at: Set(1),
            kind: Set("text".into()),
            ..Default::default()
        }
        .insert(&db)
        .await
        .expect("insert message");

        let running = update_task(
            &db,
            &created.id,
            DispatchPatch {
                status: Some(DispatchStatus::Running),
                started_at: Some(5),
                steps: Some(2),
                notes: Some("1. open the folder".into()),
                ..DispatchPatch::default()
            },
        )
        .await
        .expect("update");
        assert_eq!(running.status, DispatchStatus::Running);
        assert_eq!(running.started_at, Some(5));
        assert_eq!(running.steps, 2);

        let listed = list_tasks(&db).await.expect("list");
        assert_eq!(listed, vec![running]);

        delete_task(&db, &created.id).await.expect("delete");
        assert!(list_tasks(&db).await.expect("list").is_empty());
        assert!(
            chat_session::Entity::find_by_id(created.session_id.as_str())
                .one(&db)
                .await
                .expect("query")
                .is_none()
        );
        assert!(message::Entity::find()
            .all(&db)
            .await
            .expect("query")
            .is_empty());
        delete_task(&db, &created.id)
            .await
            .expect("a missing task is a no-op");
    }

    #[tokio::test]
    async fn attached_skills_are_stored_as_a_snapshot_and_listed_back() {
        let (_tmp, db) = open("dispatch-skills-snapshot").await;
        let skills = vec![AttachedSkill {
            name: "Summarise".into(),
            body: "1. Read the file.\n2. Reply in three lines.".into(),
        }];
        let created = create_task(&db, "Summarise the file", vec![], skills.clone(), None, TaskMemory { entries: vec![], use_memory: true })
            .await
            .expect("create");
        assert_eq!(created.skills, skills);

        let row = dispatch_task::Entity::find_by_id(created.id.as_str())
            .one(&db)
            .await
            .expect("query")
            .expect("task row");
        assert_eq!(
            row.skills,
            r#"[{"name":"Summarise","body":"1. Read the file.\n2. Reply in three lines."}]"#
        );

        let listed = list_tasks(&db).await.expect("list");
        assert_eq!(listed[0].skills, skills);

        let patched = update_task(
            &db,
            &created.id,
            DispatchPatch {
                status: Some(DispatchStatus::Running),
                ..DispatchPatch::default()
            },
        )
        .await
        .expect("update");
        assert_eq!(patched.skills, skills, "an update keeps the snapshot");
    }

    #[tokio::test]
    async fn a_task_refuses_bad_skills_and_stores_nothing() {
        let (_tmp, db) = open("dispatch-skills-refuse").await;
        let too_many: Vec<AttachedSkill> = (0..9)
            .map(|i| AttachedSkill {
                name: format!("skill {i}"),
                body: "step".into(),
            })
            .collect();
        assert!(create_task(&db, "goal", vec![], too_many, None, TaskMemory { entries: vec![], use_memory: true })
            .await
            .is_err());
        let blank_body = vec![AttachedSkill {
            name: "Empty".into(),
            body: " ".into(),
        }];
        assert!(create_task(&db, "goal", vec![], blank_body, None, TaskMemory { entries: vec![], use_memory: true })
            .await
            .is_err());
        assert!(list_tasks(&db).await.expect("list").is_empty());
    }

    #[test]
    fn patch_reads_tools_and_skills_and_a_missing_key_is_none() {
        let patch: DispatchPatch = serde_json::from_str(
            r#"{"allowedTools":["read"],"skills":[{"name":"Summarise","body":"Read it."}]}"#,
        )
        .expect("patch");
        assert_eq!(patch.allowed_tools, Some(vec!["read".to_owned()]));
        assert_eq!(patch.skills.map(|skills| skills.len()), Some(1));
        let empty: DispatchPatch = serde_json::from_str("{}").expect("empty");
        assert_eq!(empty, DispatchPatch::default());
    }

    #[tokio::test]
    async fn patch_replaces_skills_and_tools_and_keeps_them_when_absent() {
        let (_tmp, db) = open("dispatch-patch-replace").await;
        let first = vec![AttachedSkill {
            name: "Summarise".into(),
            body: "Read it.".into(),
        }];
        let created = create_task(&db, "goal", vec!["read".into()], first, None, TaskMemory { entries: vec![], use_memory: true })
            .await
            .expect("create");

        let replacement = vec![AttachedSkill {
            name: "Reply".into(),
            body: "Reply briefly.".into(),
        }];
        let replaced = update_task(
            &db,
            &created.id,
            DispatchPatch {
                skills: Some(replacement.clone()),
                // Tools go through the create rules: trimmed and without repeats.
                allowed_tools: Some(vec![" web ".into(), "web".into()]),
                ..DispatchPatch::default()
            },
        )
        .await
        .expect("replace");
        assert_eq!(replaced.skills, replacement);
        assert_eq!(replaced.allowed_tools, vec!["web".to_owned()]);

        let row = dispatch_task::Entity::find_by_id(created.id.as_str())
            .one(&db)
            .await
            .expect("query")
            .expect("task row");
        assert_eq!(row.allowed_tools, r#"["web"]"#);
        assert_eq!(snapshot_from_json(&row.skills), replacement);

        let status_only = update_task(
            &db,
            &created.id,
            DispatchPatch {
                status: Some(DispatchStatus::Running),
                ..DispatchPatch::default()
            },
        )
        .await
        .expect("status only");
        assert_eq!(status_only.skills, replacement, "absent skills are kept");
        assert_eq!(status_only.allowed_tools, vec!["web".to_owned()]);

        let cleared = update_task(
            &db,
            &created.id,
            DispatchPatch {
                skills: Some(vec![]),
                ..DispatchPatch::default()
            },
        )
        .await
        .expect("clear skills");
        assert!(
            cleared.skills.is_empty(),
            "an empty list replaces the skills"
        );
        assert_eq!(cleared.allowed_tools, vec!["web".to_owned()]);
    }

    #[tokio::test]
    async fn patch_with_bad_skills_or_tools_is_refused_and_stores_nothing() {
        let (_tmp, db) = open("dispatch-patch-refuse").await;
        let skills = vec![AttachedSkill {
            name: "Summarise".into(),
            body: "Read it.".into(),
        }];
        let created = create_task(&db, "goal", vec!["read".into()], skills, None, TaskMemory { entries: vec![], use_memory: true })
            .await
            .expect("create");
        let before = list_tasks(&db).await.expect("list");

        let blank_body = DispatchPatch {
            status: Some(DispatchStatus::Running),
            skills: Some(vec![AttachedSkill {
                name: "Empty".into(),
                body: " ".into(),
            }]),
            ..DispatchPatch::default()
        };
        assert!(update_task(&db, &created.id, blank_body).await.is_err());

        let too_many = DispatchPatch {
            skills: Some(
                (0..9)
                    .map(|i| AttachedSkill {
                        name: format!("skill {i}"),
                        body: "step".into(),
                    })
                    .collect(),
            ),
            ..DispatchPatch::default()
        };
        assert!(update_task(&db, &created.id, too_many).await.is_err());

        let repeated_name = DispatchPatch {
            skills: Some(vec![
                AttachedSkill {
                    name: "Same".into(),
                    body: "one".into(),
                },
                AttachedSkill {
                    name: "Same".into(),
                    body: "two".into(),
                },
            ]),
            ..DispatchPatch::default()
        };
        assert!(update_task(&db, &created.id, repeated_name).await.is_err());

        let blank_tool = DispatchPatch {
            allowed_tools: Some(vec!["read".into(), " ".into()]),
            ..DispatchPatch::default()
        };
        assert!(update_task(&db, &created.id, blank_tool).await.is_err());

        assert_eq!(list_tasks(&db).await.expect("list"), before);
    }

    #[test]
    fn a_bad_stored_snapshot_loads_as_no_skills() {
        let mut row = row_from_task(&sample_task()).expect("row");
        row.skills = "{not a list".into();
        let task = task_from_row(row).expect("a bad snapshot is not an error");
        assert!(task.skills.is_empty());
    }

    #[tokio::test]
    async fn create_needs_no_limits_and_stores_zeros() {
        let (_tmp, db) = open("dispatch-no-limits").await;
        let created = create_task(&db, "Tidy the notes folder", vec![], vec![], None, TaskMemory { entries: vec![], use_memory: true })
            .await
            .expect("create");
        assert_eq!(created.limits, limits(0, 0));

        let row = dispatch_task::Entity::find_by_id(created.id.as_str())
            .one(&db)
            .await
            .expect("query")
            .expect("task row");
        assert_eq!(row.limits, r#"{"maxSteps":0,"maxMinutes":0}"#);
    }

    #[tokio::test]
    async fn create_refuses_an_empty_goal_and_stores_nothing() {
        let (_tmp, db) = open("dispatch-refuse").await;
        assert!(create_task(&db, " ", vec![], vec![], None, TaskMemory { entries: vec![], use_memory: true }).await.is_err());
        assert!(create_task(&db, "", vec![], vec![], None, TaskMemory { entries: vec![], use_memory: true }).await.is_err());
        assert!(list_tasks(&db).await.expect("list").is_empty());
        assert!(chat_session::Entity::find()
            .all(&db)
            .await
            .expect("query")
            .is_empty());
    }

    #[tokio::test]
    async fn update_of_a_missing_task_is_an_error() {
        let (_tmp, db) = open("dispatch-missing").await;
        let result = update_task(&db, "nope", DispatchPatch::default()).await;
        assert_eq!(result, Err("Dispatch task not found.".to_owned()));
    }

    #[tokio::test]
    async fn list_puts_the_newest_task_first() {
        let (_tmp, db) = open("dispatch-order").await;
        let first = create_task(&db, "first", vec![], vec![], None, TaskMemory { entries: vec![], use_memory: true })
            .await
            .expect("first");
        tokio::time::sleep(std::time::Duration::from_millis(3)).await;
        let second = create_task(&db, "second", vec![], vec![], None, TaskMemory { entries: vec![], use_memory: true })
            .await
            .expect("second");
        let ids: Vec<String> = list_tasks(&db)
            .await
            .expect("list")
            .into_iter()
            .map(|t| t.id)
            .collect();
        assert_eq!(ids, vec![second.id, first.id]);
    }

    #[tokio::test]
    async fn interrupt_moves_queued_running_and_waiting_and_keeps_the_rest() {
        let (_tmp, db) = open("dispatch-interrupt").await;
        let mut ids = Vec::new();
        for goal in ["queued", "running", "needs you", "done"] {
            let task = create_task(&db, goal, vec![], vec![], None, TaskMemory { entries: vec![], use_memory: true })
                .await
                .expect("create");
            ids.push(task.id);
        }
        let statuses = [
            None,
            Some(DispatchStatus::Running),
            Some(DispatchStatus::NeedsYou),
            Some(DispatchStatus::Done),
        ];
        for (id, status) in ids.iter().zip(statuses) {
            if let Some(status) = status {
                update_task(
                    &db,
                    id,
                    DispatchPatch {
                        status: Some(status),
                        ..DispatchPatch::default()
                    },
                )
                .await
                .expect("set status");
            }
        }

        assert_eq!(interrupt_unfinished(&db).await, Ok(3));
        let by_goal: Vec<(String, DispatchStatus)> = list_tasks(&db)
            .await
            .expect("list")
            .into_iter()
            .map(|t| (t.goal, t.status))
            .collect();
        let status_of = |goal: &str| {
            by_goal
                .iter()
                .find(|(g, _)| g == goal)
                .map(|(_, s)| *s)
                .expect("task")
        };
        assert_eq!(status_of("queued"), DispatchStatus::Interrupted);
        assert_eq!(status_of("running"), DispatchStatus::Interrupted);
        assert_eq!(status_of("needs you"), DispatchStatus::Interrupted);
        assert_eq!(status_of("done"), DispatchStatus::Done);
        assert_eq!(interrupt_unfinished(&db).await, Ok(0));
    }

    #[tokio::test]
    async fn create_stores_the_schedule_that_started_the_task() {
        let (_tmp, db) = open("dispatch-schedule-create").await;
        let created = create_task(
            &db,
            "Check the inbox",
            vec![],
            vec![],
            Some("sched-1".into()),
            TaskMemory { entries: vec![], use_memory: true },
        )
        .await
        .expect("create");
        assert_eq!(created.schedule_id.as_deref(), Some("sched-1"));

        let row = dispatch_task::Entity::find_by_id(created.id.as_str())
            .one(&db)
            .await
            .expect("query")
            .expect("task row");
        assert_eq!(row.schedule_id.as_deref(), Some("sched-1"));

        let listed = list_tasks(&db).await.expect("list");
        assert_eq!(listed[0].schedule_id.as_deref(), Some("sched-1"));
        let json = serde_json::to_value(&created).expect("json");
        assert_eq!(json["scheduleId"], "sched-1");
    }

    #[tokio::test]
    async fn create_without_a_schedule_stores_none_and_a_blank_id_reads_as_none() {
        let (_tmp, db) = open("dispatch-schedule-none").await;
        let created = create_task(&db, "Tidy the inbox", vec![], vec![], None, TaskMemory { entries: vec![], use_memory: true })
            .await
            .expect("create");
        assert_eq!(created.schedule_id, None);
        let json = serde_json::to_value(&created).expect("json");
        assert!(json["scheduleId"].is_null());

        let blank = create_task(&db, "Tidy again", vec![], vec![], Some("  ".into()), TaskMemory { entries: vec![], use_memory: true })
            .await
            .expect("create");
        assert_eq!(blank.schedule_id, None);
        let row = dispatch_task::Entity::find_by_id(blank.id.as_str())
            .one(&db)
            .await
            .expect("query")
            .expect("task row");
        assert_eq!(row.schedule_id, None);
    }

    #[tokio::test]
    async fn update_keeps_the_schedule_id() {
        let (_tmp, db) = open("dispatch-schedule-update").await;
        let created = create_task(
            &db,
            "Check the inbox",
            vec![],
            vec![],
            Some("sched-1".into()),
            TaskMemory { entries: vec![], use_memory: true },
        )
        .await
        .expect("create");

        let patched = update_task(
            &db,
            &created.id,
            DispatchPatch {
                status: Some(DispatchStatus::Running),
                ..DispatchPatch::default()
            },
        )
        .await
        .expect("update");
        assert_eq!(patched.schedule_id.as_deref(), Some("sched-1"));

        let row = dispatch_task::Entity::find_by_id(created.id.as_str())
            .one(&db)
            .await
            .expect("query")
            .expect("task row");
        assert_eq!(row.schedule_id.as_deref(), Some("sched-1"));
    }

    #[test]
    fn a_schedule_id_is_kept_as_given_up_to_the_character_limit() {
        assert_eq!(validate_schedule_id(None), Ok(None));
        assert_eq!(validate_schedule_id(Some(String::new())), Ok(None));
        assert_eq!(validate_schedule_id(Some(" \t".into())), Ok(None));
        assert_eq!(
            validate_schedule_id(Some(" sched ".into())),
            Ok(Some(" sched ".to_owned()))
        );

        let longest = "é".repeat(SCHEDULE_ID_CHARS);
        assert_eq!(
            validate_schedule_id(Some(longest.clone())),
            Ok(Some(longest))
        );
        let too_long = "s".repeat(SCHEDULE_ID_CHARS + 1);
        assert!(validate_schedule_id(Some(too_long)).is_err());
    }

    #[tokio::test]
    async fn create_refuses_a_schedule_id_over_the_limit_and_stores_nothing() {
        let (_tmp, db) = open("dispatch-schedule-refuse").await;
        let too_long = "s".repeat(SCHEDULE_ID_CHARS + 1);
        assert!(create_task(&db, "goal", vec![], vec![], Some(too_long), TaskMemory { entries: vec![], use_memory: true })
            .await
            .is_err());
        assert!(list_tasks(&db).await.expect("list").is_empty());
    }

    fn memory_entries(count: usize) -> Vec<String> {
        (0..count).map(|i| format!("fact {i}")).collect()
    }

    #[test]
    fn task_memory_is_normalized_and_limited_to_fifty_entries_of_200_characters() {
        assert_eq!(
            validate_task_memory(vec!["  Likes\n tea  ".into(), "Owns a dog.".into()]),
            Ok(vec!["Likes tea".to_owned(), "Owns a dog.".to_owned()])
        );
        assert_eq!(validate_task_memory(vec![]), Ok(vec![]));
        assert!(validate_task_memory(vec!["  ".into()]).is_err());
        assert!(validate_task_memory(vec!["a".repeat(201)]).is_err());
        assert_eq!(
            validate_task_memory(vec!["é".repeat(200)]),
            Ok(vec!["é".repeat(200)])
        );
        assert_eq!(validate_task_memory(memory_entries(50)).map(|m| m.len()), Ok(50));
        assert_eq!(
            validate_task_memory(memory_entries(51)),
            Err("A Dispatch task can keep at most 50 memory entries.".to_owned())
        );
    }

    #[test]
    fn a_bad_stored_memory_reads_as_no_memory() {
        assert_eq!(memory_from_json("not json"), Vec::<String>::new());
        assert_eq!(memory_from_json(r#"{"a":1}"#), Vec::<String>::new());
        assert_eq!(memory_from_json(r#"["a","b"]"#), vec!["a", "b"]);

        let mut row = row_from_task(&sample_task()).expect("row");
        row.memory = "{not a list".into();
        let task = task_from_row(row).expect("a bad memory is not an error");
        assert!(task.memory.is_empty());
    }

    #[test]
    fn task_json_has_memory_fields_in_camel_case() {
        let mut task = sample_task();
        task.memory = vec!["Likes tea.".into()];
        let json = serde_json::to_value(&task).expect("serialize");
        assert_eq!(json["memory"], serde_json::json!(["Likes tea."]));
        assert_eq!(json["useMemory"], true);
        assert!(json.get("use_memory").is_none());
    }

    #[tokio::test]
    async fn create_stores_memory_when_on_and_nothing_when_off() {
        let (_tmp, db) = open("dispatch-memory-create").await;
        let on = create_task(
            &db,
            "Plan the trip",
            vec![],
            vec![],
            None,
            TaskMemory { entries: vec!["  Lives in Leeds. ".into()], use_memory: true },
        )
        .await
        .expect("create with memory");
        assert_eq!(on.memory, vec!["Lives in Leeds.".to_owned()]);
        assert!(on.use_memory);

        let row = dispatch_task::Entity::find_by_id(on.id.as_str())
            .one(&db)
            .await
            .expect("query")
            .expect("task row");
        assert_eq!(row.memory, r#"["Lives in Leeds."]"#);
        assert!(row.use_memory);

        let off = create_task(
            &db,
            "Plan the trip again",
            vec![],
            vec![],
            None,
            TaskMemory { entries: vec!["Lives in Leeds.".into()], use_memory: false },
        )
        .await
        .expect("create without memory");
        assert!(off.memory.is_empty(), "a task with memory off stores none");
        assert!(!off.use_memory);
        let listed = list_tasks(&db).await.expect("list");
        assert_eq!(listed.iter().filter(|t| !t.use_memory).count(), 1);
    }

    #[tokio::test]
    async fn create_refuses_bad_memory_and_stores_nothing() {
        let (_tmp, db) = open("dispatch-memory-refuse").await;
        assert!(create_task(&db, "goal", vec![], vec![], None, TaskMemory { entries: memory_entries(51), use_memory: true })
            .await
            .is_err());
        assert!(create_task(&db, "goal", vec![], vec![], None, TaskMemory { entries: vec![" ".into()], use_memory: true })
            .await
            .is_err());
        assert!(
            create_task(&db, "goal", vec![], vec![], None, TaskMemory { entries: vec!["a".repeat(201)], use_memory: true })
                .await
                .is_err()
        );
        assert!(list_tasks(&db).await.expect("list").is_empty());
    }

    #[tokio::test]
    async fn patch_replaces_memory_and_keeps_it_when_absent() {
        let (_tmp, db) = open("dispatch-memory-patch").await;
        let created = create_task(&db, "goal", vec![], vec![], None, TaskMemory { entries: memory_entries(2), use_memory: true })
            .await
            .expect("create");

        let replaced = update_task(
            &db,
            &created.id,
            DispatchPatch {
                memory: Some(vec!["Owns a dog.".into()]),
                ..DispatchPatch::default()
            },
        )
        .await
        .expect("replace memory");
        assert_eq!(replaced.memory, vec!["Owns a dog.".to_owned()]);

        let status_only = update_task(
            &db,
            &created.id,
            DispatchPatch {
                status: Some(DispatchStatus::Running),
                ..DispatchPatch::default()
            },
        )
        .await
        .expect("status only");
        assert_eq!(status_only.memory, vec!["Owns a dog.".to_owned()]);

        let cleared = update_task(
            &db,
            &created.id,
            DispatchPatch {
                memory: Some(vec![]),
                ..DispatchPatch::default()
            },
        )
        .await
        .expect("clear memory");
        assert!(cleared.memory.is_empty());
    }

    #[tokio::test]
    async fn patch_memory_on_a_task_with_memory_off_stores_nothing() {
        let (_tmp, db) = open("dispatch-memory-patch-off").await;
        let created = create_task(&db, "goal", vec![], vec![], None, TaskMemory { entries: vec![], use_memory: false })
            .await
            .expect("create");
        let patched = update_task(
            &db,
            &created.id,
            DispatchPatch {
                memory: Some(memory_entries(3)),
                ..DispatchPatch::default()
            },
        )
        .await
        .expect("patch");
        assert!(patched.memory.is_empty());
        let row = dispatch_task::Entity::find_by_id(created.id.as_str())
            .one(&db)
            .await
            .expect("query")
            .expect("task row");
        assert_eq!(row.memory, "[]");
    }

    #[tokio::test]
    async fn patch_with_bad_memory_is_refused_and_stores_nothing() {
        let (_tmp, db) = open("dispatch-memory-patch-refuse").await;
        let created = create_task(&db, "goal", vec![], vec![], None, TaskMemory { entries: memory_entries(1), use_memory: true })
            .await
            .expect("create");
        let before = list_tasks(&db).await.expect("list");

        let too_many = DispatchPatch {
            status: Some(DispatchStatus::Running),
            memory: Some(memory_entries(51)),
            ..DispatchPatch::default()
        };
        assert!(update_task(&db, &created.id, too_many).await.is_err());
        let blank = DispatchPatch {
            memory: Some(vec!["  ".into()]),
            ..DispatchPatch::default()
        };
        assert!(update_task(&db, &created.id, blank).await.is_err());

        assert_eq!(list_tasks(&db).await.expect("list"), before);
    }

    #[tokio::test]
    async fn patch_switches_memory_off_and_on_and_keeps_it_when_absent() {
        let (_tmp, db) = open("dispatch-memory-switch").await;
        let created = create_task(
            &db,
            "goal",
            vec![],
            vec![],
            None,
            TaskMemory {
                entries: memory_entries(2),
                use_memory: true,
            },
        )
        .await
        .expect("create");

        // Switching off clears the stored entries, even with no memory list in the patch.
        let off = update_task(
            &db,
            &created.id,
            DispatchPatch {
                use_memory: Some(false),
                ..DispatchPatch::default()
            },
        )
        .await
        .expect("switch off");
        assert!(!off.use_memory);
        assert!(off.memory.is_empty());

        // While off, a memory list in the patch is stored as nothing.
        let off_with_list = update_task(
            &db,
            &created.id,
            DispatchPatch {
                memory: Some(memory_entries(3)),
                ..DispatchPatch::default()
            },
        )
        .await
        .expect("memory while off");
        assert!(!off_with_list.use_memory);
        assert!(off_with_list.memory.is_empty());

        // A missing useMemory keeps the switch off.
        let still_off = update_task(
            &db,
            &created.id,
            DispatchPatch {
                status: Some(DispatchStatus::Running),
                ..DispatchPatch::default()
            },
        )
        .await
        .expect("status only");
        assert!(!still_off.use_memory);

        // Switching on takes the list sent in the same patch.
        let on = update_task(
            &db,
            &created.id,
            DispatchPatch {
                use_memory: Some(true),
                memory: Some(vec!["Owns a dog.".into()]),
                ..DispatchPatch::default()
            },
        )
        .await
        .expect("switch on");
        assert!(on.use_memory);
        assert_eq!(on.memory, vec!["Owns a dog.".to_owned()]);

        let row = dispatch_task::Entity::find_by_id(created.id.as_str())
            .one(&db)
            .await
            .expect("query")
            .expect("task row");
        assert!(row.use_memory);
        assert_eq!(row.memory, r#"["Owns a dog."]"#);
    }
}
