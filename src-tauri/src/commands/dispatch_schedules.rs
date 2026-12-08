//! Dispatch schedules. A schedule is a recurring Dispatch conversation. The frontend runs the timer and
//! starts each run; Rust only stores the schedule, checks what the user sends and records the last run.
//! `recurrence` is a JSON object the frontend reads, stored exactly as it was sent.

use std::collections::HashSet;

use sea_orm::{
    ActiveModelTrait, DatabaseConnection, EntityTrait, QueryOrder, Set, TransactionTrait,
};
use serde::{Deserialize, Serialize};

use super::database::now_millis;
use super::tools::delete_watch_scope;
use crate::entities::dispatch_schedule;

/// Most schedules the user can keep.
pub const MAX_SCHEDULES: usize = 20;
/// Longest schedule name, in characters.
pub const MAX_NAME_CHARS: usize = 60;
/// Longest schedule goal (what each run asks Dispatch to do), in characters.
pub const MAX_GOAL_CHARS: usize = 4000;
/// Longest recurrence JSON text, in characters.
pub const MAX_RECURRENCE_CHARS: usize = 500;
/// Most skills one schedule can attach.
pub const MAX_SKILLS_PER_SCHEDULE: usize = 8;
/// Longest outcome text recorded for a run, in characters.
pub const MAX_OUTCOME_CHARS: usize = 300;

// ─── Types ─────────────────────────────────────────────────────────

/// A schedule as the frontend sees it.
#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DispatchSchedule {
    pub id: String,
    pub name: String,
    pub goal: String,
    pub recurrence: String,
    pub skill_ids: Vec<String>,
    pub model_id: Option<String>,
    pub enabled: bool,
    pub same_conversation: bool,
    pub use_history: bool,
    pub use_memory: bool,
    pub next_run_at: Option<i64>,
    pub last_run_at: Option<i64>,
    pub last_task_id: Option<String>,
    pub last_outcome: Option<String>,
    pub created_at: i64,
    pub updated_at: i64,
}

/// The fields the user sends to create or update a schedule. No `id` creates a schedule.
#[derive(Debug, Clone, PartialEq, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DispatchScheduleInput {
    pub id: Option<String>,
    pub name: String,
    pub goal: String,
    pub recurrence: String,
    pub skill_ids: Vec<String>,
    pub model_id: Option<String>,
    pub enabled: bool,
    /// Missing reads as false, so a save from an older frontend starts a new conversation per run.
    #[serde(default)]
    pub same_conversation: bool,
    /// Missing reads as false. Stored as false unless `same_conversation` is also true.
    #[serde(default)]
    pub use_history: bool,
    /// Missing reads as true, so a save from an older frontend keeps the runs on Dispatch memory.
    #[serde(default = "default_use_memory")]
    pub use_memory: bool,
    pub next_run_at: Option<i64>,
}

/// The default for a save that leaves `useMemory` out: memory is on.
fn default_use_memory() -> bool {
    true
}

/// What the frontend records after a run starts. The run fields of a schedule are set only here.
#[derive(Debug, Clone, PartialEq)]
pub struct ScheduleRun {
    pub last_run_at: i64,
    pub next_run_at: Option<i64>,
    pub last_task_id: Option<String>,
    pub outcome: String,
}

// ─── Pure rules ────────────────────────────────────────────────────

/// The name without its surrounding spaces. A name is 1 to `MAX_NAME_CHARS` characters.
fn validate_name(name: &str) -> Result<String, String> {
    let name = name.trim();
    if name.is_empty() {
        return Err("A schedule needs a name.".to_owned());
    }
    if name.chars().count() > MAX_NAME_CHARS {
        return Err(format!(
            "A schedule name can be at most {MAX_NAME_CHARS} characters."
        ));
    }
    Ok(name.to_owned())
}

/// The goal without its surrounding spaces. A goal is 1 to `MAX_GOAL_CHARS` characters.
fn validate_goal(goal: &str) -> Result<String, String> {
    let goal = goal.trim();
    if goal.is_empty() {
        return Err("A schedule needs a goal (what Dispatch should do).".to_owned());
    }
    if goal.chars().count() > MAX_GOAL_CHARS {
        return Err(format!(
            "A schedule's goal can be at most {MAX_GOAL_CHARS} characters."
        ));
    }
    Ok(goal.to_owned())
}

/// The recurrence must be a JSON object of at most `MAX_RECURRENCE_CHARS` characters.
fn validate_recurrence(recurrence: &str) -> Result<(), String> {
    if recurrence.chars().count() > MAX_RECURRENCE_CHARS {
        return Err(format!(
            "A schedule's recurrence can be at most {MAX_RECURRENCE_CHARS} characters."
        ));
    }
    match serde_json::from_str::<serde_json::Value>(recurrence) {
        Ok(serde_json::Value::Object(_)) => Ok(()),
        _ => Err("A schedule's recurrence must be a JSON object.".to_owned()),
    }
}

