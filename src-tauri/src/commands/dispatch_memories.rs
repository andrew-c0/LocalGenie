//! Dispatch memory. A memory is a short note about the user that Dispatch keeps and sends with each task
//! that uses memory. The user adds and edits memories. Dispatch can suggest one; the user accepts it by
//! saving it (which makes it active) or rejects it by deleting it. A task keeps a snapshot of the active
//! memory it was created or patched with (`dispatch_tasks.memory`, see `commands/dispatch`), so later
//! edits here do not change a running conversation.

use std::str::FromStr;

use sea_orm::{
    ActiveModelTrait, DatabaseConnection, EntityTrait, QueryOrder, Set, TransactionTrait,
};
use serde::{Deserialize, Serialize};

use super::database::now_millis;
use crate::entities::dispatch_memory;

/// Longest memory, in characters, after its whitespace is collapsed.
pub const MAX_MEMORY_CHARS: usize = 200;
/// Most active memories the user can keep.
pub const MAX_ACTIVE_MEMORIES: usize = 50;
/// Most characters the active memories can hold in total.
pub const MAX_ACTIVE_MEMORY_CHARS: usize = 2000;
/// Most suggestions that can wait for review at once.
pub const MAX_SUGGESTIONS: usize = 30;

const MEMORY_FULL: &str = "Memory is full. Delete or shorten an entry first.";
const SUGGESTIONS_FULL: &str = "Too many suggestions are waiting. Review them first.";
const DUPLICATE: &str = "That is already in memory.";
const NOT_FOUND: &str = "Dispatch memory not found.";

// ─── Types ─────────────────────────────────────────────────────────

/// Whether a memory is in use or waiting for the user to review. Stored and sent as its lowercase name.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum MemoryStatus {
    Active,
    Suggested,
}

impl MemoryStatus {
    pub fn as_str(self) -> &'static str {
        match self {
            Self::Active => "active",
            Self::Suggested => "suggested",
        }
    }
}

impl FromStr for MemoryStatus {
    type Err = String;

    fn from_str(text: &str) -> Result<Self, Self::Err> {
        match text {
            "active" => Ok(Self::Active),
            "suggested" => Ok(Self::Suggested),
            other => Err(format!("unknown Dispatch memory status: {other}")),
        }
    }
}

/// A memory as the frontend sees it.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DispatchMemory {
    pub id: String,
    pub content: String,
    pub status: MemoryStatus,
    /// The task that suggested the memory, or none for one the user wrote.
    pub source_task_id: Option<String>,
    pub created_at: i64,
    pub updated_at: i64,
}

/// The fields the user sends to add or edit a memory. No `id` adds one; an `id` of a suggestion accepts it.
#[derive(Debug, Clone, PartialEq, Eq, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DispatchMemoryInput {
    pub id: Option<String>,
    pub content: String,
}

// ─── Pure rules ────────────────────────────────────────────────────

/// Newlines and runs of whitespace become one space, and the ends are trimmed.
fn collapse_whitespace(text: &str) -> String {
    text.split_whitespace().collect::<Vec<_>>().join(" ")
}

/// The text as stored: collapsed by `collapse_whitespace`. It is 1 to `MAX_MEMORY_CHARS` characters.
pub fn normalize_content(text: &str) -> Result<String, String> {
    let content = collapse_whitespace(text);
    if content.is_empty() {
        return Err("A memory needs some text.".to_owned());
    }
    if content.chars().count() > MAX_MEMORY_CHARS {
        return Err(format!(
            "A memory can be at most {MAX_MEMORY_CHARS} characters."
        ));
    }
    Ok(content)
}

/// The form two memories are compared in: collapsed and lower case, so case and spacing do not matter.
fn dedupe_key(content: &str) -> String {
    collapse_whitespace(content).to_lowercase()
}

fn is_status(row: &dispatch_memory::Model, status: MemoryStatus) -> bool {
    row.status == status.as_str()
}

fn find_row<'a>(
    existing: &'a [dispatch_memory::Model],
    id: &str,
) -> Result<&'a dispatch_memory::Model, String> {
    existing
        .iter()
        .find(|row| row.id == id)
        .ok_or_else(|| NOT_FOUND.to_owned())
}

