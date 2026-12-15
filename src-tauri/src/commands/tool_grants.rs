//! Tool grants. A grant is the "Allow for this conversation" choice a user makes for a tool: a tool name and
//! an optional target. The target is opaque text the frontend computes (a host for `web_fetch`, a folder for
//! the file tools) and is empty when the grant covers the whole tool. Chats and Dispatch conversations share
//! `chat_sessions`, so one table serves both. A session's grants are removed with the session (see
//! `commands/database::remove_session`).

use sea_orm::sea_query::OnConflict;
use sea_orm::{ColumnTrait, DatabaseConnection, EntityTrait, QueryFilter, QueryOrder, Set};
use serde::Serialize;

use super::database::now_millis;
use crate::entities::tool_grant;

/// Longest target, in characters, after its whitespace is trimmed.
pub const MAX_TARGET_CHARS: usize = 1024;

// ─── Types ─────────────────────────────────────────────────────────

/// A grant as the frontend sees it.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ToolGrant {
    pub session_id: String,
    pub tool_name: String,
    /// Empty when the grant covers the whole tool.
    pub target: String,
    pub created_at: i64,
}

/// The identity of a grant after its input is checked and trimmed. Add and remove both take one.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct GrantKey {
    session_id: String,
    tool_name: String,
    target: String,
}

// ─── Pure rules ────────────────────────────────────────────────────

/// Trims `value` and refuses it when nothing is left. `what` names the field in the message.
fn required_text(value: &str, what: &str) -> Result<String, String> {
    let trimmed = value.trim();
    if trimmed.is_empty() {
        return Err(format!("A {what} is needed."));
    }
    Ok(trimmed.to_owned())
}

/// Checks and trims the three parts of a grant. The session id and tool name must not be blank. The
/// target is trimmed and may be empty, but not longer than `MAX_TARGET_CHARS` characters.
pub fn grant_key(session_id: &str, tool_name: &str, target: &str) -> Result<GrantKey, String> {
    let session_id = required_text(session_id, "session id")?;
    let tool_name = required_text(tool_name, "tool name")?;
    let target = target.trim().to_owned();
    if target.chars().count() > MAX_TARGET_CHARS {
        return Err(format!(
            "A grant target can be at most {MAX_TARGET_CHARS} characters."
        ));
    }
    Ok(GrantKey {
        session_id,
        tool_name,
        target,
    })
}

// ─── Database ──────────────────────────────────────────────────────

/// Every grant, oldest first. The frontend groups them by session.
pub async fn list_grants(db: &DatabaseConnection) -> Result<Vec<ToolGrant>, String> {
    let rows = tool_grant::Entity::find()
        .order_by_asc(tool_grant::Column::CreatedAt)
        .order_by_asc(tool_grant::Column::SessionId)
        .order_by_asc(tool_grant::Column::ToolName)
        .order_by_asc(tool_grant::Column::Target)
        .all(db)
        .await
        .map_err(|e| e.to_string())?;
    Ok(rows
        .into_iter()
        .map(|row| ToolGrant {
            session_id: row.session_id,
            tool_name: row.tool_name,
            target: row.target,
            created_at: row.created_at,
        })
        .collect())
}

/// Stores a grant. A grant that already exists is left as it is, so adding twice is not an error.
pub async fn add_grant(
    db: &impl sea_orm::ConnectionTrait,
    key: GrantKey,
    created_at: i64,
) -> Result<(), String> {
    tool_grant::Entity::insert(tool_grant::ActiveModel {
        session_id: Set(key.session_id),
        tool_name: Set(key.tool_name),
        target: Set(key.target),
        created_at: Set(created_at),
    })
    .on_conflict(
        OnConflict::columns([
            tool_grant::Column::SessionId,
            tool_grant::Column::ToolName,
            tool_grant::Column::Target,
        ])
        .do_nothing()
        .to_owned(),
    )
    .exec_without_returning(db)
    .await
    .map(|_| ())
    .map_err(|e| e.to_string())
}

/// Removes a grant. A grant that does not exist is a no-op.
pub async fn remove_grant(db: &DatabaseConnection, key: GrantKey) -> Result<(), String> {
    tool_grant::Entity::delete_many()
        .filter(tool_grant::Column::SessionId.eq(key.session_id))
        .filter(tool_grant::Column::ToolName.eq(key.tool_name))
        .filter(tool_grant::Column::Target.eq(key.target))
        .exec(db)
        .await
        .map(|_| ())
        .map_err(|e| e.to_string())
}

