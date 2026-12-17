//! Search over earlier Dispatch conversations, for the `search_history` tool.
//!
//! `dispatch_history_search` matches the words of a query against the chat text in the FTS5 index
//! (`message_search`, migration `m20261047_000001_create_message_search`) and returns one hit per Dispatch
//! conversation, best match first. The query is user or model text, so it is never passed as FTS syntax
//! (see `match_expression`). The app runs `search_history` through this command; the native tool runner
//! refuses that tool (`tools/mod.rs`).

use sea_orm::{
    ConnectionTrait, DatabaseBackend, DatabaseConnection, QueryResult, Statement, TryGetable,
};
use serde::Serialize;

/// Hits a search returns when the caller gives no limit. It is also the most a search returns.
const DEFAULT_LIMIT: usize = 5;
const MAX_LIMIT: usize = 5;
/// A query is cut to this many characters before its words are taken.
const MAX_QUERY_CHARS: usize = 200;
/// The most words a query keeps. Each word is one quoted term, and the terms are joined with OR.
const MAX_TERMS: usize = 10;
/// The answer of a hit is cut to this many characters, the ellipsis included.
const ANSWER_CHARS: usize = 400;
const NO_WORDS: &str = "Give at least one word to search for.";

/// The best match of one Dispatch conversation.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct HistoryHit {
    pub session_id: String,
    pub task_id: String,
    /// The session title shown in the app, or the goal when the title is empty.
    pub title: String,
    /// Whether a schedule started the conversation.
    pub scheduled: bool,
    /// When the matched message was written (Unix epoch milliseconds).
    pub at: i64,
    /// A short excerpt around the match, on one line. The matched words are between `[` and `]`.
    pub snippet: String,
    /// The newest assistant text of the conversation, on one line, or null when it has none.
    pub answer: Option<String>,
}

/// Searches the Dispatch conversations except `exclude_session_id`. `limit` is 1 to 5 (default 5).
#[tauri::command]
pub async fn dispatch_history_search(
    db: tauri::State<'_, DatabaseConnection>,
    query: String,
    exclude_session_id: Option<String>,
    limit: Option<u32>,
) -> Result<Vec<HistoryHit>, String> {
    search_query(
        &db,
        &query,
        exclude_session_id.as_deref(),
        clamp_limit(limit),
    )
    .await
}

/// The search behind the command: the query's words, then the best matching message of each Dispatch
/// conversation, best first, at most `limit` conversations.
async fn search_query(
    db: &DatabaseConnection,
    query: &str,
    exclude: Option<&str>,
    limit: usize,
) -> Result<Vec<HistoryHit>, String> {
    let expression = match_expression(query)?;
    let limit_param = i64::try_from(limit).map_err(|e| e.to_string())?;
    let statement = Statement::from_sql_and_values(
        DatabaseBackend::Sqlite,
        MATCHES_SQL,
        [
            expression.into(),
            exclude.map(str::to_owned).into(),
            limit_param.into(),
        ],
    );
    let rows = db.query_all(statement).await.map_err(|e| e.to_string())?;

    let mut hits = Vec::with_capacity(rows.len());
    for row in &rows {
        let mut hit = read_hit(row)?;
        hit.answer = latest_answer(db, &hit.session_id).await?;
        hits.push(hit);
    }
    Ok(hits)
}

/// The FTS5 expression for a query. The query is user or model text, so it is never read as syntax: its
/// words (letters and digits) are taken, each quoted, and joined with OR. A query with no word is an error.
fn match_expression(query: &str) -> Result<String, String> {
    let words: Vec<String> = query
        .chars()
        .take(MAX_QUERY_CHARS)
        .collect::<String>()
        .split(|c: char| !c.is_alphanumeric())
        .filter(|word| !word.is_empty())
        .take(MAX_TERMS)
        .map(|word| format!("\"{word}\""))
        .collect();
    if words.is_empty() {
        return Err(NO_WORDS.to_owned());
    }
    Ok(words.join(" OR "))
}

/// The hits to return: the caller's limit, kept between 1 and 5. No limit means 5.
fn clamp_limit(limit: Option<u32>) -> usize {
    limit.map_or(DEFAULT_LIMIT, |n| {
        usize::try_from(n).unwrap_or(MAX_LIMIT).clamp(1, MAX_LIMIT)
    })
}

