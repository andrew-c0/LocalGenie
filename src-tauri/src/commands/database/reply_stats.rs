//! The speed figures of stored replies, for the model pages and This PC. A row is the newest assistant reply
//! of one model in one kind of conversation (a Dispatch session or not) that has a time and a token count.
//! The frontend keeps the rows and reads the figure of a model from them, so a conversation that is not
//! open is counted too.

use sea_orm::{
    ConnectionTrait, DatabaseBackend, DatabaseConnection, QueryResult, Statement, TryGetable,
};
use serde::Serialize;

/// The newest timed reply of one model in one kind of conversation.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct ReplyStatRow {
    pub model_id: String,
    /// True when the reply is in a Dispatch session. Dispatch replies are kept apart from chat replies.
    pub is_dispatch: bool,
    /// When the reply was written (Unix epoch milliseconds).
    pub created_at: i64,
    /// Null when the reply does not have one.
    pub time_to_first_token_ms: Option<i64>,
    pub total_time_ms: i64,
    pub token_count: i64,
    /// The compute target the reply was generated on, or null when it was not kept.
    pub compute: Option<String>,
}

/// One row per (model, kind): the newest assistant reply with a non-empty model, a total time above zero and a
/// token count above zero. A message whose session row is gone counts as a chat. The row count is bounded by
/// the number of models times two, so the read does not grow with the number of conversations.
const NEWEST_TIMED_REPLIES_SQL: &str = "WITH replies AS ( \
    SELECT m.model_id AS model_id, \
    CASE WHEN s.kind = 'dispatch' THEN 1 ELSE 0 END AS is_dispatch, \
    m.id AS id, \
    m.created_at AS created_at, \
    m.time_to_first_token_ms AS time_to_first_token_ms, \
    m.total_time_ms AS total_time_ms, \
    m.token_count AS token_count, \
    m.compute AS compute \
    FROM messages m \
    LEFT JOIN chat_sessions s ON s.id = m.session_id \
    WHERE m.role = 'assistant' \
    AND TRIM(m.model_id) <> '' \
    AND m.total_time_ms > 0 \
    AND m.token_count > 0 \
    ), \
    ranked AS ( \
    SELECT replies.*, ROW_NUMBER() OVER ( \
        PARTITION BY model_id, is_dispatch ORDER BY created_at DESC, id DESC \
    ) AS rank_in_group \
    FROM replies \
    ) \
    SELECT model_id, is_dispatch, created_at, time_to_first_token_ms, total_time_ms, token_count, compute \
    FROM ranked WHERE rank_in_group = 1";

#[tauri::command]
pub async fn reply_stat_rows(
    db: tauri::State<'_, DatabaseConnection>,
) -> Result<Vec<ReplyStatRow>, String> {
    read_reply_stat_rows(&db).await
}

pub(super) async fn read_reply_stat_rows(
    db: &DatabaseConnection,
) -> Result<Vec<ReplyStatRow>, String> {
    let statement =
        Statement::from_string(DatabaseBackend::Sqlite, NEWEST_TIMED_REPLIES_SQL.to_owned());
    let rows = db
        .query_all_raw(statement)
        .await
        .map_err(|e| e.to_string())?;
    rows.iter().map(row_of).collect()
}

fn row_of(row: &QueryResult) -> Result<ReplyStatRow, String> {
    let is_dispatch: i64 = read_column(row, "is_dispatch")?;
    Ok(ReplyStatRow {
        model_id: read_column(row, "model_id")?,
        is_dispatch: is_dispatch != 0,
        created_at: read_column(row, "created_at")?,
        time_to_first_token_ms: read_column(row, "time_to_first_token_ms")?,
        total_time_ms: read_column(row, "total_time_ms")?,
        token_count: read_column(row, "token_count")?,
        compute: read_column(row, "compute")?,
    })
}

