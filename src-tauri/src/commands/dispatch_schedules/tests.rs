use super::*;
use crate::commands::database::init_database;
use crate::commands::database::test_support::TempDb;
use sea_orm::ConnectionTrait;

const RECURRENCE: &str = r#"{"every":"day","at":"09:00"}"#;

fn input(id: Option<&str>, name: &str, goal: &str) -> DispatchScheduleInput {
    DispatchScheduleInput {
        id: id.map(str::to_owned),
        name: name.into(),
        goal: goal.into(),
        recurrence: RECURRENCE.into(),
        skill_ids: vec![],
        model_id: None,
        enabled: true,
        same_conversation: false,
        use_history: false,
        use_memory: true,
        next_run_at: Some(1_000),
    }
}

/// A JSON object of exactly `chars` characters.
fn object_of_len(chars: usize) -> String {
    let overhead = r#"{"x":""}"#.len();
    format!("{{\"x\":\"{}\"}}", "a".repeat(chars - overhead))
}

async fn open(name: &str) -> (TempDb, DatabaseConnection) {
    let tmp = TempDb::new(name);
    let db = init_database(&tmp.url()).await.expect("migrations apply");
    (tmp, db)
}

fn run(last_run_at: i64, outcome: &str) -> ScheduleRun {
    ScheduleRun {
        last_run_at,
        next_run_at: Some(last_run_at + 86_400_000),
        last_task_id: Some("task-1".into()),
        outcome: outcome.into(),
    }
}

#[test]
fn name_is_trimmed_and_limited_to_sixty_characters() {
    assert_eq!(
        validate_name("  Morning mail \n").as_deref(),
        Ok("Morning mail")
    );
    assert!(validate_name("   ").is_err());
    assert_eq!(validate_name(&"a".repeat(60)), Ok("a".repeat(60)));
    assert!(validate_name(&"a".repeat(61)).is_err());
    // Characters, not bytes: 60 accented letters are 120 bytes and still fit.
    assert_eq!(validate_name(&"é".repeat(60)), Ok("é".repeat(60)));
    assert!(validate_name(&"é".repeat(61)).is_err());
}

#[test]
fn goal_is_trimmed_and_limited_to_4000_characters() {
    assert_eq!(
        validate_goal(" Summarise the inbox. ").as_deref(),
        Ok("Summarise the inbox.")
    );
    assert!(validate_goal("  ").is_err());
    assert_eq!(validate_goal(&"g".repeat(4000)), Ok("g".repeat(4000)));
    assert!(validate_goal(&"g".repeat(4001)).is_err());
    assert_eq!(validate_goal(&"é".repeat(4000)), Ok("é".repeat(4000)));
    assert!(validate_goal(&"é".repeat(4001)).is_err());
}

#[test]
fn recurrence_must_be_a_json_object_of_at_most_500_characters() {
    assert!(validate_recurrence(RECURRENCE).is_ok());
    assert!(validate_recurrence(&object_of_len(500)).is_ok());
    assert!(validate_recurrence(&object_of_len(501)).is_err());
    assert!(validate_recurrence("[1,2]").is_err());
    assert!(validate_recurrence("\"daily\"").is_err());
    assert!(validate_recurrence("42").is_err());
    assert!(validate_recurrence("not json").is_err());
    assert!(validate_recurrence("").is_err());
}

#[test]
fn a_schedule_uses_at_most_eight_distinct_skills() {
    let eight: Vec<String> = (0..8).map(|i| format!("skill-{i}")).collect();
    assert!(validate_skill_ids(&eight).is_ok());
    assert!(validate_skill_ids(&[]).is_ok());
    let mut nine = eight.clone();
    nine.push("skill-8".into());
    assert_eq!(
        validate_skill_ids(&nine),
        Err("A schedule can use at most 8 skills.".to_owned())
    );
    let twice = vec!["skill-1".to_owned(), "skill-1".to_owned()];
    assert!(validate_skill_ids(&twice).is_err());
}

#[test]
fn outcome_is_limited_to_300_characters() {
    assert!(validate_outcome("").is_ok());
    assert!(validate_outcome(&"o".repeat(300)).is_ok());
    assert!(validate_outcome(&"o".repeat(301)).is_err());
}

