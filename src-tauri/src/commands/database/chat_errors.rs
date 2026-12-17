//! Chat errors: saved with the failed reply they belong to, and forgotten when a retry removes it.

use sea_orm::prelude::*;
use sea_orm::sea_query::OnConflict;
use sea_orm::{DatabaseConnection, Set};

use crate::entities::chat_error;

// ─── Chat Errors ───────────────────────────────────────────────────

/// Persist a chat error. `message_id` links it to the reply it belongs to, or is null.
#[tauri::command]
pub async fn save_chat_error(
    db: tauri::State<'_, DatabaseConnection>,
    error: chat_error::Model,
) -> Result<(), String> {
    chat_error::Entity::insert(chat_error::ActiveModel {
        id: Set(error.id),
        session_id: Set(error.session_id),
        message_id: Set(error.message_id),
        error: Set(error.error),
        created_at: Set(error.created_at),
    })
    .on_conflict(
        OnConflict::column(chat_error::Column::Id)
            .update_columns([
                chat_error::Column::SessionId,
                chat_error::Column::MessageId,
                chat_error::Column::Error,
                chat_error::Column::CreatedAt,
            ])
            .to_owned(),
    )
    .exec(&*db)
    .await
    .map_err(|e| e.to_string())?;
    Ok(())
}

/// Forget a chat error (used when its message is removed by a retry).
#[tauri::command]
pub async fn delete_chat_error(
    db: tauri::State<'_, DatabaseConnection>,
    id: String,
) -> Result<(), String> {
    chat_error::Entity::delete_by_id(&id)
        .exec(&*db)
        .await
        .map_err(|e| e.to_string())?;
    Ok(())
}
