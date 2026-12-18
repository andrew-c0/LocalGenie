//! Chat sessions: listing them with a summary, loading one session's messages and errors, saving and
//! deleting. The list carries counts and the latest reply, computed in SQL; a conversation's messages are
//! loaded when it opens. Dispatch removes a session through `remove_session` on its own transaction.

use std::collections::HashMap;

use sea_orm::prelude::*;
use sea_orm::sea_query::OnConflict;
use sea_orm::{
    ConnectionTrait, DatabaseBackend, DatabaseConnection, QueryOrder, QueryResult, Set, Statement,
    TransactionTrait, TryGetable,
};
use serde::{Deserialize, Serialize};

use crate::entities::{chat_error, chat_session, message};
use crate::model_settings;

// ─── Types ─────────────────────────────────────────────────────────

/// A session as the conversation list shows it: its row, plus values computed in SQL. Its messages come
/// from `load_session_messages` when the conversation opens.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ChatSessionSummary {
    #[serde(flatten)]
    pub session: chat_session::Model,
    /// The messages a person reads (not system lines, not tool rows) plus the session's chat errors.
    pub message_count: u32,
    /// True when any message of the session has a file attached.
    pub has_files: bool,
    /// Text of the latest assistant reply that is not blank, cut to `LATEST_REPLY_CHARS` characters.
    /// Empty when there is none.
    pub latest_reply: String,
    /// The model of the latest assistant message that names one.
    pub latest_model_id: Option<String>,
}

/// One session's messages and chat errors, in the order the conversation shows them.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SessionMessages {
    pub messages: Vec<message::Model>,
    pub errors: Vec<chat_error::Model>,
}

// ─── Sessions ──────────────────────────────────────────────────────

/// The most characters of the latest reply a summary carries.
const LATEST_REPLY_CHARS: u32 = 2000;

/// The characters JavaScript's `trim()` removes (white space and line terminators). SQLite's `TRIM`
/// removes only spaces unless it is given this set, and the frontend's blank check is `trim()`.
const JS_WHITESPACE_SQL: &str =
    "char(9,10,11,12,13,32,160,5760,8192,8193,8194,8195,8196,8197,8198,\
    8199,8200,8201,8202,8232,8233,8239,8287,12288,65279)";

/// Per session: the messages a person reads, and whether any message has a file. A message a person
/// reads is not a system line and not a tool row (`kind` or `role` `tool`), as `visibleMessageCountOf`
/// and `isToolMessage` decide on the frontend. Attachments are JSON text; empty, null and `[]` mean none.
fn counts_sql() -> String {
    "SELECT session_id, \
     SUM(CASE WHEN kind <> 'system' AND role <> 'tool' AND kind <> 'tool' THEN 1 ELSE 0 END) AS visible, \
     MAX(CASE WHEN COALESCE(TRIM(attachments), '') NOT IN ('', '[]') THEN 1 ELSE 0 END) AS has_files \
     FROM messages GROUP BY session_id"
        .to_owned()
}

/// Per session: the number of chat errors. Each error counts as a message the person reads.
const ERROR_COUNTS_SQL: &str =
    "SELECT session_id, COUNT(*) AS errors FROM chat_errors GROUP BY session_id";

/// Per session: the latest assistant reply with text. Only the ranking reads `content` for every row; the
/// reply is read from the one row the join picks, and cut in SQL (`SUBSTR` counts characters).
fn latest_replies_sql() -> String {
    format!(
        "SELECT m.session_id AS session_id, SUBSTR(m.content, 1, {LATEST_REPLY_CHARS}) AS reply \
         FROM messages m \
         JOIN (SELECT id FROM (SELECT id, ROW_NUMBER() OVER (PARTITION BY session_id \
               ORDER BY created_at DESC, id DESC) AS rank_in_session \
               FROM messages \
               WHERE role = 'assistant' AND TRIM(content, {JS_WHITESPACE_SQL}) <> '') \
               WHERE rank_in_session = 1) latest ON latest.id = m.id"
    )
}

/// Per session: the model of the latest assistant message that names one (a non-empty `model_id`).
const LATEST_MODELS_SQL: &str = "SELECT session_id, model_id FROM ( \
    SELECT session_id, model_id, ROW_NUMBER() OVER (PARTITION BY session_id \
    ORDER BY created_at DESC, id DESC) AS rank_in_session \
    FROM messages WHERE role = 'assistant' AND model_id IS NOT NULL AND model_id <> '') \
    WHERE rank_in_session = 1";