#[test]
fn skill_ids_read_back_from_json_and_bad_text_reads_as_none() {
    let ids = vec!["a".to_owned(), "b".to_owned()];
    let text = skill_ids_to_json(&ids).expect("serialize");
    assert_eq!(text, r#"["a","b"]"#);
    assert_eq!(skill_ids_from_json(&text), ids);
    assert_eq!(skill_ids_from_json("not json"), Vec::<String>::new());
    assert_eq!(skill_ids_from_json(r#"{"a":1}"#), Vec::<String>::new());
    assert_eq!(skill_ids_from_json(r#"[1, 2]"#), Vec::<String>::new());
}

#[test]
fn the_schedule_serializes_with_camel_case_keys() {
    let schedule = DispatchSchedule {
        id: "s1".into(),
        name: "Mail".into(),
        goal: "Read mail".into(),
        recurrence: RECURRENCE.into(),
        skill_ids: vec!["k1".into()],
        model_id: None,
        enabled: true,
        same_conversation: true,
        use_history: false,
        use_memory: false,
        next_run_at: Some(5),
        last_run_at: None,
        last_task_id: None,
        last_outcome: Some("done".into()),
        created_at: 1,
        updated_at: 2,
    };
    let json = serde_json::to_value(&schedule).expect("serialize");
    assert_eq!(json["skillIds"], serde_json::json!(["k1"]));
    assert_eq!(json["lastOutcome"], "done");
    assert_eq!(json["nextRunAt"], 5);
    assert_eq!(json["sameConversation"], true);
    assert_eq!(json["useHistory"], false);
    assert_eq!(json["useMemory"], false);
    assert!(json.get("skill_ids").is_none());
    assert!(json.get("same_conversation").is_none());
}

#[tokio::test]
async fn create_update_list_and_delete_round_trip() {
    let (_tmp, db) = open("schedules-round-trip").await;
    let created = save_schedule(&db, input(None, "  Morning mail ", "Summarise the inbox."))
        .await
        .expect("create");
    assert_eq!(created.name, "Morning mail");
    assert_eq!(created.goal, "Summarise the inbox.");
    assert_eq!(created.recurrence, RECURRENCE);
    assert_eq!(created.next_run_at, Some(1_000));
    assert_eq!(created.last_run_at, None);
    assert_eq!(created.created_at, created.updated_at);

    let renamed = save_schedule(
        &db,
        DispatchScheduleInput {
            enabled: false,
            skill_ids: vec!["k1".into()],
            model_id: Some("org/model".into()),
            ..input(Some(&created.id), "Mail", "Summarise the inbox. Reply.")
        },
    )
    .await
    .expect("update");
    assert_eq!(renamed.id, created.id);
    assert_eq!(renamed.name, "Mail");
    assert!(!renamed.enabled);
    assert_eq!(renamed.skill_ids, vec!["k1".to_owned()]);
    assert_eq!(renamed.model_id.as_deref(), Some("org/model"));
    assert_eq!(renamed.created_at, created.created_at);
    assert!(renamed.updated_at >= created.updated_at);
    assert_eq!(list_schedules(&db).await, Ok(vec![renamed.clone()]));

    delete_schedule(&db, &created.id).await.expect("delete");
    assert!(list_schedules(&db).await.expect("list").is_empty());
    delete_schedule(&db, &created.id)
        .await
        .expect("a missing schedule is a no-op");
}

#[tokio::test]
async fn update_keeps_the_run_fields() {
    let (_tmp, db) = open("schedules-keep-run").await;
    let created = save_schedule(&db, input(None, "Mail", "Read mail"))
        .await
        .expect("create");
    let ran = record_schedule_run(&db, &created.id, run(5_000, "Sent two replies."))
        .await
        .expect("record run");

    let saved = save_schedule(&db, input(Some(&created.id), "Mail 2", "Read mail again"))
        .await
        .expect("update");
    assert_eq!(saved.last_run_at, Some(5_000));
    assert_eq!(saved.last_task_id.as_deref(), Some("task-1"));
    assert_eq!(saved.last_outcome.as_deref(), Some("Sent two replies."));
    assert_eq!(saved.created_at, ran.created_at);
    assert_eq!(saved.name, "Mail 2");
}

#[tokio::test]
async fn reuse_flags_round_trip_and_history_needs_the_same_conversation() {
    let (_tmp, db) = open("schedules-reuse").await;
    let both = DispatchScheduleInput {
        same_conversation: true,
        use_history: true,
        ..input(None, "Mail", "Read mail")
    };
    let created = save_schedule(&db, both).await.expect("create");
    assert!(created.same_conversation);
    assert!(created.use_history);

    let same_only = DispatchScheduleInput {
        same_conversation: true,
        use_history: false,
        ..input(Some(&created.id), "Mail", "Read mail")
    };
    let saved = save_schedule(&db, same_only).await.expect("update");
    assert!(saved.same_conversation);
    assert!(!saved.use_history);

    // History without the shared conversation is stored as off.
    let history_only = DispatchScheduleInput {
        same_conversation: false,
        use_history: true,
        ..input(Some(&created.id), "Mail", "Read mail")
    };
    let saved = save_schedule(&db, history_only).await.expect("update");
    assert!(!saved.same_conversation);
    assert!(!saved.use_history);
    assert_eq!(list_schedules(&db).await.expect("list"), vec![saved]);
}

#[test]
fn reuse_flags_read_as_false_when_a_save_leaves_them_out() {
    let text =
        r#"{"name":"Mail","goal":"Read mail","recurrence":"{}","skillIds":[],"enabled":true}"#;
    let read: DispatchScheduleInput = serde_json::from_str(text).expect("older save");
    assert!(!read.same_conversation);
    assert!(!read.use_history);
}

#[test]
fn use_memory_reads_as_true_when_a_save_leaves_it_out() {
    let text =
        r#"{"name":"Mail","goal":"Read mail","recurrence":"{}","skillIds":[],"enabled":true}"#;
    let read: DispatchScheduleInput = serde_json::from_str(text).expect("older save");
    assert!(read.use_memory, "a save without useMemory keeps memory on");
    let off: DispatchScheduleInput = serde_json::from_str(
        r#"{"name":"Mail","goal":"Read mail","recurrence":"{}","skillIds":[],"enabled":true,"useMemory":false}"#,
    )
    .expect("save with memory off");
    assert!(!off.use_memory);
}

#[tokio::test]
async fn use_memory_round_trips_through_save_and_update() {
    let (_tmp, db) = open("schedules-use-memory").await;
    let created = save_schedule(
        &db,
        DispatchScheduleInput {
            use_memory: false,
            ..input(None, "Mail", "Read mail")
        },
    )
    .await
    .expect("create");
    assert!(!created.use_memory);

    let saved = save_schedule(&db, input(Some(&created.id), "Mail", "Read mail"))
        .await
        .expect("update");
    assert!(saved.use_memory, "the input's flag is stored on update");
    assert_eq!(list_schedules(&db).await.expect("list"), vec![saved]);
}

#[tokio::test]
async fn schedules_saved_before_the_memory_migration_read_memory_on() {
    let (_tmp, db) = open("schedules-memory-old").await;
    db.execute_unprepared(
        "INSERT INTO dispatch_schedules (id, name, goal, recurrence, enabled, created_at, updated_at) \
             VALUES ('sch1', 'Daily', 'goal', '{}', 1, 1, 1)",
    )
    .await
    .expect("insert old row");
    let listed = list_schedules(&db).await.expect("list");
    assert!(listed[0].use_memory);
}

#[tokio::test]
async fn list_is_sorted_oldest_first() {
    let (_tmp, db) = open("schedules-order").await;
    for name in ["first", "second", "third"] {
        save_schedule(&db, input(None, name, "goal"))
            .await
            .expect("create");
    }
    let listed = list_schedules(&db).await.expect("list");
    let names: Vec<&str> = listed.iter().map(|s| s.name.as_str()).collect();
    assert_eq!(names, ["first", "second", "third"]);
    assert!(listed
        .windows(2)
        .all(|pair| pair[0].created_at <= pair[1].created_at));
}

#[tokio::test]
async fn saves_are_checked_before_storage() {
    let (_tmp, db) = open("schedules-invalid").await;
    assert!(save_schedule(&db, input(None, " ", "goal")).await.is_err());
    assert!(save_schedule(&db, input(None, "Name", " ")).await.is_err());
    let bad_recurrence = DispatchScheduleInput {
        recurrence: "[]".into(),
        ..input(None, "Name", "goal")
    };
    assert_eq!(
        save_schedule(&db, bad_recurrence).await,
        Err("A schedule's recurrence must be a JSON object.".to_owned())
    );
    let too_many_skills = DispatchScheduleInput {
        skill_ids: (0..9).map(|i| format!("s{i}")).collect(),
        ..input(None, "Name", "goal")
    };
    assert!(save_schedule(&db, too_many_skills).await.is_err());
    assert!(list_schedules(&db).await.expect("list").is_empty());
}

#[tokio::test]
async fn the_list_keeps_at_most_twenty_schedules() {
    let (_tmp, db) = open("schedules-limit").await;
    for i in 0..MAX_SCHEDULES {
        save_schedule(&db, input(None, &format!("schedule {i}"), "goal"))
            .await
            .expect("within the limit");
    }
    let refused = save_schedule(&db, input(None, "one more", "goal")).await;
    assert_eq!(refused, Err("You can keep up to 20 schedules.".to_owned()));
    let existing = list_schedules(&db).await.expect("list");
    assert_eq!(existing.len(), MAX_SCHEDULES);
    // Editing an existing schedule is not blocked by the limit.
    save_schedule(&db, input(Some(&existing[0].id), "renamed", "goal"))
        .await
        .expect("update at the limit");
}

#[tokio::test]
async fn updating_a_missing_schedule_is_an_error() {
    let (_tmp, db) = open("schedules-missing").await;
    let result = save_schedule(&db, input(Some("nope"), "Name", "goal")).await;
    assert_eq!(result, Err("Dispatch schedule not found.".to_owned()));
}

#[tokio::test]
async fn record_run_sets_only_the_run_fields() {
    let (_tmp, db) = open("schedules-record").await;
    let created = save_schedule(&db, input(None, "Mail", "Read mail"))
        .await
        .expect("create");

    let recorded = record_schedule_run(&db, &created.id, run(7_000, "All good."))
        .await
        .expect("record run");
    assert_eq!(recorded.last_run_at, Some(7_000));
    assert_eq!(recorded.next_run_at, Some(7_000 + 86_400_000));
    assert_eq!(recorded.last_task_id.as_deref(), Some("task-1"));
    assert_eq!(recorded.last_outcome.as_deref(), Some("All good."));
    assert_eq!(recorded.name, "Mail");
    assert_eq!(recorded.goal, "Read mail");
    assert_eq!(recorded.recurrence, RECURRENCE);
    assert_eq!(recorded.created_at, created.created_at);
    assert!(recorded.updated_at >= created.updated_at);

    let cleared = record_schedule_run(
        &db,
        &created.id,
        ScheduleRun {
            last_run_at: 8_000,
            next_run_at: None,
            last_task_id: None,
            outcome: String::new(),
        },
    )
    .await
    .expect("record a run with nothing next");
    assert_eq!(cleared.next_run_at, None);
    assert_eq!(cleared.last_task_id, None);
}

#[tokio::test]
async fn record_run_refuses_a_missing_schedule_and_a_long_outcome() {
    let (_tmp, db) = open("schedules-record-errors").await;
    assert_eq!(
        record_schedule_run(&db, "nope", run(1, "ok")).await,
        Err("Dispatch schedule not found.".to_owned())
    );
    let created = save_schedule(&db, input(None, "Mail", "Read mail"))
        .await
        .expect("create");
    let long = ScheduleRun {
        outcome: "o".repeat(301),
        ..run(1, "")
    };
    assert!(record_schedule_run(&db, &created.id, long).await.is_err());
    let stored = list_schedules(&db).await.expect("list");
    assert_eq!(stored[0].last_run_at, None);
}

#[tokio::test]
async fn bad_stored_skill_ids_read_as_no_skills() {
    let (_tmp, db) = open("schedules-bad-skills").await;
    for (id, skill_ids) in [("bad-text", "not json"), ("bad-shape", r#"{"a":1}"#)] {
        dispatch_schedule::ActiveModel {
            id: Set(id.into()),
            name: Set("Raw".into()),
            goal: Set("goal".into()),
            recurrence: Set(RECURRENCE.into()),
            skill_ids: Set(skill_ids.into()),
            model_id: Set(None),
            enabled: Set(true),
            same_conversation: Set(false),
            use_history: Set(false),
            use_memory: Set(true),
            next_run_at: Set(None),
            last_run_at: Set(None),
            last_task_id: Set(None),
            last_outcome: Set(None),
            created_at: Set(1),
            updated_at: Set(1),
        }
        .insert(&db)
        .await
        .expect("insert raw row");
    }
    let listed = list_schedules(&db).await.expect("list");
    assert_eq!(listed.len(), 2);
    assert!(listed.iter().all(|s| s.skill_ids.is_empty()));
}
