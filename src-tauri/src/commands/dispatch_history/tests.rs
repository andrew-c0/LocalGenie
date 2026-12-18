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
async fn say(db: &DatabaseConnection, session: &str, id: &str, role: &str, content: &str, at: i64) {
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
        .query_one_raw(statement)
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
    let expression = match_expression("AND NEAR(rust) * \"quote\" 😀 Iași 2026").expect("words");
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
    let (_task, session) = dispatch_task(&db, "Summarise the kiwi report", Some("sched-1")).await;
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
