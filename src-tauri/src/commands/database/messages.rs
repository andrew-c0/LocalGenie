//! Chat messages: the save path and the kind rules every saved row must meet. Deleting a message
//! is in `message_delete`.

use sea_orm::prelude::*;
use sea_orm::sea_query::{Expr, OnConflict};
use sea_orm::{DatabaseConnection, Set};

use super::now_millis;
use crate::commands::capability_scan;
use crate::entities::{chat_session, message};

// ─── Messages ──────────────────────────────────────────────────────

/// The system type of a compaction summary. Only a summary names the messages it covers.
pub(super) const SYSTEM_TYPE_SUMMARY: &str = "summary";

/// A system type is made of lowercase letters and underscores.
fn is_system_type(kind: &str) -> bool {
    !kind.is_empty() && kind.chars().all(|c| c.is_ascii_lowercase() || c == '_')
}

/// A chat message is `text` with no system type. A tool message is `tool`, with no system type, and holds
/// the result of one call. A system line is `system` and needs a type made of lowercase letters and
/// underscores. A summary needs the id of the last message it covers, and no other message may name one.
/// Anything else is refused, so a bad row never reaches the history.
fn check_message_kind(message: &message::Model) -> Result<(), String> {
    let covers = message.covers_through_id.as_deref();
    match (message.kind.as_str(), message.system_type.as_deref()) {
        ("text", None) => refuse_covers(covers),
        ("text", Some(_)) => Err("a chat message cannot have a system type".to_owned()),
        ("tool", None) => refuse_covers(covers),
        ("tool", Some(_)) => Err("a tool message cannot have a system type".to_owned()),
        ("system", Some(SYSTEM_TYPE_SUMMARY)) => match covers {
            Some(id) if !id.is_empty() => Ok(()),
            _ => Err("a summary needs the id of the last message it covers".to_owned()),
        },
        ("system", Some(kind)) if is_system_type(kind) => refuse_covers(covers),
        ("system", _) => Err("a system message needs a system type".to_owned()),
        (other, _) => Err(format!("unknown message kind: {other}")),
    }
}

/// Only a summary may name the messages it covers.
fn refuse_covers(covers: Option<&str>) -> Result<(), String> {
    match covers {
        None => Ok(()),
        Some(_) => Err("only a summary can cover earlier messages".to_owned()),
    }
}

#[tauri::command]
pub async fn save_message(
    db: tauri::State<'_, DatabaseConnection>,
    session_id: String,
    message: message::Model,
) -> Result<(), String> {
    save_message_rows(&db, session_id, message).await
}

/// The save behind `save_message`: check the row, upsert it by id and touch the session. Kept apart so
/// tests can run the real save without a Tauri state.
pub(in crate::commands) async fn save_message_rows(
    db: &DatabaseConnection,
    session_id: String,
    message: message::Model,
) -> Result<(), String> {
    check_message_kind(&message)?;
    // A reply names the model that produced it, so it can be checked for thinking evidence.
    let reply_evidence = match (message.role.as_str(), message.model_id.as_deref()) {
        ("assistant", Some(model)) => Some((model.to_owned(), message.content.clone())),
        _ => None,
    };
    message::Entity::insert(message::ActiveModel {
        id: Set(message.id),
        session_id: Set(session_id.clone()),
        role: Set(message.role),
        content: Set(message.content),
        model_id: Set(message.model_id),
        created_at: Set(message.created_at),
        finish_reason: Set(message.finish_reason),
        time_to_first_token_ms: Set(message.time_to_first_token_ms),
        total_time_ms: Set(message.total_time_ms),
        token_count: Set(message.token_count),
        prompt_chars: Set(message.prompt_chars),
        attachments: Set(message.attachments),
        prompt_tokens: Set(message.prompt_tokens),
        completion_tokens: Set(message.completion_tokens),
        kind: Set(message.kind),
        system_type: Set(message.system_type),
        compute: Set(message.compute),
        covers_through_id: Set(message.covers_through_id),
        tool_calls: Set(message.tool_calls),
        tool_record: Set(message.tool_record),
    })
    .on_conflict(
        OnConflict::column(message::Column::Id)
            .update_columns([
                message::Column::SessionId,
                message::Column::Role,
                message::Column::Content,
                message::Column::ModelId,
                message::Column::CreatedAt,
                message::Column::FinishReason,
                message::Column::TimeToFirstTokenMs,
                message::Column::TotalTimeMs,
                message::Column::TokenCount,
                message::Column::PromptChars,
                message::Column::Attachments,
                message::Column::PromptTokens,
                message::Column::CompletionTokens,
                message::Column::Kind,
                message::Column::SystemType,
                message::Column::Compute,
                message::Column::CoversThroughId,
                message::Column::ToolCalls,
                message::Column::ToolRecord,
            ])
            .to_owned(),
    )
    .exec(db)
    .await
    .map_err(|e| e.to_string())?;

    // Touch the session's updated_at timestamp.
    let now = now_millis();
    chat_session::Entity::update_many()
        .col_expr(chat_session::Column::UpdatedAt, Expr::value(now))
        .filter(chat_session::Column::Id.eq(&session_id))
        .exec(db)
        .await
        .map_err(|e| e.to_string())?;

    // The message is saved either way. A failed capability note is logged, not returned.
    if let Some((model, content)) = reply_evidence {
        if let Err(e) = capability_scan::note_saved_reply(db, &model, &content).await {
            eprintln!("[capabilities] could not record thinking from a saved reply: {e}");
        }
    }

    Ok(())
}

