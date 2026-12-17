//! Dispatch (agent mode). A task is a chat session of kind `dispatch` plus one `dispatch_tasks` row.
//! The runner is in the frontend; this module stores a task, its status, notes, report and error. A
//! task is a long-lived conversation with no step or time limit. The messages live in the task's session.

mod store;
mod task;
#[cfg(test)]
mod tests;

pub use store::{create_task, delete_task, interrupt_unfinished};
use store::{list_tasks, update_task};
pub use task::TaskMemory;
use task::{DispatchPatch, DispatchTask};

use crate::commands::dispatch_skills::AttachedSkill;
use sea_orm::DatabaseConnection;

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