/// Refuses `content` when another active memory has the same text. `others` are the active memories
/// except the one being saved.
fn ensure_not_duplicate(others: &[&dispatch_memory::Model], content: &str) -> Result<(), String> {
    let key = dedupe_key(content);
    if others.iter().any(|row| dedupe_key(&row.content) == key) {
        return Err(DUPLICATE.to_owned());
    }
    Ok(())
}

/// Refuses `content` when the active memories would pass the count or the total character limit. `others`
/// are the active memories except the one being saved, so an edit is counted once.
fn ensure_within_limits(others: &[&dispatch_memory::Model], content: &str) -> Result<(), String> {
    let used: usize = others.iter().map(|row| row.content.chars().count()).sum();
    let total = used + content.chars().count();
    if others.len() >= MAX_ACTIVE_MEMORIES || total > MAX_ACTIVE_MEMORY_CHARS {
        return Err(MEMORY_FULL.to_owned());
    }
    Ok(())
}

/// The trimmed source task id. A blank id reads as none.
fn source_or_none(source_task_id: Option<String>) -> Option<String> {
    source_task_id
        .map(|id| id.trim().to_owned())
        .filter(|id| !id.is_empty())
}

// ─── Rows ──────────────────────────────────────────────────────────

fn memory_from_row(row: dispatch_memory::Model) -> Result<DispatchMemory, String> {
    Ok(DispatchMemory {
        status: row.status.parse()?,
        id: row.id,
        content: row.content,
        source_task_id: row.source_task_id,
        created_at: row.created_at,
        updated_at: row.updated_at,
    })
}

/// Every column set, so an insert or update writes the whole row.
fn active_row(row: dispatch_memory::Model) -> dispatch_memory::ActiveModel {
    dispatch_memory::ActiveModel {
        id: Set(row.id),
        content: Set(row.content),
        status: Set(row.status),
        source_task_id: Set(row.source_task_id),
        created_at: Set(row.created_at),
        updated_at: Set(row.updated_at),
    }
}

// ─── Database ──────────────────────────────────────────────────────

/// Every memory, oldest first. Suggestions are included; the frontend tells them apart by `status`.
pub async fn list_memories(db: &DatabaseConnection) -> Result<Vec<DispatchMemory>, String> {
    dispatch_memory::Entity::find()
        .order_by_asc(dispatch_memory::Column::CreatedAt)
        .order_by_asc(dispatch_memory::Column::Id)
        .all(db)
        .await
        .map_err(|e| e.to_string())?
        .into_iter()
        .map(memory_from_row)
        .collect()
}

/// The write a save makes: a new row, or the replacement of an existing one.
enum MemoryWrite {
    Insert(dispatch_memory::Model),
    Update(dispatch_memory::Model),
}

/// Checks a save against the stored memories and returns the row to write. It does no database work, so
/// the rules stand apart from the writes. `new_id` is used only when the input has no id. Saving always
/// makes the memory active, which is how a suggestion is accepted. The stored source and creation time are
/// kept for an existing memory.
fn plan_save(
    existing: &[dispatch_memory::Model],
    input: DispatchMemoryInput,
    new_id: String,
    now: i64,
) -> Result<MemoryWrite, String> {
    let content = normalize_content(&input.content)?;
    let (id, created_at, source_task_id, is_new) = match input.id {
        None => (new_id, now, None, true),
        Some(id) => {
            let stored = find_row(existing, &id)?;
            (id, stored.created_at, stored.source_task_id.clone(), false)
        }
    };
    let others: Vec<&dispatch_memory::Model> = existing
        .iter()
        .filter(|row| row.id != id && is_status(row, MemoryStatus::Active))
        .collect();
    ensure_not_duplicate(&others, &content)?;
    ensure_within_limits(&others, &content)?;
    let row = dispatch_memory::Model {
        id,
        content,
        status: MemoryStatus::Active.as_str().to_owned(),
        source_task_id,
        created_at,
        updated_at: now,
    };
    Ok(if is_new {
        MemoryWrite::Insert(row)
    } else {
        MemoryWrite::Update(row)
    })
}

/// What a suggestion does: return a memory that already has the same text, or insert a new suggestion.
enum SuggestPlan {
    Existing(dispatch_memory::Model),
    Insert(dispatch_memory::Model),
}

