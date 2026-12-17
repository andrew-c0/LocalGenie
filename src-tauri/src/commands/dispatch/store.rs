//! The task rows in the database: listing, creating (with its dispatch session), updating, deleting and
//! the startup pass that marks the unfinished tasks interrupted.

use super::task::{
    active_row, apply_patch, row_from_task, take_chars, task_from_row, validate_goal,
    validate_patch, validate_schedule_id, validate_task_memory, validate_tools, DispatchPatch,
    DispatchStatus, DispatchTask, TaskMemory,
};
use crate::commands::database::{now_millis, remove_session};
use crate::commands::dispatch_skills::{validate_attached, AttachedSkill};
use crate::entities::{chat_session, dispatch_task};
use sea_orm::sea_query::Expr;
use sea_orm::{
    ActiveModelTrait, ColumnTrait, DatabaseConnection, EntityTrait, QueryFilter, QueryOrder, Set,
    TransactionTrait,
};

/// The session title is the goal cut to this many characters.
pub(super) const TITLE_CHARS: usize = 60;

/// Every task's session runs compaction on at the 70 percent threshold (the per-chat override).
pub(super) const TASK_SESSION_OVERRIDES: &str = r#"{"compaction":true,"compactionThreshold":70}"#;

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

/// Creates a task and its dispatch session in one transaction. The task starts queued.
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
