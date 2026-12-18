//! Search over the text of every conversation, for the history pages. The pages match the titles and the
//! messages they hold in memory; for a conversation whose messages are not in memory, this command gives the
//! ids of the sessions that have a matching chat message.
//!
//! A message matches when it is a user or assistant text message (the rows `message_search` indexes: `role`
//! `user` or `assistant`, `kind` `text`) and its content contains the query. The match is a substring test
//! with ASCII-only case folding: SQLite's `lower()` changes only A-Z, so `É` and `é` do not match each other.
//! `instr` takes the query as literal text, so `%` and `_` need no escaping. The query is a bound parameter.

use sea_orm::{ConnectionTrait, DatabaseBackend, DatabaseConnection, Statement};

/// Distinct session ids with a matching chat message. The query is already trimmed and not empty.
const MATCHING_SESSIONS_SQL: &str = "SELECT DISTINCT session_id FROM messages \
    WHERE role IN ('user', 'assistant') AND kind = 'text' \
    AND instr(lower(content), lower(?1)) > 0";

/// The ids of the conversations (chats and Dispatch sessions alike) with a chat message that contains the
/// query, as a substring, ignoring ASCII case. A blank query gives no ids and no database read.
#[tauri::command]
pub async fn search_conversation_ids(
    db: tauri::State<'_, DatabaseConnection>,
    query: String,
) -> Result<Vec<String>, String> {
    search_session_ids(&db, &query).await
}