/// At most `MAX_SKILLS_PER_SCHEDULE` skill ids, none listed twice.
fn validate_skill_ids(skill_ids: &[String]) -> Result<(), String> {
    if skill_ids.len() > MAX_SKILLS_PER_SCHEDULE {
        return Err(format!(
            "A schedule can use at most {MAX_SKILLS_PER_SCHEDULE} skills."
        ));
    }
    let distinct: HashSet<&str> = skill_ids.iter().map(String::as_str).collect();
    if distinct.len() != skill_ids.len() {
        return Err("A schedule cannot list the same skill twice.".to_owned());
    }
    Ok(())
}

/// The outcome text is at most `MAX_OUTCOME_CHARS` characters.
fn validate_outcome(outcome: &str) -> Result<(), String> {
    if outcome.chars().count() > MAX_OUTCOME_CHARS {
        return Err(format!(
            "A schedule's outcome can be at most {MAX_OUTCOME_CHARS} characters."
        ));
    }
    Ok(())
}

/// The JSON text stored in `dispatch_schedules.skill_ids`.
fn skill_ids_to_json(skill_ids: &[String]) -> Result<String, String> {
    serde_json::to_string(skill_ids).map_err(|e| e.to_string())
}

/// Reads the stored skill ids. A value that is not a list of strings reads as no skills, never an error.
fn skill_ids_from_json(text: &str) -> Vec<String> {
    serde_json::from_str(text).unwrap_or_default()
}

// ─── Rows ──────────────────────────────────────────────────────────

fn schedule_from_row(row: dispatch_schedule::Model) -> DispatchSchedule {
    DispatchSchedule {
        skill_ids: skill_ids_from_json(&row.skill_ids),
        id: row.id,
        name: row.name,
        goal: row.goal,
        recurrence: row.recurrence,
        model_id: row.model_id,
        enabled: row.enabled,
        same_conversation: row.same_conversation,
        use_history: row.use_history,
        use_memory: row.use_memory,
        next_run_at: row.next_run_at,
        last_run_at: row.last_run_at,
        last_task_id: row.last_task_id,
        last_outcome: row.last_outcome,
        created_at: row.created_at,
        updated_at: row.updated_at,
    }
}

/// Every column set, so an insert or update writes the whole row.
fn active_row(row: dispatch_schedule::Model) -> dispatch_schedule::ActiveModel {
    dispatch_schedule::ActiveModel {
        id: Set(row.id),
        name: Set(row.name),
        goal: Set(row.goal),
        recurrence: Set(row.recurrence),
        skill_ids: Set(row.skill_ids),
        model_id: Set(row.model_id),
        enabled: Set(row.enabled),
        same_conversation: Set(row.same_conversation),
        use_history: Set(row.use_history),
        use_memory: Set(row.use_memory),
        next_run_at: Set(row.next_run_at),
        last_run_at: Set(row.last_run_at),
        last_task_id: Set(row.last_task_id),
        last_outcome: Set(row.last_outcome),
        created_at: Set(row.created_at),
        updated_at: Set(row.updated_at),
    }
}

// ─── Database ──────────────────────────────────────────────────────

/// Every schedule, oldest first.
pub async fn list_schedules(db: &DatabaseConnection) -> Result<Vec<DispatchSchedule>, String> {
    dispatch_schedule::Entity::find()
        .order_by_asc(dispatch_schedule::Column::CreatedAt)
        .order_by_asc(dispatch_schedule::Column::Id)
        .all(db)
        .await
        .map(|rows| rows.into_iter().map(schedule_from_row).collect())
        .map_err(|e| e.to_string())
}

/// The write a save makes: a new row, or the replacement of an existing one.
enum ScheduleWrite {
    Insert(dispatch_schedule::Model),
    Update(dispatch_schedule::Model),
}

/// Checks a save against the stored schedules and returns the row to write. It does no database work,
/// so the rules stand apart from the writes. `new_id` is used only when the input has no id. An update
/// keeps the run fields and `created_at` of the stored row.
fn plan_schedule_write(
    existing: &[dispatch_schedule::Model],
    input: DispatchScheduleInput,
    new_id: String,
    now: i64,
) -> Result<ScheduleWrite, String> {
    let name = validate_name(&input.name)?;
    let goal = validate_goal(&input.goal)?;
    validate_recurrence(&input.recurrence)?;
    validate_skill_ids(&input.skill_ids)?;
    let skill_ids = skill_ids_to_json(&input.skill_ids)?;
    // History only means something when the runs share one conversation.
    let same_conversation = input.same_conversation;
    let use_history = input.same_conversation && input.use_history;
    match input.id {
        None => {
            if existing.len() >= MAX_SCHEDULES {
                return Err(format!("You can keep up to {MAX_SCHEDULES} schedules."));
            }
            Ok(ScheduleWrite::Insert(dispatch_schedule::Model {
                id: new_id,
                name,
                goal,
                recurrence: input.recurrence,
                skill_ids,
                model_id: input.model_id,
                enabled: input.enabled,
                same_conversation,
                use_history,
                use_memory: input.use_memory,
                next_run_at: input.next_run_at,
                last_run_at: None,
                last_task_id: None,
                last_outcome: None,
                created_at: now,
                updated_at: now,
            }))
        }
        Some(id) => {
            let stored = existing
                .iter()
                .find(|r| r.id == id)
                .ok_or_else(|| "Dispatch schedule not found.".to_owned())?;
            Ok(ScheduleWrite::Update(dispatch_schedule::Model {
                id,
                name,
                goal,
                recurrence: input.recurrence,
                skill_ids,
                model_id: input.model_id,
                enabled: input.enabled,
                same_conversation,
                use_history,
                use_memory: input.use_memory,
                next_run_at: input.next_run_at,
                last_run_at: stored.last_run_at,
                last_task_id: stored.last_task_id.clone(),
                last_outcome: stored.last_outcome.clone(),
                created_at: stored.created_at,
                updated_at: now,
            }))
        }
    }
}