/// Plans a suggestion. A memory that already exists as active or suggested, with the same text, is
/// returned and nothing is inserted. Otherwise a new suggestion is added, unless `MAX_SUGGESTIONS` are
/// already waiting.
fn plan_suggest(
    existing: &[dispatch_memory::Model],
    content: &str,
    source_task_id: Option<String>,
    new_id: String,
    now: i64,
) -> Result<SuggestPlan, String> {
    let content = normalize_content(content)?;
    let key = dedupe_key(&content);
    if let Some(same) = existing.iter().find(|row| dedupe_key(&row.content) == key) {
        return Ok(SuggestPlan::Existing(same.clone()));
    }
    let waiting = existing
        .iter()
        .filter(|row| is_status(row, MemoryStatus::Suggested))
        .count();
    if waiting >= MAX_SUGGESTIONS {
        return Err(SUGGESTIONS_FULL.to_owned());
    }
    Ok(SuggestPlan::Insert(dispatch_memory::Model {
        id: new_id,
        content,
        status: MemoryStatus::Suggested.as_str().to_owned(),
        source_task_id: source_or_none(source_task_id),
        created_at: now,
        updated_at: now,
    }))
}

async fn load_all<C: sea_orm::ConnectionTrait>(
    db: &C,
) -> Result<Vec<dispatch_memory::Model>, String> {
    dispatch_memory::Entity::find()
        .all(db)
        .await
        .map_err(|e| e.to_string())
}

/// Adds a memory, edits one, or accepts a suggestion, as `plan_save` decides. The checks and the write run
/// in one transaction, so two saves cannot both pass a limit.
pub async fn save_memory(
    db: &DatabaseConnection,
    input: DispatchMemoryInput,
) -> Result<DispatchMemory, String> {
    let txn = db.begin().await.map_err(|e| e.to_string())?;
    let existing = load_all(&txn).await?;
    let write = plan_save(
        &existing,
        input,
        uuid::Uuid::new_v4().to_string(),
        now_millis(),
    )?;
    let row = match write {
        MemoryWrite::Insert(row) => active_row(row).insert(&txn).await,
        MemoryWrite::Update(row) => active_row(row).update(&txn).await,
    }
    .map_err(|e| e.to_string())?;
    txn.commit().await.map_err(|e| e.to_string())?;
    memory_from_row(row)
}

/// Records a suggestion from a task, or returns the memory that already has the same text. The check and
/// the insert run in one transaction.
pub async fn suggest_memory(
    db: &DatabaseConnection,
    content: &str,
    source_task_id: Option<String>,
) -> Result<DispatchMemory, String> {
    let txn = db.begin().await.map_err(|e| e.to_string())?;
    let existing = load_all(&txn).await?;
    let row = match plan_suggest(
        &existing,
        content,
        source_task_id,
        uuid::Uuid::new_v4().to_string(),
        now_millis(),
    )? {
        SuggestPlan::Existing(row) => row,
        SuggestPlan::Insert(row) => active_row(row)
            .insert(&txn)
            .await
            .map_err(|e| e.to_string())?,
    };
    txn.commit().await.map_err(|e| e.to_string())?;
    memory_from_row(row)
}

/// Deletes a memory or rejects a suggestion. A missing memory is a no-op.
pub async fn delete_memory(db: &DatabaseConnection, id: &str) -> Result<(), String> {
    dispatch_memory::Entity::delete_by_id(id)
        .exec(db)
        .await
        .map(|_| ())
        .map_err(|e| e.to_string())
}

// ─── Commands ──────────────────────────────────────────────────────

#[tauri::command]
pub async fn dispatch_memory_list(
    db: tauri::State<'_, DatabaseConnection>,
) -> Result<Vec<DispatchMemory>, String> {
    list_memories(&db).await
}

#[tauri::command]
pub async fn dispatch_memory_save(
    db: tauri::State<'_, DatabaseConnection>,
    memory: DispatchMemoryInput,
) -> Result<DispatchMemory, String> {
    save_memory(&db, memory).await
}

#[tauri::command]
pub async fn dispatch_memory_suggest(
    db: tauri::State<'_, DatabaseConnection>,
    content: String,
    source_task_id: Option<String>,
) -> Result<DispatchMemory, String> {
    suggest_memory(&db, &content, source_task_id).await
}

#[tauri::command]
pub async fn dispatch_memory_delete(
    db: tauri::State<'_, DatabaseConnection>,
    id: String,
) -> Result<(), String> {
    delete_memory(&db, &id).await
}

// ─── Tests ─────────────────────────────────────────────────────────

#[cfg(test)]
mod tests;
