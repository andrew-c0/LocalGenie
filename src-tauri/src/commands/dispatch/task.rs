//! A task as data: its status, its fields, the rules that check a goal, tools, schedule id, memory and a
//! patch, and the mapping between a task and its row.

use crate::commands::dispatch_memories::normalize_content;
use crate::commands::dispatch_skills::{
    snapshot_from_json, snapshot_to_json, validate_attached, AttachedSkill,
};
use crate::entities::dispatch_task;
use sea_orm::Set;
use serde::{Deserialize, Deserializer, Serialize};
use std::str::FromStr;

/// The notes a task keeps, in characters. A longer text is cut.
pub(super) const NOTES_CHARS: usize = 1500;
/// The longest schedule id a task may store, in characters.
pub(super) const SCHEDULE_ID_CHARS: usize = 100;
/// The most memory entries one task keeps. The entries are a snapshot of the active Dispatch memory.
pub const MAX_TASK_MEMORY: usize = 50;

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
pub(super) fn memory_from_json(text: &str) -> Vec<String> {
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

pub(super) fn task_from_row(row: dispatch_task::Model) -> Result<DispatchTask, String> {
    Ok(DispatchTask {
        status: row.status.parse()?,
        allowed_tools: serde_json::from_str(&row.allowed_tools)
            .map_err(|e| format!("stored allowed tools are unreadable: {e}"))?,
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

pub(super) fn row_from_task(task: &DispatchTask) -> Result<dispatch_task::Model, String> {
    Ok(dispatch_task::Model {
        id: task.id.clone(),
        session_id: task.session_id.clone(),
        goal: task.goal.clone(),
        status: task.status.as_str().to_owned(),
        allowed_tools: serde_json::to_string(&task.allowed_tools).map_err(|e| e.to_string())?,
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
pub(super) fn active_row(row: dispatch_task::Model) -> dispatch_task::ActiveModel {
    dispatch_task::ActiveModel {
        id: Set(row.id),
        session_id: Set(row.session_id),
        goal: Set(row.goal),
        status: Set(row.status),
        allowed_tools: Set(row.allowed_tools),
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