pub(super) async fn search_session_ids(
    db: &DatabaseConnection,
    query: &str,
) -> Result<Vec<String>, String> {
    let needle = query.trim();
    if needle.is_empty() {
        return Ok(Vec::new());
    }
    let statement = Statement::from_sql_and_values(
        DatabaseBackend::Sqlite,
        MATCHING_SESSIONS_SQL,
        [needle.into()],
    );
    let rows = db
        .query_all_raw(statement)
        .await
        .map_err(|e| e.to_string())?;
    rows.iter()
        .map(|row| {
            row.try_get::<String>("", "session_id")
                .map_err(|e| e.to_string())
        })
        .collect()
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::commands::database::init_database;
    use crate::commands::database::test_support::TempDb;
    use crate::entities::{chat_session, message};
    use sea_orm::{ActiveModelTrait, EntityTrait, Set};

    async fn open(name: &str) -> (TempDb, DatabaseConnection) {
        let tmp = TempDb::new(name);
        let db = init_database(&tmp.url()).await.expect("migrations apply");
        (tmp, db)
    }

    async fn add_session(db: &DatabaseConnection, id: &str, kind: &str) {
        chat_session::ActiveModel {
            id: Set(id.into()),
            title: Set(format!("title {id}")),
            model_id: Set(None),
            context_chars: Set(0),
            created_at: Set(0),
            updated_at: Set(0),
            pinned: Set(false),
            settings_overrides: Set(None),
            kind: Set(kind.into()),
        }
        .insert(db)
        .await
        .expect("insert session");
    }

    async fn add_message(
        db: &DatabaseConnection,
        id: &str,
        session: &str,
        role: &str,
        content: &str,
    ) {
        message::ActiveModel {
            id: Set(id.into()),
            session_id: Set(session.into()),
            role: Set(role.into()),
            content: Set(content.into()),
            created_at: Set(0),
            kind: Set("text".into()),
            ..Default::default()
        }
        .insert(db)
        .await
        .expect("insert message");
    }

    async fn ids_for(db: &DatabaseConnection, query: &str) -> Vec<String> {
        let mut ids = search_session_ids(db, query).await.expect("search");
        ids.sort();
        ids
    }

    #[tokio::test]
    async fn matches_a_substring_of_a_chat_message() {
        let (_tmp, db) = open("search-substring").await;
        add_session(&db, "s1", chat_session::KIND_CHAT).await;
        add_message(&db, "m1", "s1", "user", "the quick brown fox").await;
        add_session(&db, "s2", chat_session::KIND_CHAT).await;
        add_message(&db, "m2", "s2", "assistant", "a lazy dog").await;

        assert_eq!(ids_for(&db, "brown fo").await, vec!["s1"]);
        assert_eq!(ids_for(&db, "lazy").await, vec!["s2"]);
        assert!(ids_for(&db, "cat").await.is_empty());
    }

    #[tokio::test]
    async fn ignores_ascii_case() {
        let (_tmp, db) = open("search-case").await;
        add_session(&db, "s1", chat_session::KIND_CHAT).await;
        add_message(&db, "m1", "s1", "assistant", "Hello WORLD").await;

        assert_eq!(ids_for(&db, "hello").await, vec!["s1"]);
        assert_eq!(ids_for(&db, "WoRlD").await, vec!["s1"]);
    }

    #[tokio::test]
    async fn percent_and_underscore_are_literal() {
        let (_tmp, db) = open("search-wildcards").await;
        add_session(&db, "s1", chat_session::KIND_CHAT).await;
        add_message(&db, "m1", "s1", "user", "100% sure").await;
        add_session(&db, "s2", chat_session::KIND_CHAT).await;
        add_message(&db, "m2", "s2", "user", "snake_case").await;
        add_session(&db, "s3", chat_session::KIND_CHAT).await;
        add_message(&db, "m3", "s3", "user", "snakeXcase and 1000 sure").await;

        assert_eq!(ids_for(&db, "%").await, vec!["s1"]);
        assert_eq!(ids_for(&db, "_").await, vec!["s2"]);
        assert_eq!(ids_for(&db, "e_c").await, vec!["s2"]);
        // The `%` is a plain character: "0% sure" is in "100% sure", and "1%0" is in no message.
        assert_eq!(ids_for(&db, "0% sure").await, vec!["s1"]);
        assert!(ids_for(&db, "1%0").await.is_empty());
        assert_eq!(ids_for(&db, "1000 sure").await, vec!["s3"]);
    }

    #[tokio::test]
    async fn only_user_and_assistant_text_counts() {
        let (_tmp, db) = open("search-roles").await;
        add_session(&db, "s1", chat_session::KIND_CHAT).await;
        add_message(&db, "sys", "s1", "system", "needle in system").await;
        add_message(&db, "tool", "s1", "tool", "needle in tool").await;
        add_session(&db, "s2", chat_session::KIND_CHAT).await;
        add_message(&db, "u", "s2", "user", "needle in user").await;
        // An assistant row whose kind is `tool` is not indexed either.
        message::ActiveModel {
            id: Set("tk".into()),
            session_id: Set("s1".into()),
            role: Set("assistant".into()),
            content: Set("needle as a tool row".into()),
            created_at: Set(0),
            kind: Set("tool".into()),
            ..Default::default()
        }
        .insert(&db)
        .await
        .expect("insert tool-kind row");

        assert_eq!(ids_for(&db, "needle").await, vec!["s2"]);
    }

    #[tokio::test]
    async fn returns_each_session_once_and_dispatch_sessions_too() {
        let (_tmp, db) = open("search-distinct").await;
        add_session(&db, "chat", chat_session::KIND_CHAT).await;
        add_message(&db, "c1", "chat", "user", "alpha one").await;
        add_message(&db, "c2", "chat", "assistant", "alpha two").await;
        add_message(&db, "c3", "chat", "user", "alpha three").await;
        add_session(&db, "task", chat_session::KIND_DISPATCH).await;
        add_message(&db, "d1", "task", "assistant", "alpha report").await;

        assert_eq!(ids_for(&db, "alpha").await, vec!["chat", "task"]);
    }

    #[tokio::test]
    async fn blank_query_gives_no_ids() {
        let (_tmp, db) = open("search-blank").await;
        add_session(&db, "s1", chat_session::KIND_CHAT).await;
        add_message(&db, "m1", "s1", "user", "anything at all").await;

        assert!(ids_for(&db, "").await.is_empty());
        assert!(ids_for(&db, "   \n\t").await.is_empty());
        // The query is trimmed, as the frontend's normalised search is.
        assert_eq!(ids_for(&db, "  at all  ").await, vec!["s1"]);
    }

    #[tokio::test]
    async fn an_edited_message_is_searched_by_its_new_text() {
        let (_tmp, db) = open("search-update").await;
        add_session(&db, "s1", chat_session::KIND_CHAT).await;
        add_message(&db, "m1", "s1", "user", "old words").await;
        let mut edited: message::ActiveModel = message::Entity::find_by_id("m1")
            .one(&db)
            .await
            .expect("read")
            .expect("row")
            .into();
        edited.content = Set("new words".into());
        edited.update(&db).await.expect("update");

        assert!(ids_for(&db, "old").await.is_empty());
        assert_eq!(ids_for(&db, "new").await, vec!["s1"]);
    }
}