#[cfg(test)]
mod message_kind_tests {
    use super::check_message_kind;
    use crate::entities::message;

    fn message(kind: &str, system_type: Option<&str>) -> message::Model {
        message::Model {
            id: "m".into(),
            session_id: "s".into(),
            role: "system".into(),
            content: "{}".into(),
            model_id: None,
            created_at: 0,
            finish_reason: None,
            time_to_first_token_ms: None,
            total_time_ms: None,
            token_count: None,
            prompt_chars: None,
            attachments: None,
            prompt_tokens: None,
            completion_tokens: None,
            kind: kind.into(),
            system_type: system_type.map(str::to_owned),
            compute: None,
            covers_through_id: None,
            tool_calls: None,
            tool_record: None,
        }
    }

    fn covering(mut message: message::Model, covers: Option<&str>) -> message::Model {
        message.covers_through_id = covers.map(str::to_owned);
        message
    }

    #[test]
    fn accepts_chat_messages_and_typed_system_lines() {
        assert!(check_message_kind(&message("text", None)).is_ok());
        assert!(check_message_kind(&message("system", Some("model_changed"))).is_ok());
    }

    #[test]
    fn refuses_untyped_system_lines_and_typed_chat_messages() {
        assert!(check_message_kind(&message("system", None)).is_err());
        assert!(check_message_kind(&message("system", Some("Model Changed"))).is_err());
        assert!(check_message_kind(&message("text", Some("model_changed"))).is_err());
        assert!(check_message_kind(&message("other", None)).is_err());
    }

    #[test]
    fn a_summary_needs_the_id_of_the_last_message_it_covers() {
        let summary = message("system", Some("summary"));
        assert!(check_message_kind(&covering(summary.clone(), None)).is_err());
        assert!(check_message_kind(&covering(summary.clone(), Some(""))).is_err());
        assert!(check_message_kind(&covering(summary, Some("m9"))).is_ok());
    }

    #[test]
    fn accepts_a_tool_message_without_system_type_or_covers() {
        assert!(check_message_kind(&message("tool", None)).is_ok());
        assert!(check_message_kind(&message("tool", Some("model_changed"))).is_err());
        assert!(check_message_kind(&covering(message("tool", None), Some("m9"))).is_err());
    }

    #[test]
    fn tool_fields_use_camel_case_on_the_wire() {
        let mut tool = message("tool", None);
        tool.tool_record = Some(r#"{"callId":"c1"}"#.into());
        tool.tool_calls = Some(r#"[{"id":"c1"}]"#.into());
        let json = serde_json::to_value(&tool).expect("serialize");
        assert_eq!(json["toolRecord"], r#"{"callId":"c1"}"#);
        assert_eq!(json["toolCalls"], r#"[{"id":"c1"}]"#);
        assert!(json.get("tool_record").is_none());

        // A message from before the fields, sent without them, reads as None.
        let mut without = serde_json::to_value(message("text", None)).expect("serialize");
        let object = without.as_object_mut().expect("object");
        object.remove("toolCalls");
        object.remove("toolRecord");
        let read: message::Model = serde_json::from_value(without).expect("deserialize");
        assert_eq!(read.tool_calls, None);
        assert_eq!(read.tool_record, None);
    }

    #[test]
    fn no_other_message_may_name_covered_messages() {
        let chat = message("text", None);
        assert!(check_message_kind(&covering(chat, Some("m9"))).is_err());
        let line = message("system", Some("model_changed"));
        assert!(check_message_kind(&covering(line, Some("m9"))).is_err());
    }
}