/// The best matching message of each Dispatch conversation, best conversation first, at most the
/// limit (`?3`). The database keeps one row per conversation, so the other matches are never read
/// into the app. The snippet is 30 tokens. Only chat text is indexed, and only conversations that
/// are Dispatch tasks are joined in.
///
/// The FTS auxiliary functions (`bm25`, `snippet`) may only run on the match itself, so the matches
/// are materialized first and the ranking works on that result.
const MATCHES_SQL: &str = "WITH matches AS MATERIALIZED ( \
    SELECT message_search.session_id AS session_id, \
    snippet(message_search, 0, '[', ']', '...', 30) AS snippet, \
    messages.created_at AS at, \
    chat_sessions.title AS title, \
    dispatch_tasks.id AS task_id, \
    dispatch_tasks.goal AS goal, \
    dispatch_tasks.schedule_id AS schedule_id, \
    bm25(message_search) AS score, \
    message_search.message_id AS message_id \
    FROM message_search \
    JOIN messages ON messages.id = message_search.message_id \
    JOIN chat_sessions ON chat_sessions.id = message_search.session_id \
    JOIN dispatch_tasks ON dispatch_tasks.session_id = message_search.session_id \
    WHERE message_search MATCH ?1 \
    AND (?2 IS NULL OR message_search.session_id <> ?2) \
    ), \
    ranked AS ( \
    SELECT matches.*, ROW_NUMBER() OVER ( \
        PARTITION BY session_id ORDER BY score, message_id \
    ) AS session_rank \
    FROM matches \
    ) \
    SELECT session_id, snippet, at, title, task_id, goal, schedule_id, score, message_id \
    FROM ranked WHERE session_rank = 1 \
    ORDER BY score, message_id \
    LIMIT ?3";

/// The newest assistant text of a conversation that is not blank.
const LATEST_ANSWER_SQL: &str = "SELECT content FROM messages \
    WHERE session_id = ?1 AND role = 'assistant' AND kind = 'text' AND TRIM(content) <> '' \
    ORDER BY created_at DESC, id DESC LIMIT 1";

fn read_hit(row: &QueryResult) -> Result<HistoryHit, String> {
    let title: String = read_column(row, "title")?;
    let goal: String = read_column(row, "goal")?;
    let schedule_id: Option<String> = read_column(row, "schedule_id")?;
    let snippet: String = read_column(row, "snippet")?;
    Ok(HistoryHit {
        session_id: read_column(row, "session_id")?,
        task_id: read_column(row, "task_id")?,
        title: conversation_title(&title, &goal),
        scheduled: schedule_id.is_some(),
        at: read_column(row, "at")?,
        snippet: one_line(&snippet),
        answer: None,
    })
}

async fn latest_answer(
    db: &DatabaseConnection,
    session_id: &str,
) -> Result<Option<String>, String> {
    let statement = Statement::from_sql_and_values(
        DatabaseBackend::Sqlite,
        LATEST_ANSWER_SQL,
        [session_id.into()],
    );
    let Some(row) = db.query_one(statement).await.map_err(|e| e.to_string())? else {
        return Ok(None);
    };
    let content: String = read_column(&row, "content")?;
    Ok(Some(truncate_with_ellipsis(
        &one_line(&content),
        ANSWER_CHARS,
    )))
}

fn read_column<T: TryGetable>(row: &QueryResult, name: &str) -> Result<T, String> {
    row.try_get("", name).map_err(|e| e.to_string())
}

/// The title shown in the app, or the goal when the title is blank. Both are on one line.
fn conversation_title(title: &str, goal: &str) -> String {
    let title = one_line(title);
    if title.is_empty() {
        one_line(goal)
    } else {
        title
    }
}

/// The text with every run of whitespace (newlines included) made one space.
fn one_line(text: &str) -> String {
    text.split_whitespace().collect::<Vec<_>>().join(" ")
}