// ─── Commands ──────────────────────────────────────────────────────

/// Every stored tool grant, across all chats and Dispatch conversations.
#[tauri::command]
pub async fn tool_grant_list_all(
    db: tauri::State<'_, DatabaseConnection>,
) -> Result<Vec<ToolGrant>, String> {
    list_grants(&db).await
}

/// Allows a tool for one conversation, optionally for one target. Adding a grant twice is not an error.
#[tauri::command]
pub async fn tool_grant_add(
    db: tauri::State<'_, DatabaseConnection>,
    session_id: String,
    tool_name: String,
    target: String,
) -> Result<(), String> {
    let key = grant_key(&session_id, &tool_name, &target)?;
    add_grant(&*db, key, now_millis()).await
}

/// Takes back a tool grant. Removing a grant that does not exist is not an error.
#[tauri::command]
pub async fn tool_grant_remove(
    db: tauri::State<'_, DatabaseConnection>,
    session_id: String,
    tool_name: String,
    target: String,
) -> Result<(), String> {
    let key = grant_key(&session_id, &tool_name, &target)?;
    remove_grant(&db, key).await
}

// ─── Tests ─────────────────────────────────────────────────────────

#[cfg(test)]
mod tests {
    use super::*;
    use crate::commands::database::{init_database, remove_session, test_support::TempDb};
    use crate::entities::chat_session;
    use sea_orm::{ActiveModelTrait, TransactionTrait};

    async fn open(name: &str) -> (TempDb, DatabaseConnection) {
        let tmp = TempDb::new(name);
        let db = init_database(&tmp.url()).await.expect("migrations apply");
        (tmp, db)
    }

    async fn insert_session(db: &DatabaseConnection, id: &str) {
        chat_session::ActiveModel {
            id: Set(id.into()),
            title: Set("t".into()),
            model_id: Set(None),
            context_chars: Set(0),
            created_at: Set(1),
            updated_at: Set(1),
            pinned: Set(false),
            settings_overrides: Set(None),
            kind: Set(chat_session::KIND_CHAT.into()),
        }
        .insert(db)
        .await
        .expect("insert session");
    }

    /// Adds a grant from raw input, as the command does, at a fixed time.
    async fn add(
        db: &DatabaseConnection,
        session: &str,
        tool: &str,
        target: &str,
    ) -> Result<(), String> {
        let key = grant_key(session, tool, target)?;
        add_grant(db, key, 5).await
    }

    async fn remove(
        db: &DatabaseConnection,
        session: &str,
        tool: &str,
        target: &str,
    ) -> Result<(), String> {
        let key = grant_key(session, tool, target)?;
        remove_grant(db, key).await
    }

    #[test]
    fn a_blank_session_or_tool_name_is_refused() {
        assert!(grant_key("", "web_fetch", "").is_err());
        assert!(grant_key("   ", "web_fetch", "").is_err());
        assert!(grant_key("s", "", "").is_err());
        assert!(grant_key("s", "\t\n", "example.com").is_err());
    }

    #[test]
    fn a_blank_target_is_the_whole_tool() {
        let key = grant_key("s", "web_fetch", "   ").expect("valid");
        assert_eq!(key.target, "");
    }

    #[test]
    fn the_target_is_trimmed_before_it_is_stored() {
        let key = grant_key(" s ", " web_fetch ", "  example.com \n").expect("valid");
        assert_eq!(key.session_id, "s");
        assert_eq!(key.tool_name, "web_fetch");
        assert_eq!(key.target, "example.com");
    }

    #[test]
    fn a_target_of_the_limit_is_accepted_and_one_more_is_refused() {
        let at_limit = "x".repeat(MAX_TARGET_CHARS);
        assert!(grant_key("s", "read_file", &at_limit).is_ok());
        // Surrounding whitespace is trimmed first, so padding does not count against the limit.
        let padded = format!("  {at_limit}  ");
        assert!(grant_key("s", "read_file", &padded).is_ok());
        let over = "x".repeat(MAX_TARGET_CHARS + 1);
        let err = grant_key("s", "read_file", &over).expect_err("too long");
        assert!(err.contains("1024"), "{err}");
    }

    #[test]
    fn a_grant_serialises_with_camel_case_keys() {
        let grant = ToolGrant {
            session_id: "s".into(),
            tool_name: "web_fetch".into(),
            target: "example.com".into(),
            created_at: 7,
        };
        let json = serde_json::to_value(&grant).expect("serialise");
        assert_eq!(json["sessionId"], "s");
        assert_eq!(json["toolName"], "web_fetch");
        assert_eq!(json["target"], "example.com");
        assert_eq!(json["createdAt"], 7);
        assert!(json.get("session_id").is_none());
    }