/// Every session with its summary, pinned first and then newest first. The summary takes four grouped
/// queries however many sessions there are.
pub(super) async fn session_summaries(
    db: &DatabaseConnection,
) -> Result<Vec<ChatSessionSummary>, String> {
    let sessions = chat_session::Entity::find()
        .order_by_desc(chat_session::Column::Pinned)
        .order_by_desc(chat_session::Column::UpdatedAt)
        .all(db)
        .await
        .map_err(|e| e.to_string())?;

    let counts = read_counts(db).await?;
    let errors = read_error_counts(db).await?;
    let mut replies = read_latest_replies(db).await?;
    let mut models = read_latest_models(db).await?;

    Ok(sessions
        .into_iter()
        .map(|session| {
            let (visible, has_files) = counts.get(&session.id).copied().unwrap_or((0, false));
            let error_count = errors.get(&session.id).copied().unwrap_or(0);
            ChatSessionSummary {
                message_count: visible.saturating_add(error_count),
                has_files,
                latest_reply: replies.remove(&session.id).unwrap_or_default(),
                latest_model_id: models.remove(&session.id),
                session,
            }
        })
        .collect())
}

/// One session's messages (by `created_at`, then `id`) and its chat errors (by `created_at`, then `id`).
/// An unknown session id has no rows, so it gives empty lists.
async fn session_messages(
    db: &DatabaseConnection,
    session_id: &str,
) -> Result<SessionMessages, String> {
    let messages = message::Entity::find()
        .filter(message::Column::SessionId.eq(session_id))
        .order_by_asc(message::Column::CreatedAt)
        .order_by_asc(message::Column::Id)
        .all(db)
        .await
        .map_err(|e| e.to_string())?;
    let errors = chat_error::Entity::find()
        .filter(chat_error::Column::SessionId.eq(session_id))
        .order_by_asc(chat_error::Column::CreatedAt)
        .order_by_asc(chat_error::Column::Id)
        .all(db)
        .await
        .map_err(|e| e.to_string())?;
    Ok(SessionMessages { messages, errors })
}

#[tauri::command]
pub async fn load_sessions(
    db: tauri::State<'_, DatabaseConnection>,
) -> Result<Vec<ChatSessionSummary>, String> {
    session_summaries(&db).await
}

#[tauri::command]
pub async fn load_session_messages(
    db: tauri::State<'_, DatabaseConnection>,
    session_id: String,
) -> Result<SessionMessages, String> {
    session_messages(&db, &session_id).await
}

/// Runs a raw query with no parameters and returns its rows.
async fn query_rows(db: &DatabaseConnection, sql: &str) -> Result<Vec<QueryResult>, String> {
    db.query_all_raw(Statement::from_string(
        DatabaseBackend::Sqlite,
        sql.to_owned(),
    ))
    .await
    .map_err(|e| e.to_string())
}

fn read_column<T: TryGetable>(row: &QueryResult, name: &str) -> Result<T, String> {
    row.try_get("", name).map_err(|e| e.to_string())
}

fn to_u32(value: i64) -> Result<u32, String> {
    u32::try_from(value).map_err(|e| e.to_string())
}

/// Per session: (messages a person reads, whether any message has a file).
async fn read_counts(db: &DatabaseConnection) -> Result<HashMap<String, (u32, bool)>, String> {
    let rows = query_rows(db, &counts_sql()).await?;
    rows.iter()
        .map(|row| {
            let session_id: String = read_column(row, "session_id")?;
            let visible = to_u32(read_column(row, "visible")?)?;
            let has_files: i64 = read_column(row, "has_files")?;
            Ok((session_id, (visible, has_files != 0)))
        })
        .collect()
}

async fn read_error_counts(db: &DatabaseConnection) -> Result<HashMap<String, u32>, String> {
    let rows = query_rows(db, ERROR_COUNTS_SQL).await?;
    rows.iter()
        .map(|row| {
            let session_id: String = read_column(row, "session_id")?;
            let errors = to_u32(read_column(row, "errors")?)?;
            Ok((session_id, errors))
        })
        .collect()
}

async fn read_latest_replies(db: &DatabaseConnection) -> Result<HashMap<String, String>, String> {
    let rows = query_rows(db, &latest_replies_sql()).await?;
    rows.iter()
        .map(|row| {
            let session_id: String = read_column(row, "session_id")?;
            let reply: String = read_column(row, "reply")?;
            Ok((session_id, reply))
        })
        .collect()
}

