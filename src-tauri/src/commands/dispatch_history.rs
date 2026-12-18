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
pub(in crate::commands) async fn search_query(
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
    let rows = db
        .query_all_raw(statement)
        .await
        .map_err(|e| e.to_string())?;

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
    let Some(row) = db
        .query_one_raw(statement)
        .await
        .map_err(|e| e.to_string())?
    else {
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
mod tests;
