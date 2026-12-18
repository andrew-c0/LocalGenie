//! A round trip over the whole schema, for the SeaORM 2 upgrade. Every migration runs on a fresh file, rows are
//! written through the entities, and they are read back through the entities and through the queries that use
//! window functions (`ROW_NUMBER`) and the FTS5 index (`message_search`). The FTS triggers run on the same writes.

use super::init_database;
use super::message_search::search_session_ids;
use super::reply_stats::read_reply_stat_rows;
use super::sessions::session_summaries;
use super::test_support::TempDb;
use crate::commands::dispatch::{create_task, TaskMemory};
use crate::commands::dispatch_history::search_query;
use crate::entities::{benchmark_run, chat_session, downloaded_model, message};
use crate::migrations::Migrator;
use sea_orm::{
    ActiveModelTrait, ConnectionTrait, DatabaseBackend, DatabaseConnection, EntityTrait, Set,
    Statement,
};
use sea_orm_migration::MigratorTrait;

const CHAT_ID: &str = "chat-1";
const CHAT_MODEL: &str = "model-a";
const DISPATCH_MODEL: &str = "model-b";
const ATTACHMENTS: &str = r#"[{"name":"map.png","kind":"image"}]"#;
const TOOL_CALLS: &str = r#"[{"id":"c1","name":"web_search"}]"#;
const TOOL_RECORD: &str = r#"{"ok":true}"#;

async fn count(db: &DatabaseConnection, sql: &str) -> i64 {
    let row = db
        .query_one_raw(Statement::from_string(
            DatabaseBackend::Sqlite,
            sql.to_owned(),
        ))
        .await
        .expect("count query")
        .expect("count row");
    row.try_get("", "n").expect("n")
}

fn text_message(
    id: &str,
    session: &str,
    role: &str,
    content: &str,
    at: i64,
) -> message::ActiveModel {
    message::ActiveModel {
        id: Set(id.into()),
        session_id: Set(session.into()),
        role: Set(role.into()),
        content: Set(content.into()),
        created_at: Set(at),
        kind: Set("text".into()),
        ..Default::default()
    }
}