fn read_column<T: TryGetable>(row: &QueryResult, name: &str) -> Result<T, String> {
    row.try_get("", name).map_err(|e| e.to_string())
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::commands::database::init_database;
    use crate::commands::database::test_support::TempDb;
    use crate::entities::{chat_session, message};
    use sea_orm::{ActiveModelTrait, Set};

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

    /// An assistant reply of `model` at `created_at`, with the given stats (None leaves the column empty).
    async fn add_reply(
        db: &DatabaseConnection,
        id: &str,
        session: &str,
        model: Option<&str>,
        created_at: i64,
        stats: Option<(i64, i64)>,
    ) {
        let (total, tokens) = match stats {
            Some((total, tokens)) => (Some(total), Some(tokens)),
            None => (None, None),
        };
        message::ActiveModel {
            id: Set(id.into()),
            session_id: Set(session.into()),
            role: Set("assistant".into()),
            content: Set("reply".into()),
            model_id: Set(model.map(str::to_owned)),
            created_at: Set(created_at),
            time_to_first_token_ms: Set(Some(120)),
            total_time_ms: Set(total),
            token_count: Set(tokens),
            compute: Set(Some("npu".into())),
            kind: Set("text".into()),
            ..Default::default()
        }
        .insert(db)
        .await
        .expect("insert reply");
    }

    async fn sorted_rows(db: &DatabaseConnection) -> Vec<ReplyStatRow> {
        let mut rows = read_reply_stat_rows(db).await.expect("read");
        rows.sort_by(|a, b| {
            a.model_id
                .cmp(&b.model_id)
                .then(a.is_dispatch.cmp(&b.is_dispatch))
        });
        rows
    }

    #[tokio::test]
    async fn the_newest_timed_reply_of_a_model_wins() {
        let (_tmp, db) = open("reply-stats-newest").await;
        add_session(&db, "s1", chat_session::KIND_CHAT).await;
        add_reply(&db, "old", "s1", Some("org/a"), 10, Some((1000, 20))).await;
        add_reply(&db, "new", "s1", Some("org/a"), 30, Some((2000, 50))).await;
        add_reply(&db, "mid", "s1", Some("org/a"), 20, Some((500, 5))).await;

        let rows = sorted_rows(&db).await;
        assert_eq!(rows.len(), 1);
        assert_eq!(rows[0].created_at, 30);
        assert_eq!(rows[0].total_time_ms, 2000);
        assert_eq!(rows[0].token_count, 50);
        assert_eq!(rows[0].time_to_first_token_ms, Some(120));
        assert_eq!(rows[0].compute.as_deref(), Some("npu"));
        assert!(!rows[0].is_dispatch);
    }

    #[tokio::test]
    async fn dispatch_replies_are_kept_apart_from_chat_replies() {
        let (_tmp, db) = open("reply-stats-dispatch").await;
        add_session(&db, "chat", chat_session::KIND_CHAT).await;
        add_session(&db, "task", chat_session::KIND_DISPATCH).await;
        add_reply(&db, "c", "chat", Some("org/a"), 10, Some((1000, 20))).await;
        add_reply(&db, "d", "task", Some("org/a"), 50, Some((4000, 8))).await;

        let rows = sorted_rows(&db).await;
        assert_eq!(rows.len(), 2);
        assert!(!rows[0].is_dispatch);
        assert_eq!(rows[0].created_at, 10);
        assert!(rows[1].is_dispatch);
        assert_eq!(rows[1].created_at, 50);
    }

    #[tokio::test]
    async fn replies_without_a_time_or_a_token_count_are_ignored() {
        let (_tmp, db) = open("reply-stats-untimed").await;
        add_session(&db, "s1", chat_session::KIND_CHAT).await;
        add_reply(&db, "timed", "s1", Some("org/a"), 10, Some((1000, 20))).await;
        add_reply(&db, "no-stats", "s1", Some("org/a"), 20, None).await;
        add_reply(&db, "no-tokens", "s1", Some("org/a"), 30, Some((1000, 0))).await;
        add_reply(&db, "no-time", "s1", Some("org/a"), 40, Some((0, 9))).await;

        let rows = sorted_rows(&db).await;
        assert_eq!(rows.len(), 1);
        assert_eq!(rows[0].created_at, 10);
    }

    #[tokio::test]
    async fn empty_and_missing_model_ids_are_ignored() {
        let (_tmp, db) = open("reply-stats-model").await;
        add_session(&db, "s1", chat_session::KIND_CHAT).await;
        add_reply(&db, "none", "s1", None, 10, Some((1000, 20))).await;
        add_reply(&db, "empty", "s1", Some(""), 20, Some((1000, 20))).await;
        add_reply(&db, "blank", "s1", Some("   "), 30, Some((1000, 20))).await;
        add_reply(&db, "named", "s1", Some("org/a"), 5, Some((1000, 20))).await;

        let rows = sorted_rows(&db).await;
        assert_eq!(rows.len(), 1);
        assert_eq!(rows[0].model_id, "org/a");
    }

    #[tokio::test]
    async fn each_model_gets_its_own_row() {
        let (_tmp, db) = open("reply-stats-models").await;
        add_session(&db, "s1", chat_session::KIND_CHAT).await;
        add_reply(&db, "a", "s1", Some("org/a"), 10, Some((1000, 20))).await;
        add_reply(&db, "b", "s1", Some("org/b"), 20, Some((3000, 30))).await;

        let rows = sorted_rows(&db).await;
        assert_eq!(
            rows.iter().map(|r| r.model_id.as_str()).collect::<Vec<_>>(),
            ["org/a", "org/b"]
        );
    }
}
