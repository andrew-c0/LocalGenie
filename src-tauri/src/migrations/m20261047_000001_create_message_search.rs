use sea_orm_migration::prelude::*;

#[derive(DeriveMigrationName)]
pub struct Migration;

/// Full-text index over chat text, for the search over earlier Dispatch conversations (see
/// `commands/dispatch_history`). `message_search` is an FTS5 table with one row per chat message: a message
/// whose `role` is `user` or `assistant` and whose `kind` is `text`. Tool results and system lines are not
/// indexed. `message_id` and `session_id` are stored but not indexed; the text is matched with `MATCH`.
///
/// Three triggers on `messages` keep the index current, and the existing chat rows are copied in here.
/// Saves must upsert (`ON CONFLICT (id) DO UPDATE`, as `save_message` does): an upsert fires the update
/// trigger, which replaces the row, so a re-saved message is never indexed twice. `INSERT OR REPLACE`
/// does not fire the delete trigger (recursive triggers are off), so it would index the message twice.
/// The delete trigger scans the index for the message (`message_id` is not indexed), which is fine for a
/// local history but costs time per deleted message.
///
/// A later migration that rebuilds `messages` (copy and rename) must recreate these triggers, or the
/// index goes stale.
#[async_trait::async_trait]
impl MigrationTrait for Migration {
    async fn up(&self, manager: &SchemaManager) -> Result<(), DbErr> {
        let db = manager.get_connection();
        db.execute_unprepared(
            "CREATE VIRTUAL TABLE message_search USING fts5(\
                content, \
                message_id UNINDEXED, \
                session_id UNINDEXED, \
                tokenize = 'unicode61 remove_diacritics 2'\
            )",
        )
        .await?;
        db.execute_unprepared(
            "INSERT INTO message_search (content, message_id, session_id) \
             SELECT content, id, session_id FROM messages \
             WHERE role IN ('user', 'assistant') AND kind = 'text'",
        )
        .await?;
        db.execute_unprepared(
            "CREATE TRIGGER message_search_insert AFTER INSERT ON messages \
             WHEN new.role IN ('user', 'assistant') AND new.kind = 'text' \
             BEGIN \
                 INSERT INTO message_search (content, message_id, session_id) \
                 VALUES (new.content, new.id, new.session_id); \
             END",
        )
        .await?;
        db.execute_unprepared(
            "CREATE TRIGGER message_search_update AFTER UPDATE ON messages \
             BEGIN \
                 DELETE FROM message_search WHERE message_id = old.id; \
                 INSERT INTO message_search (content, message_id, session_id) \
                 SELECT new.content, new.id, new.session_id \
                 WHERE new.role IN ('user', 'assistant') AND new.kind = 'text'; \
             END",
        )
        .await?;
        db.execute_unprepared(
            "CREATE TRIGGER message_search_delete AFTER DELETE ON messages \
             BEGIN \
                 DELETE FROM message_search WHERE message_id = old.id; \
             END",
        )
        .await?;
        Ok(())
    }

    async fn down(&self, manager: &SchemaManager) -> Result<(), DbErr> {
        let db = manager.get_connection();
        db.execute_unprepared("DROP TRIGGER IF EXISTS message_search_delete")
            .await?;
        db.execute_unprepared("DROP TRIGGER IF EXISTS message_search_update")
            .await?;
        db.execute_unprepared("DROP TRIGGER IF EXISTS message_search_insert")
            .await?;
        db.execute_unprepared("DROP TABLE IF EXISTS message_search")
            .await?;
        Ok(())
    }
}