#[tokio::test]
async fn every_migration_runs_and_rows_read_back_through_the_orm_and_the_queries() {
    let tmp = TempDb::new("orm-roundtrip");
    let db = init_database(&tmp.url()).await.expect("migrations apply");

    let recorded = count(&db, "SELECT COUNT(*) AS n FROM seaql_migrations").await;
    assert_eq!(
        recorded as usize,
        Migrator::migrations().len(),
        "every migration is recorded as applied"
    );

    // A chat with a question and an answer that carries every optional reply column.
    chat_session::ActiveModel {
        id: Set(CHAT_ID.into()),
        title: Set("Trip plans".into()),
        model_id: Set(Some(CHAT_MODEL.into())),
        context_chars: Set(0),
        created_at: Set(1_000),
        updated_at: Set(5_000),
        pinned: Set(true),
        settings_overrides: Set(Some(r#"{"temperature":0.4}"#.into())),
        kind: Set(chat_session::KIND_CHAT.into()),
    }
    .insert(&db)
    .await
    .expect("insert chat");
    text_message(
        "q-1",
        CHAT_ID,
        "user",
        "Plan a trip to needle valley",
        1_100,
    )
    .insert(&db)
    .await
    .expect("insert question");
    let mut answer = text_message(
        "a-1",
        CHAT_ID,
        "assistant",
        "Sure, start with the coast.",
        1_200,
    );
    answer.model_id = Set(Some(CHAT_MODEL.into()));
    answer.finish_reason = Set(Some("stop".into()));
    answer.time_to_first_token_ms = Set(Some(120));
    answer.total_time_ms = Set(Some(900));
    answer.token_count = Set(Some(42));
    answer.prompt_tokens = Set(Some(10));
    answer.completion_tokens = Set(Some(42));
    answer.compute = Set(Some("npu".into()));
    answer.attachments = Set(Some(ATTACHMENTS.into()));
    answer.tool_calls = Set(Some(TOOL_CALLS.into()));
    answer.tool_record = Set(Some(TOOL_RECORD.into()));
    answer.insert(&db).await.expect("insert answer");

    // A Dispatch conversation, created through the real task path, with one finding that names a model.
    let task = create_task(
        &db,
        "Sort the archive boxes",
        vec!["read".into()],
        vec![],
        None,
        TaskMemory {
            entries: vec![],
            use_memory: true,
        },
    )
    .await
    .expect("create task");
    let (task_id, dispatch_id) = (task.id.clone(), task.session_id.clone());
    let mut finding = text_message(
        "d-1",
        &dispatch_id,
        "assistant",
        "The needle is in archive box 7",
        2_000,
    );
    finding.model_id = Set(Some(DISPATCH_MODEL.into()));
    finding.time_to_first_token_ms = Set(Some(80));
    finding.total_time_ms = Set(Some(400));
    finding.token_count = Set(Some(20));
    finding.compute = Set(Some("cpu".into()));
    finding.insert(&db).await.expect("insert finding");

    downloaded_model::ActiveModel {
        name: Set(CHAT_MODEL.into()),
        precision: Set(Some("Q4_0".into())),
        context_size: Set(Some(4096)),
        param_count: Set(Some(7_000_000_000)),
        created_at: Set(1_000),
        updated_at: Set(1_000),
        repo_url: Set(Some("https://huggingface.co/example/model-a".into())),
        model_card: Set(None),
        facets: Set(Some(r#"{"task":"text-generation"}"#.into())),
        base_ram_bytes: Set(Some(4_000_000_000)),
        context_ram_bytes: Set(Some(200_000_000)),
        ram_approximate: Set(Some(false)),
    }
    .insert(&db)
    .await
    .expect("insert download");

    benchmark_run::ActiveModel {
        id: Set("run-1".into()),
        suite_id: Set(None),
        suite_name: Set("Capitals".into()),
        model_name: Set(CHAT_MODEL.into()),
        model_key: Set("model-a|npu".into()),
        compute: Set("npu".into()),
        mode: Set("sequential".into()),
        warmup_runs: Set(1),
        repetitions: Set(3),
        status: Set("done".into()),
        started_at: Set(3_000),
        finished_at: Set(Some(4_000)),
        ..Default::default()
    }
    .insert(&db)
    .await
    .expect("insert benchmark run");

    // Rows read back through the entities.
    let answer = message::Entity::find_by_id("a-1".to_owned())
        .one(&db)
        .await
        .expect("read answer")
        .expect("answer row");
    assert_eq!(answer.attachments.as_deref(), Some(ATTACHMENTS));
    assert_eq!(answer.tool_calls.as_deref(), Some(TOOL_CALLS));
    assert_eq!(answer.tool_record.as_deref(), Some(TOOL_RECORD));
    assert_eq!(answer.finish_reason.as_deref(), Some("stop"));
    assert_eq!(answer.compute.as_deref(), Some("npu"));
    assert_eq!(answer.time_to_first_token_ms, Some(120));
    assert_eq!(answer.total_time_ms, Some(900));
    assert_eq!(answer.token_count, Some(42));
    assert_eq!(answer.covers_through_id, None);

    let model = downloaded_model::Entity::find_by_id(CHAT_MODEL.to_owned())
        .one(&db)
        .await
        .expect("read download")
        .expect("download row");
    assert_eq!(model.precision.as_deref(), Some("Q4_0"));
    assert_eq!(model.base_ram_bytes, Some(4_000_000_000));
    assert_eq!(model.ram_approximate, Some(false));

    let run = benchmark_run::Entity::find_by_id("run-1".to_owned())
        .one(&db)
        .await
        .expect("read run")
        .expect("run row");
    assert_eq!(run.status, "done");
    assert_eq!(run.warmup_runs, 1);
    assert_eq!(run.finished_at, Some(4_000));

    // Window-function queries: the session summaries (pinned first) and the newest timed replies.
    let summaries = session_summaries(&db).await.expect("session summaries");
    assert_eq!(summaries.len(), 2);
    assert_eq!(
        summaries[0].session.id, CHAT_ID,
        "the pinned chat comes first"
    );
    let chat = &summaries[0];
    assert_eq!(chat.message_count, 2);
    assert!(chat.has_files);
    assert_eq!(chat.latest_reply, "Sure, start with the coast.");
    assert_eq!(chat.latest_model_id.as_deref(), Some(CHAT_MODEL));
    let dispatch = summaries
        .iter()
        .find(|s| s.session.id == dispatch_id)
        .expect("dispatch summary");
    assert_eq!(dispatch.latest_reply, "The needle is in archive box 7");
    assert_eq!(dispatch.latest_model_id.as_deref(), Some(DISPATCH_MODEL));

    let mut replies = read_reply_stat_rows(&db).await.expect("reply stats");
    replies.sort_by(|a, b| a.model_id.cmp(&b.model_id));
    assert_eq!(replies.len(), 2);
    assert_eq!(replies[0].model_id, CHAT_MODEL);
    assert!(!replies[0].is_dispatch);
    assert_eq!(replies[0].time_to_first_token_ms, Some(120));
    assert_eq!(replies[0].token_count, 42);
    assert_eq!(replies[0].compute.as_deref(), Some("npu"));
    assert_eq!(replies[1].model_id, DISPATCH_MODEL);
    assert!(replies[1].is_dispatch);
    assert_eq!(replies[1].token_count, 20);
    assert_eq!(replies[1].compute.as_deref(), Some("cpu"));

    // FTS5: the history search finds the Dispatch conversation only; the chat search finds both.
    let mut expected = vec![CHAT_ID.to_owned(), dispatch_id.clone()];
    expected.sort();
    let mut found = search_session_ids(&db, "needle")
        .await
        .expect("conversation search");
    found.sort();
    assert_eq!(found, expected);

    let hits = search_query(&db, "needle", None, 5)
        .await
        .expect("history search");
    assert_eq!(hits.len(), 1, "a chat is not a Dispatch history hit");
    assert_eq!(hits[0].session_id, dispatch_id);
    assert_eq!(hits[0].task_id, task_id);
    assert!(hits[0].snippet.contains("[needle]"), "{}", hits[0].snippet);

    // The update and delete triggers keep the FTS index in step with the messages.
    message::ActiveModel {
        id: Set("q-1".into()),
        content: Set("Plan a trip to the coast".into()),
        ..Default::default()
    }
    .update(&db)
    .await
    .expect("edit question");
    message::Entity::delete_by_id("d-1".to_owned())
        .exec(&db)
        .await
        .expect("delete finding");
    assert!(search_session_ids(&db, "needle")
        .await
        .expect("conversation search")
        .is_empty());
    assert!(search_query(&db, "needle", None, 5)
        .await
        .expect("history search")
        .is_empty());
}