async fn read_latest_models(db: &DatabaseConnection) -> Result<HashMap<String, String>, String> {
    let rows = query_rows(db, LATEST_MODELS_SQL).await?;
    rows.iter()
        .map(|row| {
            let session_id: String = read_column(row, "session_id")?;
            let model_id: String = read_column(row, "model_id")?;
            Ok((session_id, model_id))
        })
        .collect()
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

#[cfg(test)]
mod summary_tests {
    use super::*;
    use crate::commands::database::init_database;
    use crate::commands::database::test_support::TempDb;
    use sea_orm::Set;

    async fn open(name: &str) -> (TempDb, DatabaseConnection) {
        let tmp = TempDb::new(name);
        let db = init_database(&tmp.url()).await.expect("migrations apply");
        (tmp, db)
    }

    async fn add_session(db: &DatabaseConnection, id: &str, updated_at: i64) {
        chat_session::Entity::insert(chat_session::ActiveModel {
            id: Set(id.into()),
            title: Set(format!("title {id}")),
            model_id: Set(None),
            context_chars: Set(0),
            created_at: Set(0),
            updated_at: Set(updated_at),
            pinned: Set(false),
            settings_overrides: Set(None),
            kind: Set(chat_session::KIND_CHAT.into()),
        })
        .exec(db)
        .await
        .expect("insert session");
    }

    /// A message row with the given role and text; kind `text`, no model, no attachments.
    fn row(
        id: &str,
        session: &str,
        role: &str,
        content: &str,
        created_at: i64,
    ) -> message::ActiveModel {
        message::ActiveModel {
            id: Set(id.into()),
            session_id: Set(session.into()),
            role: Set(role.into()),
            content: Set(content.into()),
            created_at: Set(created_at),
            kind: Set("text".into()),
            ..Default::default()
        }
    }

    async fn add_messages(db: &DatabaseConnection, rows: Vec<message::ActiveModel>) {
        for row in rows {
            message::Entity::insert(row)
                .exec(db)
                .await
                .expect("insert message");
        }
    }

    async fn add_error(db: &DatabaseConnection, id: &str, session: &str, created_at: i64) {
        chat_error::Entity::insert(chat_error::ActiveModel {
            id: Set(id.into()),
            session_id: Set(session.into()),
            message_id: Set(None),
            error: Set("boom".into()),
            created_at: Set(created_at),
        })
        .exec(db)
        .await
        .expect("insert error");
    }

    fn summary_of<'a>(summaries: &'a [ChatSessionSummary], id: &str) -> &'a ChatSessionSummary {
        summaries
            .iter()
            .find(|s| s.session.id == id)
            .expect("session in summaries")
    }

    #[tokio::test]
    async fn counts_only_messages_a_person_reads_plus_errors() {
        let (_tmp, db) = open("summary-count").await;
        add_session(&db, "s1", 1).await;
        let mut system = row("sys", "s1", "system", "model changed", 2);
        system.kind = Set("system".into());
        system.system_type = Set(Some("model_changed".into()));
        let mut tool = row("tool", "s1", "tool", "result", 3);
        tool.kind = Set("tool".into());
        let mut tool_kind_on_assistant = row("tool-a", "s1", "assistant", "{}", 4);
        tool_kind_on_assistant.kind = Set("tool".into());
        add_messages(
            &db,
            vec![
                row("u1", "s1", "user", "hi", 1),
                row("a1", "s1", "assistant", "hello", 2),
                system,
                tool,
                tool_kind_on_assistant,
                row("a2", "s1", "assistant", "again", 6),
            ],
        )
        .await;
        add_error(&db, "e1", "s1", 7).await;
        add_error(&db, "e2", "s1", 8).await;
        add_session(&db, "s2", 1).await;
        let mut only_system = row("sys2", "s2", "system", "x", 1);
        only_system.kind = Set("system".into());
        add_messages(&db, vec![only_system]).await;

        let summaries = session_summaries(&db).await.expect("summaries");
        // u1, a1, a2 read by a person, plus the two errors.
        assert_eq!(summary_of(&summaries, "s1").message_count, 5);
        assert_eq!(summary_of(&summaries, "s2").message_count, 0);
    }

    #[tokio::test]
    async fn has_files_is_true_only_with_a_non_empty_attachment_list() {
        let (_tmp, db) = open("summary-files").await;
        add_session(&db, "with", 1).await;
        add_session(&db, "empty-list", 1).await;
        add_session(&db, "no-value", 1).await;
        let mut attached = row("f1", "with", "user", "see file", 1);
        attached.attachments = Set(Some(r#"[{"id":"x","kind":"text","name":"a.txt"}]"#.into()));
        let mut empty_list = row("f2", "empty-list", "user", "no file", 1);
        empty_list.attachments = Set(Some("[]".into()));
        let mut blank = row("f3", "no-value", "user", "no file", 1);
        blank.attachments = Set(Some(String::new()));
        add_messages(&db, vec![attached, empty_list, blank]).await;

        let summaries = session_summaries(&db).await.expect("summaries");
        assert!(summary_of(&summaries, "with").has_files);
        assert!(!summary_of(&summaries, "empty-list").has_files);
        assert!(!summary_of(&summaries, "no-value").has_files);
    }

    #[tokio::test]
    async fn latest_reply_is_the_latest_non_blank_assistant_message() {
        let (_tmp, db) = open("summary-reply").await;
        add_session(&db, "s1", 1).await;
        add_messages(
            &db,
            vec![
                row("a1", "s1", "assistant", "first", 10),
                row("a2", "s1", "assistant", "second", 20),
                row("a3", "s1", "assistant", " \n\u{3000} ", 30),
                row("u1", "s1", "user", "user words", 40),
                row("a5", "s1", "assistant", "same time, higher id", 20),
            ],
        )
        .await;

        let summaries = session_summaries(&db).await.expect("summaries");
        assert_eq!(
            summary_of(&summaries, "s1").latest_reply,
            "same time, higher id"
        );
    }

    #[tokio::test]
    async fn latest_reply_is_cut_to_2000_characters_not_bytes() {
        let (_tmp, db) = open("summary-cut").await;
        add_session(&db, "s1", 1).await;
        // 3000 characters: 1500 pairs of a 4-byte emoji and a 2-byte letter.
        let long = "😀é".repeat(1500);
        add_messages(&db, vec![row("a1", "s1", "assistant", &long, 1)]).await;
        add_session(&db, "s2", 1).await;
        add_messages(&db, vec![row("a2", "s2", "assistant", &"日".repeat(10), 1)]).await;

        let summaries = session_summaries(&db).await.expect("summaries");
        let reply = &summary_of(&summaries, "s1").latest_reply;
        assert_eq!(reply.chars().count(), 2000);
        assert_eq!(reply, &"😀é".repeat(1000));
        assert_eq!(summary_of(&summaries, "s2").latest_reply, "日".repeat(10));
    }

    #[tokio::test]
    async fn latest_model_is_the_latest_assistant_message_that_names_one() {
        let (_tmp, db) = open("summary-model").await;
        add_session(&db, "s1", 1).await;
        let mut named = row("a1", "s1", "assistant", "one", 10);
        named.model_id = Set(Some("model-one".into()));
        let mut empty_name = row("a2", "s1", "assistant", "two", 20);
        empty_name.model_id = Set(Some(String::new()));
        let unnamed = row("a3", "s1", "assistant", "three", 30);
        let mut user = row("u1", "s1", "user", "four", 40);
        user.model_id = Set(Some("model-user".into()));
        add_messages(&db, vec![named, empty_name, unnamed, user]).await;

        let summaries = session_summaries(&db).await.expect("summaries");
        assert_eq!(
            summary_of(&summaries, "s1").latest_model_id.as_deref(),
            Some("model-one")
        );
    }

    #[tokio::test]
    async fn a_session_without_messages_has_empty_summary_values() {
        let (_tmp, db) = open("summary-empty").await;
        add_session(&db, "empty", 1).await;

        let summaries = session_summaries(&db).await.expect("summaries");
        let summary = summary_of(&summaries, "empty");
        assert_eq!(summary.message_count, 0);
        assert!(!summary.has_files);
        assert_eq!(summary.latest_reply, "");
        assert_eq!(summary.latest_model_id, None);
    }

    #[tokio::test]
    async fn session_messages_returns_only_that_session_in_order() {
        let (_tmp, db) = open("session-messages").await;
        add_session(&db, "s1", 1).await;
        add_session(&db, "s2", 1).await;
        add_messages(
            &db,
            vec![
                row("m3", "s1", "user", "third", 30),
                row("m1", "s1", "user", "first", 10),
                row("m0", "s1", "assistant", "tie", 10),
                row("other", "s2", "user", "elsewhere", 5),
            ],
        )
        .await;
        add_error(&db, "e1", "s1", 15).await;
        add_error(&db, "e2", "s2", 5).await;

        let loaded = session_messages(&db, "s1").await.expect("messages");
        let ids: Vec<&str> = loaded.messages.iter().map(|m| m.id.as_str()).collect();
        assert_eq!(ids, ["m0", "m1", "m3"]);
        let errors: Vec<&str> = loaded.errors.iter().map(|e| e.id.as_str()).collect();
        assert_eq!(errors, ["e1"]);
    }

    #[tokio::test]
    async fn an_unknown_session_has_no_messages_or_errors() {
        let (_tmp, db) = open("session-unknown").await;
        add_session(&db, "s1", 1).await;

        let loaded = session_messages(&db, "missing").await.expect("messages");
        assert!(loaded.messages.is_empty());
        assert!(loaded.errors.is_empty());
    }
}
