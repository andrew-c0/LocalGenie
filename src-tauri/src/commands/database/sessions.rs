//! Chat sessions: loading them with their messages and errors, saving and deleting. Dispatch
//! removes a session through `remove_session` on its own transaction.

use std::collections::HashMap;

use sea_orm::prelude::*;
use sea_orm::sea_query::OnConflict;
use sea_orm::{QueryOrder, Set, TransactionTrait};
use serde::{Deserialize, Serialize};

use crate::entities::{chat_error, chat_session, message};
use crate::model_settings;

// ─── Types ─────────────────────────────────────────────────────────

/// Full session with messages and chat errors — returned to the frontend.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ChatSessionWithMessages {
    #[serde(flatten)]
    pub session: chat_session::Model,
    pub messages: Vec<message::Model>,
    pub errors: Vec<chat_error::Model>,
}

// ─── Sessions ──────────────────────────────────────────────────────

#[tauri::command]
pub async fn load_sessions(
    db: tauri::State<'_, DatabaseConnection>,
) -> Result<Vec<ChatSessionWithMessages>, String> {
    let sessions = chat_session::Entity::find()
        .order_by_desc(chat_session::Column::Pinned)
        .order_by_desc(chat_session::Column::UpdatedAt)
        .all(&*db)
        .await
        .map_err(|e| e.to_string())?;

    // Batch-load all messages in one query instead of N+1
    let session_ids: Vec<String> = sessions.iter().map(|s| s.id.clone()).collect();

    let all_messages = if session_ids.is_empty() {
        vec![]
    } else {
        message::Entity::find()
            .filter(message::Column::SessionId.is_in(&session_ids))
            .order_by_asc(message::Column::CreatedAt)
            .order_by_asc(message::Column::Id)
            .all(&*db)
            .await
            .map_err(|e| e.to_string())?
    };

    let all_errors = if session_ids.is_empty() {
        vec![]
    } else {
        chat_error::Entity::find()
            .filter(chat_error::Column::SessionId.is_in(&session_ids))
            .order_by_asc(chat_error::Column::CreatedAt)
            .all(&*db)
            .await
            .map_err(|e| e.to_string())?
    };

    // Group messages by session_id (messages arrive ordered by created_at).
    let mut msgs_by_session: HashMap<String, Vec<message::Model>> = HashMap::new();
    for msg in all_messages {
        msgs_by_session
            .entry(msg.session_id.clone())
            .or_default()
            .push(msg);
    }
    let mut errors_by_session: HashMap<String, Vec<chat_error::Model>> = HashMap::new();
    for err in all_errors {
        errors_by_session
            .entry(err.session_id.clone())
            .or_default()
            .push(err);
    }

    Ok(sessions
        .into_iter()
        .map(|s| {
            let messages = msgs_by_session.remove(&s.id).unwrap_or_default();
            let errors = errors_by_session.remove(&s.id).unwrap_or_default();
            ChatSessionWithMessages {
                session: s,
                messages,
                errors,
            }
        })
        .collect())
}

#[tauri::command]
pub async fn save_session(
    db: tauri::State<'_, DatabaseConnection>,
    session: chat_session::Model,
) -> Result<(), String> {
    if let Some(overrides) = &session.settings_overrides {
        model_settings::validate_chat_overrides(overrides)?;
    }
    validate_kind(&session.kind)?;
    chat_session::Entity::insert(chat_session::ActiveModel {
        id: Set(session.id),
        title: Set(session.title),
        model_id: Set(session.model_id),
        context_chars: Set(session.context_chars),
        created_at: Set(session.created_at),
        updated_at: Set(session.updated_at),
        pinned: Set(session.pinned),
        settings_overrides: Set(session.settings_overrides),
        kind: Set(session.kind),
    })
    .on_conflict(
        OnConflict::column(chat_session::Column::Id)
            .update_columns([
                chat_session::Column::Title,
                chat_session::Column::ModelId,
                chat_session::Column::ContextChars,
                chat_session::Column::CreatedAt,
                chat_session::Column::UpdatedAt,
                chat_session::Column::Pinned,
                chat_session::Column::SettingsOverrides,
            ])
            .to_owned(),
    )
    .exec(&*db)
    .await
    .map_err(|e| e.to_string())?;
    Ok(())
}

/// The kinds a session can have. Only `dispatch_create` makes a dispatch session.
fn validate_kind(kind: &str) -> Result<(), String> {
    match kind {
        chat_session::KIND_CHAT | chat_session::KIND_DISPATCH => Ok(()),
        other => Err(format!("unknown session kind: {other}")),
    }
}

#[tauri::command]
pub async fn delete_session(
    db: tauri::State<'_, DatabaseConnection>,
    id: String,
) -> Result<(), String> {
    let txn = db.begin().await.map_err(|e| e.to_string())?;
    remove_session(&txn, &id).await?;
    txn.commit().await.map_err(|e| e.to_string())
}

/// Removes a session with its messages and errors, on the caller's transaction, so the removal goes
/// together with whatever else the caller removes (a Dispatch task's row).
pub(in crate::commands) async fn remove_session(
    txn: &impl ConnectionTrait,
    id: &str,
) -> Result<(), String> {
    message::Entity::delete_many()
        .filter(message::Column::SessionId.eq(id))
        .exec(txn)
        .await
        .map_err(|e| e.to_string())?;
    chat_error::Entity::delete_many()
        .filter(chat_error::Column::SessionId.eq(id))
        .exec(txn)
        .await
        .map_err(|e| e.to_string())?;
    chat_session::Entity::delete_by_id(id)
        .exec(txn)
        .await
        .map_err(|e| e.to_string())?;
    Ok(())
}

#[cfg(test)]
mod session_kind_tests {
    use super::validate_kind;
    use crate::entities::chat_session;

    #[test]
    fn accepts_chat_and_dispatch_only() {
        assert!(validate_kind("chat").is_ok());
        assert!(validate_kind("dispatch").is_ok());
        assert!(validate_kind("").is_err());
        assert!(validate_kind("Chat").is_err());
    }

    #[test]
    fn a_session_sent_without_kind_is_a_chat() {
        let text = r#"{"id":"s","title":"t","model_id":null,"context_chars":0,"created_at":1,
            "updated_at":1,"pinned":false,"settings_overrides":null}"#;
        let session: chat_session::Model = serde_json::from_str(text).expect("read");
        assert_eq!(session.kind, chat_session::KIND_CHAT);
    }
}