/// Creates a schedule when `input.id` is None, otherwise updates that schedule. The checks and the write
/// run in one transaction, so two saves cannot both pass the schedule limit.
pub async fn save_schedule(
    db: &DatabaseConnection,
    input: DispatchScheduleInput,
) -> Result<DispatchSchedule, String> {
    let txn = db.begin().await.map_err(|e| e.to_string())?;
    let existing = dispatch_schedule::Entity::find()
        .all(&txn)
        .await
        .map_err(|e| e.to_string())?;
    let write = plan_schedule_write(
        &existing,
        input,
        uuid::Uuid::new_v4().to_string(),
        now_millis(),
    )?;
    let row = match write {
        ScheduleWrite::Insert(row) => active_row(row).insert(&txn).await,
        ScheduleWrite::Update(row) => active_row(row).update(&txn).await,
    }
    .map_err(|e| e.to_string())?;
    txn.commit().await.map_err(|e| e.to_string())?;
    Ok(schedule_from_row(row))
}

/// Deletes a schedule and the page versions its `web_fetch` watch stored. A missing schedule is a no-op.
pub async fn delete_schedule(db: &DatabaseConnection, id: &str) -> Result<(), String> {
    let txn = db.begin().await.map_err(|e| e.to_string())?;
    dispatch_schedule::Entity::delete_by_id(id)
        .exec(&txn)
        .await
        .map_err(|e| e.to_string())?;
    delete_watch_scope(&txn, id).await?;
    txn.commit().await.map_err(|e| e.to_string())
}

/// Records a run: sets the run fields and `updated_at`, and leaves the rest of the schedule alone.
pub async fn record_schedule_run(
    db: &DatabaseConnection,
    id: &str,
    run: ScheduleRun,
) -> Result<DispatchSchedule, String> {
    validate_outcome(&run.outcome)?;
    let txn = db.begin().await.map_err(|e| e.to_string())?;
    let mut row = dispatch_schedule::Entity::find_by_id(id)
        .one(&txn)
        .await
        .map_err(|e| e.to_string())?
        .ok_or_else(|| "Dispatch schedule not found.".to_owned())?;
    row.last_run_at = Some(run.last_run_at);
    row.next_run_at = run.next_run_at;
    row.last_task_id = run.last_task_id;
    row.last_outcome = Some(run.outcome);
    row.updated_at = now_millis();
    let saved = active_row(row)
        .update(&txn)
        .await
        .map_err(|e| e.to_string())?;
    txn.commit().await.map_err(|e| e.to_string())?;
    Ok(schedule_from_row(saved))
}

// ─── Commands ──────────────────────────────────────────────────────

#[tauri::command]
pub async fn dispatch_schedule_list(
    db: tauri::State<'_, DatabaseConnection>,
) -> Result<Vec<DispatchSchedule>, String> {
    list_schedules(&db).await
}

#[tauri::command]
pub async fn dispatch_schedule_save(
    db: tauri::State<'_, DatabaseConnection>,
    schedule: DispatchScheduleInput,
) -> Result<DispatchSchedule, String> {
    save_schedule(&db, schedule).await
}

#[tauri::command]
pub async fn dispatch_schedule_delete(
    db: tauri::State<'_, DatabaseConnection>,
    id: String,
) -> Result<(), String> {
    delete_schedule(&db, &id).await
}

#[tauri::command]
pub async fn dispatch_schedule_record_run(
    db: tauri::State<'_, DatabaseConnection>,
    id: String,
    last_run_at: i64,
    next_run_at: Option<i64>,
    last_task_id: Option<String>,
    outcome: String,
) -> Result<DispatchSchedule, String> {
    let run = ScheduleRun {
        last_run_at,
        next_run_at,
        last_task_id,
        outcome,
    };
    record_schedule_run(&db, &id, run).await
}

// ─── Tests ─────────────────────────────────────────────────────────

#[cfg(test)]
mod tests {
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
}