    #[tokio::test]
    async fn adding_a_grant_twice_stores_one_row() {
        let (_tmp, db) = open("grants-add-twice").await;
        insert_session(&db, "s").await;
        add(&db, "s", "web_fetch", "example.com")
            .await
            .expect("first add");
        add(&db, "s", "web_fetch", "example.com")
            .await
            .expect("second add is not an error");
        let all = list_grants(&db).await.expect("list");
        assert_eq!(all.len(), 1);
        assert_eq!(all[0].created_at, 5, "the first write keeps its time");
    }

    #[tokio::test]
    async fn the_same_tool_with_another_target_or_session_is_a_new_grant() {
        let (_tmp, db) = open("grants-distinct").await;
        insert_session(&db, "a").await;
        insert_session(&db, "b").await;
        add(&db, "a", "web_fetch", "example.com")
            .await
            .expect("host");
        add(&db, "a", "web_fetch", "").await.expect("whole tool");
        add(&db, "a", "web_fetch", "other.org")
            .await
            .expect("other host");
        add(&db, "b", "web_fetch", "example.com")
            .await
            .expect("other session");
        assert_eq!(list_grants(&db).await.expect("list").len(), 4);
    }

    #[tokio::test]
    async fn list_returns_every_grant_with_its_fields() {
        let (_tmp, db) = open("grants-list").await;
        insert_session(&db, "s").await;
        add(&db, "s", "write_file", "C:/notes").await.expect("add");
        add(&db, "s", "web_fetch", "").await.expect("add");
        let all = list_grants(&db).await.expect("list");
        assert_eq!(all.len(), 2);
        assert!(all.iter().any(|g| g.session_id == "s"
            && g.tool_name == "write_file"
            && g.target == "C:/notes"
            && g.created_at == 5));
        assert!(all
            .iter()
            .any(|g| g.tool_name == "web_fetch" && g.target.is_empty()));
    }

    #[tokio::test]
    async fn removing_a_grant_takes_only_that_grant() {
        let (_tmp, db) = open("grants-remove").await;
        insert_session(&db, "s").await;
        add(&db, "s", "web_fetch", "example.com")
            .await
            .expect("add");
        add(&db, "s", "web_fetch", "other.org").await.expect("add");
        remove(&db, "s", "web_fetch", "example.com")
            .await
            .expect("remove");
        let left = list_grants(&db).await.expect("list");
        assert_eq!(left.len(), 1);
        assert_eq!(left[0].target, "other.org");
    }

    #[tokio::test]
    async fn removing_a_missing_grant_is_not_an_error() {
        let (_tmp, db) = open("grants-remove-missing").await;
        insert_session(&db, "s").await;
        remove(&db, "s", "web_fetch", "nowhere.test")
            .await
            .expect("no-op");
        assert!(list_grants(&db).await.expect("list").is_empty());
    }

    #[tokio::test]
    async fn a_grant_for_a_missing_session_is_refused_by_the_foreign_key() {
        let (_tmp, db) = open("grants-no-session").await;
        assert!(add(&db, "ghost", "web_fetch", "").await.is_err());
    }

    #[tokio::test]
    async fn deleting_a_session_removes_its_grants_and_keeps_the_others() {
        let (_tmp, db) = open("grants-cascade").await;
        insert_session(&db, "gone").await;
        insert_session(&db, "kept").await;
        add(&db, "gone", "web_fetch", "example.com")
            .await
            .expect("add");
        add(&db, "gone", "write_file", "").await.expect("add");
        add(&db, "kept", "web_fetch", "example.com")
            .await
            .expect("add");

        let txn = db.begin().await.expect("begin");
        remove_session(&txn, "gone").await.expect("remove session");
        txn.commit().await.expect("commit");

        let left = list_grants(&db).await.expect("list");
        assert_eq!(left.len(), 1);
        assert_eq!(left[0].session_id, "kept");
    }

    #[tokio::test]
    async fn blank_input_is_refused_before_it_reaches_the_database() {
        let (_tmp, db) = open("grants-blank").await;
        insert_session(&db, "s").await;
        assert!(add(&db, "s", " ", "example.com").await.is_err());
        assert!(add(&db, "", "web_fetch", "example.com").await.is_err());
        assert!(list_grants(&db).await.expect("list").is_empty());
    }
}