/// The text cut to at most `max` characters. A cut text ends with an ellipsis, which counts in the limit.
fn truncate_with_ellipsis(text: &str, max: usize) -> String {
    if text.chars().count() <= max {
        return text.to_owned();
    }
    let mut cut: String = text.chars().take(max.saturating_sub(1)).collect();
    cut.push('…');
    cut
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::commands::database::init_database;
    use crate::commands::database::remove_session;
    use crate::commands::database::save_message_rows;
    use crate::commands::database::test_support::TempDb;
    use crate::commands::dispatch::{create_task, delete_task, TaskMemory};
    use crate::entities::{chat_session, message};
    use sea_orm::{ActiveModelTrait, Set, TransactionTrait};

    async fn open(name: &str) -> (TempDb, DatabaseConnection) {
        let tmp = TempDb::new(name);
        let db = init_database(&tmp.url()).await.expect("migrations apply");
        (tmp, db)
    }

    /// A Dispatch task with its conversation. Returns the task id and the session id.
    async fn dispatch_task(
        db: &DatabaseConnection,
        goal: &str,
        schedule: Option<&str>,
    ) -> (String, String) {
        let task = create_task(
            db,
            goal,
            vec!["read".into()],
            vec![],
            schedule.map(str::to_owned),
            TaskMemory {
                entries: vec![],
                use_memory: true,
            },
        )
        .await
        .expect("create task");
        (task.id, task.session_id)
    }

    fn message_row(
        id: &str,
        session: &str,
        role: &str,
        kind: &str,
        content: &str,
        created_at: i64,
    ) -> message::Model {
        message::Model {
            id: id.into(),
            session_id: session.into(),
            role: role.into(),
            content: content.into(),
            model_id: None,
            created_at,
            finish_reason: None,
            time_to_first_token_ms: None,
            total_time_ms: None,
            token_count: None,
            prompt_chars: None,
            attachments: None,
            prompt_tokens: None,
            completion_tokens: None,
            kind: kind.into(),
            system_type: None,
            compute: None,
            covers_through_id: None,
            tool_calls: None,
            tool_record: None,
        }
    }

    /// Saves a chat text message through the real save.
    async fn say(
        db: &DatabaseConnection,
        session: &str,
        id: &str,
        role: &str,
        content: &str,
        at: i64,
    ) {
        save_message_rows(
            db,
            session.into(),
            message_row(id, session, role, "text", content, at),
        )
        .await
        .expect("save message");
    }

    /// Number of index rows where `column` (`message_id` or `session_id`) equals `value`.
    async fn indexed_rows(db: &DatabaseConnection, column: &str, value: &str) -> i64 {
        let statement = Statement::from_sql_and_values(
            DatabaseBackend::Sqlite,
            format!("SELECT COUNT(*) AS n FROM message_search WHERE {column} = ?1"),
            [value.into()],
        );
        let row = db
            .query_one(statement)
            .await
            .expect("count rows")
            .expect("count row");
        row.try_get("", "n").expect("n")
    }

    /// A plain chat (not Dispatch) with one user message.
    async fn plain_chat(db: &DatabaseConnection, session: &str, text: &str) {
        chat_session::ActiveModel {
            id: Set(session.into()),
            title: Set("Chat".into()),
            model_id: Set(None),
            context_chars: Set(0),
            created_at: Set(1),
            updated_at: Set(1),
            pinned: Set(false),
            settings_overrides: Set(None),
            kind: Set("chat".into()),
        }
        .insert(db)
        .await
        .expect("insert chat");
        say(db, session, &format!("{session}-m1"), "user", text, 10).await;
    }

    async fn search(db: &DatabaseConnection, query: &str) -> Vec<HistoryHit> {
        search_query(db, query, None, DEFAULT_LIMIT)
            .await
            .expect("search")
    }

    #[test]
    fn match_expression_quotes_each_word_and_joins_them_with_or() {
        assert_eq!(
            match_expression("rust, speech").as_deref(),
            Ok("\"rust\" OR \"speech\"")
        );
    }

    #[test]
    fn match_expression_takes_only_letters_and_digits() {
        let expression =
            match_expression("AND NEAR(rust) * \"quote\" 😀 Iași 2026").expect("words");
        assert_eq!(
            expression,
            "\"AND\" OR \"NEAR\" OR \"rust\" OR \"quote\" OR \"Iași\" OR \"2026\""
        );
    }

    #[test]
    fn match_expression_needs_at_least_one_word() {
        for query in ["", "   ", "\"\"", "* ? 😀 ()"] {
            assert_eq!(
                match_expression(query),
                Err(NO_WORDS.to_owned()),
                "{query:?}"
            );
        }
    }

    #[test]
    fn match_expression_cuts_the_query_and_caps_the_terms() {
        let many = "word ".repeat(50);
        let expression = match_expression(&many).expect("words");
        assert_eq!(expression.matches(" OR ").count(), MAX_TERMS - 1);

        let long = "a".repeat(250);
        let cut = match_expression(&long).expect("words");
        assert_eq!(cut, format!("\"{}\"", "a".repeat(MAX_QUERY_CHARS)));
    }

    #[test]
    fn limit_defaults_to_five_and_stays_between_one_and_five() {
        assert_eq!(clamp_limit(None), 5);
        assert_eq!(clamp_limit(Some(0)), 1);
        assert_eq!(clamp_limit(Some(3)), 3);
        assert_eq!(clamp_limit(Some(50)), 5);
    }

    #[test]
    fn title_falls_back_to_the_goal_and_is_one_line() {
        assert_eq!(conversation_title("  ", "Goal  text"), "Goal text");
        assert_eq!(conversation_title("Shown\n title", "Goal"), "Shown title");
    }

    #[test]
    fn truncate_with_ellipsis_counts_the_ellipsis() {
        assert_eq!(truncate_with_ellipsis("abcdef", 6), "abcdef");
        assert_eq!(truncate_with_ellipsis("abcdef", 4), "abc…");
        assert_eq!(truncate_with_ellipsis("ășțî", 2), "ă…");
    }

    #[tokio::test]
    async fn diacritics_are_ignored_in_both_directions() {
        let (_tmp, db) = open("history-diacritics").await;
        let (_task, session) = dispatch_task(&db, "Plan the spring trip", None).await;
        say(&db, &session, "m1", "user", "Vizită la Iași în mai", 10).await;

        for query in ["Iasi", "iasi", "IASI", "Iași"] {
            let hits = search(&db, query).await;
            assert_eq!(hits.len(), 1, "{query}");
        }
        let hits = search(&db, "Iasi").await;
        assert_eq!(hits[0].snippet, "Vizită la [Iași] în mai");
    }

    #[tokio::test]
    async fn only_dispatch_conversations_are_searched() {
        let (_tmp, db) = open("history-only-dispatch").await;
        plain_chat(&db, "chat-1", "Iași is lovely in May").await;
        let (task, session) = dispatch_task(&db, "Plan the trip", None).await;
        say(&db, &session, "m1", "user", "Iași hotel prices", 10).await;

        let hits = search(&db, "Iasi").await;
        assert_eq!(hits.len(), 1);
        assert_eq!(hits[0].session_id, session);
        assert_eq!(hits[0].task_id, task);
    }

    #[tokio::test]
    async fn the_excluded_conversation_is_left_out() {
        let (_tmp, db) = open("history-exclude").await;
        let (_a, session_a) = dispatch_task(&db, "First task", None).await;
        let (_b, session_b) = dispatch_task(&db, "Second task", None).await;
        say(&db, &session_a, "a1", "user", "kiwi harvest", 10).await;
        say(&db, &session_b, "b1", "user", "kiwi prices", 20).await;

        let hits = search_query(&db, "kiwi", Some(&session_a), 5)
            .await
            .expect("search");
        assert_eq!(hits.len(), 1);
        assert_eq!(hits[0].session_id, session_b);
    }

    #[tokio::test]
    async fn one_hit_per_conversation_with_the_best_match_first() {
        let (_tmp, db) = open("history-ranking").await;
        let (_a, session_a) = dispatch_task(&db, "Rust notes for the team", None).await;
        let (_b, session_b) = dispatch_task(&db, "Second rust task", None).await;
        say(
            &db,
            &session_a,
            "a1",
            "user",
            "rust compiler notes today",
            100,
        )
        .await;
        say(&db, &session_b, "b1", "user", "the notes say rust", 200).await;
        say(&db, &session_b, "b2", "user", "rust rust rust", 300).await;

        let hits = search(&db, "rust").await;
        assert_eq!(hits.len(), 2, "one hit each");
        assert_eq!(hits[0].session_id, session_b);
        assert_eq!(hits[0].at, 300, "the best message of the conversation");
        assert_eq!(hits[1].session_id, session_a);
        assert_eq!(hits[1].at, 100);
    }

    #[tokio::test]
    async fn many_matches_in_one_conversation_do_not_crowd_out_the_others() {
        let (_tmp, db) = open("history-crowding").await;
        let (_busy, busy) = dispatch_task(&db, "Busy task", None).await;
        for n in 0..30 {
            say(&db, &busy, &format!("busy{n}"), "user", "mango", 10 + n).await;
        }
        // The strongest match of the busy conversation, written last.
        say(&db, &busy, "busy-best", "user", "mango mango mango", 60).await;
        let (_quiet, quiet) = dispatch_task(&db, "Quiet task", None).await;
        say(&db, &quiet, "quiet1", "user", "mango", 500).await;

        let hits = search_query(&db, "mango", None, 2).await.expect("search");
        let sessions: Vec<&str> = hits.iter().map(|h| h.session_id.as_str()).collect();
        assert_eq!(sessions.len(), 2);
        assert!(sessions.contains(&busy.as_str()));
        assert!(sessions.contains(&quiet.as_str()));
        let busy_hit = hits.iter().find(|h| h.session_id == busy).expect("busy");
        assert_eq!(busy_hit.at, 60, "the best match of the busy conversation");
    }

    #[tokio::test]
    async fn limit_caps_the_number_of_hits() {
        let (_tmp, db) = open("history-limit").await;
        for n in 0..6 {
            let (_task, session) = dispatch_task(&db, &format!("Task {n}"), None).await;
            say(&db, &session, &format!("m{n}"), "user", "kiwi", 10 + n).await;
        }
        assert_eq!(
            search_query(&db, "kiwi", None, 5)
                .await
                .expect("search")
                .len(),
            5
        );
        assert_eq!(
            search_query(&db, "kiwi", None, 2)
                .await
                .expect("search")
                .len(),
            2
        );
    }

    #[tokio::test]
    async fn an_edited_message_is_indexed_once_with_its_new_text() {
        let (_tmp, db) = open("history-update").await;
        let (_task, session) = dispatch_task(&db, "Editing task", None).await;
        say(&db, &session, "m1", "assistant", "the old kiwi plan", 10).await;
        say(&db, &session, "m1", "assistant", "a new mango plan", 10).await;

        assert!(search(&db, "kiwi").await.is_empty());
        assert_eq!(search(&db, "mango").await.len(), 1);
        assert_eq!(indexed_rows(&db, "message_id", "m1").await, 1);

        save_message_rows(
            &db,
            session.clone(),
            message_row("m1", &session, "assistant", "tool", "mango result", 10),
        )
        .await
        .expect("save as tool row");
        assert!(
            search(&db, "mango").await.is_empty(),
            "a tool row leaves the index"
        );
        assert_eq!(indexed_rows(&db, "message_id", "m1").await, 0);
    }

    #[tokio::test]
    async fn deleting_a_task_or_its_session_removes_the_rows() {
        let (_tmp, db) = open("history-delete").await;
        let (task_a, session_a) = dispatch_task(&db, "Delete by task", None).await;
        let (_task_b, session_b) = dispatch_task(&db, "Delete by session", None).await;
        say(&db, &session_a, "a1", "user", "kiwi one", 10).await;
        say(&db, &session_a, "a2", "assistant", "kiwi two", 20).await;
        say(&db, &session_b, "b1", "user", "kiwi three", 30).await;

        delete_task(&db, &task_a).await.expect("delete task");
        assert_eq!(indexed_rows(&db, "session_id", &session_a).await, 0);
        assert_eq!(search(&db, "kiwi").await.len(), 1);

        let txn = db.begin().await.expect("begin");
        remove_session(&txn, &session_b)
            .await
            .expect("remove session");
        txn.commit().await.expect("commit");
        assert_eq!(indexed_rows(&db, "session_id", &session_b).await, 0);
        assert!(search(&db, "kiwi").await.is_empty());
    }

    #[tokio::test]
    async fn tool_results_and_system_lines_are_not_indexed() {
        let (_tmp, db) = open("history-kinds").await;
        let (_task, session) = dispatch_task(&db, "Kinds task", None).await;
        save_message_rows(
            &db,
            session.clone(),
            message_row("t1", &session, "assistant", "tool", "zebra output", 10),
        )
        .await
        .expect("save tool row");
        save_message_rows(
            &db,
            session.clone(),
            message::Model {
                system_type: Some("model_changed".into()),
                ..message_row("s1", &session, "system", "system", "zebra model", 20)
            },
        )
        .await
        .expect("save system line");

        assert!(search(&db, "zebra").await.is_empty());
        assert_eq!(indexed_rows(&db, "session_id", &session).await, 0);
    }

    #[tokio::test]
    async fn odd_queries_do_not_error() {
        let (_tmp, db) = open("history-odd").await;
        let (_task, session) = dispatch_task(&db, "Odd queries task", None).await;
        say(&db, &session, "m1", "user", "rust speech notes", 10).await;

        for query in [
            "\"rust\"",
            "rust AND speech",
            "NEAR(rust speech)",
            "rust*",
            "rust) OR (speech",
            "a:b -rust",
            "😀 rust",
            "x\"y",
        ] {
            search_query(&db, query, None, 5)
                .await
                .unwrap_or_else(|e| panic!("{query:?} failed: {e}"));
        }
        assert_eq!(search(&db, "rust AND speech").await.len(), 1);
        assert_eq!(search(&db, "😀 rust").await.len(), 1);
    }

    #[tokio::test]
    async fn title_is_the_session_title_or_the_goal_and_scheduled_follows_the_schedule() {
        let (_tmp, db) = open("history-title").await;
        let (_task, session) =
            dispatch_task(&db, "Summarise the kiwi report", Some("sched-1")).await;
        say(&db, &session, "m1", "user", "kiwi report", 10).await;

        let hits = search(&db, "kiwi").await;
        assert_eq!(hits[0].title, "Summarise the kiwi report");
        assert!(hits[0].scheduled);

        chat_session::ActiveModel {
            id: Set(session.clone()),
            title: Set("Kiwi trip".into()),
            ..Default::default()
        }
        .update(&db)
        .await
        .expect("rename");
        assert_eq!(search(&db, "kiwi").await[0].title, "Kiwi trip");

        chat_session::ActiveModel {
            id: Set(session.clone()),
            title: Set("  ".into()),
            ..Default::default()
        }
        .update(&db)
        .await
        .expect("blank title");
        let hits = search(&db, "kiwi").await;
        assert_eq!(hits[0].title, "Summarise the kiwi report");
    }

    #[tokio::test]
    async fn answer_is_the_newest_assistant_text_on_one_line_and_cut() {
        let (_tmp, db) = open("history-answer").await;
        let (_task, session) = dispatch_task(&db, "Answer task", None).await;
        say(&db, &session, "u1", "user", "kiwi question", 10).await;
        say(&db, &session, "a1", "assistant", "first\n\n  answer", 20).await;
        say(&db, &session, "a2", "assistant", "   ", 30).await;
        say(
            &db,
            &session,
            "a3",
            "assistant",
            "latest   answer\nabout kiwi  ",
            40,
        )
        .await;

        let hits = search(&db, "kiwi").await;
        assert_eq!(hits.len(), 1);
        assert_eq!(hits[0].answer.as_deref(), Some("latest answer about kiwi"));

        let (_long, long_session) = dispatch_task(&db, "Long answer task", None).await;
        let long_text = format!("kiwi {}", "word ".repeat(200));
        say(&db, &long_session, "l1", "assistant", &long_text, 10).await;
        let long_hits = search(&db, "kiwi").await;
        let answer = long_hits
            .iter()
            .find(|hit| hit.session_id == long_session)
            .and_then(|hit| hit.answer.clone())
            .expect("answer");
        assert_eq!(answer.chars().count(), ANSWER_CHARS);
        assert!(answer.ends_with('…'));
    }

    #[tokio::test]
    async fn a_conversation_without_an_answer_has_none() {
        let (_tmp, db) = open("history-no-answer").await;
        let (_task, session) = dispatch_task(&db, "Question only", None).await;
        say(&db, &session, "u1", "user", "kiwi question", 10).await;

        let hits = search(&db, "kiwi").await;
        assert_eq!(hits[0].answer, None);
    }

    #[tokio::test]
    async fn snippet_is_one_line_with_the_match_marked() {
        let (_tmp, db) = open("history-snippet").await;
        let (_task, session) = dispatch_task(&db, "Snippet task", None).await;
        say(
            &db,
            &session,
            "m1",
            "user",
            "line one\nthe kiwi\nline three",
            10,
        )
        .await;

        let hits = search(&db, "kiwi").await;
        assert_eq!(hits[0].snippet, "line one the [kiwi] line three");
        assert!(!hits[0].snippet.contains('\n'));
    }

    #[tokio::test]
    async fn a_query_with_no_word_is_an_error_and_no_match_is_empty() {
        let (_tmp, db) = open("history-empty").await;
        assert_eq!(
            search_query(&db, "??", None, 5).await,
            Err(NO_WORDS.to_owned())
        );
        assert!(search(&db, "nothing here").await.is_empty());
    }
}
