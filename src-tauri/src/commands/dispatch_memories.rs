//! Dispatch memory. A memory is a short note about the user that Dispatch keeps and sends with each task
//! that uses memory. The user adds and edits memories. Dispatch can suggest one; the user accepts it by
//! saving it (which makes it active) or rejects it by deleting it. A task keeps a snapshot of the active
//! memory it was created or patched with (`dispatch_tasks.memory`, see `commands/dispatch`), so later
//! edits here do not change a running conversation.

use std::str::FromStr;

use sea_orm::{
    ActiveModelTrait, DatabaseConnection, EntityTrait, QueryOrder, Set, TransactionTrait,
};
use serde::{Deserialize, Serialize};

use super::database::now_millis;
use crate::entities::dispatch_memory;

/// Longest memory, in characters, after its whitespace is collapsed.
pub const MAX_MEMORY_CHARS: usize = 200;
/// Most active memories the user can keep.
pub const MAX_ACTIVE_MEMORIES: usize = 50;
/// Most characters the active memories can hold in total.
pub const MAX_ACTIVE_MEMORY_CHARS: usize = 2000;
/// Most suggestions that can wait for review at once.
pub const MAX_SUGGESTIONS: usize = 30;

const MEMORY_FULL: &str = "Memory is full. Delete or shorten an entry first.";
const SUGGESTIONS_FULL: &str = "Too many suggestions are waiting. Review them first.";
const DUPLICATE: &str = "That is already in memory.";
const NOT_FOUND: &str = "Dispatch memory not found.";

// ─── Types ─────────────────────────────────────────────────────────

/// Whether a memory is in use or waiting for the user to review. Stored and sent as its lowercase name.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum MemoryStatus {
    Active,
    Suggested,
}

impl MemoryStatus {
    pub fn as_str(self) -> &'static str {
        match self {
            Self::Active => "active",
            Self::Suggested => "suggested",
        }
    }
}

impl FromStr for MemoryStatus {
    type Err = String;

    fn from_str(text: &str) -> Result<Self, Self::Err> {
        match text {
            "active" => Ok(Self::Active),
            "suggested" => Ok(Self::Suggested),
            other => Err(format!("unknown Dispatch memory status: {other}")),
        }
    }
}

/// A memory as the frontend sees it.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DispatchMemory {
    pub id: String,
    pub content: String,
    pub status: MemoryStatus,
    /// The task that suggested the memory, or none for one the user wrote.
    pub source_task_id: Option<String>,
    pub created_at: i64,
    pub updated_at: i64,
}

/// The fields the user sends to add or edit a memory. No `id` adds one; an `id` of a suggestion accepts it.
#[derive(Debug, Clone, PartialEq, Eq, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DispatchMemoryInput {
    pub id: Option<String>,
    pub content: String,
}

// ─── Pure rules ────────────────────────────────────────────────────

/// Newlines and runs of whitespace become one space, and the ends are trimmed.
fn collapse_whitespace(text: &str) -> String {
    text.split_whitespace().collect::<Vec<_>>().join(" ")
}

/// The text as stored: collapsed by `collapse_whitespace`. It is 1 to `MAX_MEMORY_CHARS` characters.
pub fn normalize_content(text: &str) -> Result<String, String> {
    let content = collapse_whitespace(text);
    if content.is_empty() {
        return Err("A memory needs some text.".to_owned());
    }
    if content.chars().count() > MAX_MEMORY_CHARS {
        return Err(format!(
            "A memory can be at most {MAX_MEMORY_CHARS} characters."
        ));
    }
    Ok(content)
}

/// The form two memories are compared in: collapsed and lower case, so case and spacing do not matter.
fn dedupe_key(content: &str) -> String {
    collapse_whitespace(content).to_lowercase()
}

fn is_status(row: &dispatch_memory::Model, status: MemoryStatus) -> bool {
    row.status == status.as_str()
}

fn find_row<'a>(
    existing: &'a [dispatch_memory::Model],
    id: &str,
) -> Result<&'a dispatch_memory::Model, String> {
    existing
        .iter()
        .find(|row| row.id == id)
        .ok_or_else(|| NOT_FOUND.to_owned())
}

/// Refuses `content` when another active memory has the same text. `others` are the active memories
/// except the one being saved.
fn ensure_not_duplicate(others: &[&dispatch_memory::Model], content: &str) -> Result<(), String> {
    let key = dedupe_key(content);
    if others.iter().any(|row| dedupe_key(&row.content) == key) {
        return Err(DUPLICATE.to_owned());
    }
    Ok(())
}

/// Refuses `content` when the active memories would pass the count or the total character limit. `others`
/// are the active memories except the one being saved, so an edit is counted once.
fn ensure_within_limits(others: &[&dispatch_memory::Model], content: &str) -> Result<(), String> {
    let used: usize = others.iter().map(|row| row.content.chars().count()).sum();
    let total = used + content.chars().count();
    if others.len() >= MAX_ACTIVE_MEMORIES || total > MAX_ACTIVE_MEMORY_CHARS {
        return Err(MEMORY_FULL.to_owned());
    }
    Ok(())
}

/// The trimmed source task id. A blank id reads as none.
fn source_or_none(source_task_id: Option<String>) -> Option<String> {
    source_task_id
        .map(|id| id.trim().to_owned())
        .filter(|id| !id.is_empty())
}

// ─── Rows ──────────────────────────────────────────────────────────

fn memory_from_row(row: dispatch_memory::Model) -> Result<DispatchMemory, String> {
    Ok(DispatchMemory {
        status: row.status.parse()?,
        id: row.id,
        content: row.content,
        source_task_id: row.source_task_id,
        created_at: row.created_at,
        updated_at: row.updated_at,
    })
}

/// Every column set, so an insert or update writes the whole row.
fn active_row(row: dispatch_memory::Model) -> dispatch_memory::ActiveModel {
    dispatch_memory::ActiveModel {
        id: Set(row.id),
        content: Set(row.content),
        status: Set(row.status),
        source_task_id: Set(row.source_task_id),
        created_at: Set(row.created_at),
        updated_at: Set(row.updated_at),
    }
}

// ─── Database ──────────────────────────────────────────────────────

/// Every memory, oldest first. Suggestions are included; the frontend tells them apart by `status`.
pub async fn list_memories(db: &DatabaseConnection) -> Result<Vec<DispatchMemory>, String> {
    dispatch_memory::Entity::find()
        .order_by_asc(dispatch_memory::Column::CreatedAt)
        .order_by_asc(dispatch_memory::Column::Id)
        .all(db)
        .await
        .map_err(|e| e.to_string())?
        .into_iter()
        .map(memory_from_row)
        .collect()
}

/// The write a save makes: a new row, or the replacement of an existing one.
enum MemoryWrite {
    Insert(dispatch_memory::Model),
    Update(dispatch_memory::Model),
}

/// Checks a save against the stored memories and returns the row to write. It does no database work, so
/// the rules stand apart from the writes. `new_id` is used only when the input has no id. Saving always
/// makes the memory active, which is how a suggestion is accepted. The stored source and creation time are
/// kept for an existing memory.
fn plan_save(
    existing: &[dispatch_memory::Model],
    input: DispatchMemoryInput,
    new_id: String,
    now: i64,
) -> Result<MemoryWrite, String> {
    let content = normalize_content(&input.content)?;
    let (id, created_at, source_task_id, is_new) = match input.id {
        None => (new_id, now, None, true),
        Some(id) => {
            let stored = find_row(existing, &id)?;
            (id, stored.created_at, stored.source_task_id.clone(), false)
        }
    };
    let others: Vec<&dispatch_memory::Model> = existing
        .iter()
        .filter(|row| row.id != id && is_status(row, MemoryStatus::Active))
        .collect();
    ensure_not_duplicate(&others, &content)?;
    ensure_within_limits(&others, &content)?;
    let row = dispatch_memory::Model {
        id,
        content,
        status: MemoryStatus::Active.as_str().to_owned(),
        source_task_id,
        created_at,
        updated_at: now,
    };
    Ok(if is_new {
        MemoryWrite::Insert(row)
    } else {
        MemoryWrite::Update(row)
    })
}

/// What a suggestion does: return a memory that already has the same text, or insert a new suggestion.
enum SuggestPlan {
    Existing(dispatch_memory::Model),
    Insert(dispatch_memory::Model),
}

/// Plans a suggestion. A memory that already exists as active or suggested, with the same text, is
/// returned and nothing is inserted. Otherwise a new suggestion is added, unless `MAX_SUGGESTIONS` are
/// already waiting.
fn plan_suggest(
    existing: &[dispatch_memory::Model],
    content: &str,
    source_task_id: Option<String>,
    new_id: String,
    now: i64,
) -> Result<SuggestPlan, String> {
    let content = normalize_content(content)?;
    let key = dedupe_key(&content);
    if let Some(same) = existing.iter().find(|row| dedupe_key(&row.content) == key) {
        return Ok(SuggestPlan::Existing(same.clone()));
    }
    let waiting = existing
        .iter()
        .filter(|row| is_status(row, MemoryStatus::Suggested))
        .count();
    if waiting >= MAX_SUGGESTIONS {
        return Err(SUGGESTIONS_FULL.to_owned());
    }
    Ok(SuggestPlan::Insert(dispatch_memory::Model {
        id: new_id,
        content,
        status: MemoryStatus::Suggested.as_str().to_owned(),
        source_task_id: source_or_none(source_task_id),
        created_at: now,
        updated_at: now,
    }))
}

async fn load_all<C: sea_orm::ConnectionTrait>(
    db: &C,
) -> Result<Vec<dispatch_memory::Model>, String> {
    dispatch_memory::Entity::find()
        .all(db)
        .await
        .map_err(|e| e.to_string())
}

/// Adds a memory, edits one, or accepts a suggestion, as `plan_save` decides. The checks and the write run
/// in one transaction, so two saves cannot both pass a limit.
pub async fn save_memory(
    db: &DatabaseConnection,
    input: DispatchMemoryInput,
) -> Result<DispatchMemory, String> {
    let txn = db.begin().await.map_err(|e| e.to_string())?;
    let existing = load_all(&txn).await?;
    let write = plan_save(
        &existing,
        input,
        uuid::Uuid::new_v4().to_string(),
        now_millis(),
    )?;
    let row = match write {
        MemoryWrite::Insert(row) => active_row(row).insert(&txn).await,
        MemoryWrite::Update(row) => active_row(row).update(&txn).await,
    }
    .map_err(|e| e.to_string())?;
    txn.commit().await.map_err(|e| e.to_string())?;
    memory_from_row(row)
}

/// Records a suggestion from a task, or returns the memory that already has the same text. The check and
/// the insert run in one transaction.
pub async fn suggest_memory(
    db: &DatabaseConnection,
    content: &str,
    source_task_id: Option<String>,
) -> Result<DispatchMemory, String> {
    let txn = db.begin().await.map_err(|e| e.to_string())?;
    let existing = load_all(&txn).await?;
    let row = match plan_suggest(
        &existing,
        content,
        source_task_id,
        uuid::Uuid::new_v4().to_string(),
        now_millis(),
    )? {
        SuggestPlan::Existing(row) => row,
        SuggestPlan::Insert(row) => active_row(row)
            .insert(&txn)
            .await
            .map_err(|e| e.to_string())?,
    };
    txn.commit().await.map_err(|e| e.to_string())?;
    memory_from_row(row)
}

/// Deletes a memory or rejects a suggestion. A missing memory is a no-op.
pub async fn delete_memory(db: &DatabaseConnection, id: &str) -> Result<(), String> {
    dispatch_memory::Entity::delete_by_id(id)
        .exec(db)
        .await
        .map(|_| ())
        .map_err(|e| e.to_string())
}

// ─── Commands ──────────────────────────────────────────────────────

#[tauri::command]
pub async fn dispatch_memory_list(
    db: tauri::State<'_, DatabaseConnection>,
) -> Result<Vec<DispatchMemory>, String> {
    list_memories(&db).await
}

#[tauri::command]
pub async fn dispatch_memory_save(
    db: tauri::State<'_, DatabaseConnection>,
    memory: DispatchMemoryInput,
) -> Result<DispatchMemory, String> {
    save_memory(&db, memory).await
}

#[tauri::command]
pub async fn dispatch_memory_suggest(
    db: tauri::State<'_, DatabaseConnection>,
    content: String,
    source_task_id: Option<String>,
) -> Result<DispatchMemory, String> {
    suggest_memory(&db, &content, source_task_id).await
}

#[tauri::command]
pub async fn dispatch_memory_delete(
    db: tauri::State<'_, DatabaseConnection>,
    id: String,
) -> Result<(), String> {
    delete_memory(&db, &id).await
}

// ─── Tests ─────────────────────────────────────────────────────────

#[cfg(test)]
mod tests {
    use super::*;
    use crate::commands::database::init_database;
    use crate::commands::database::test_support::TempDb;

    async fn open(name: &str) -> (TempDb, DatabaseConnection) {
        let tmp = TempDb::new(name);
        let db = init_database(&tmp.url()).await.expect("migrations apply");
        (tmp, db)
    }

    /// Text of exactly `chars` characters that starts with `tag`, so each one is distinct.
    fn text_of_len(tag: &str, chars: usize) -> String {
        let mut text = tag.to_owned();
        while text.chars().count() < chars {
            text.push('x');
        }
        text
    }

    fn input(id: Option<&str>, content: &str) -> DispatchMemoryInput {
        DispatchMemoryInput {
            id: id.map(str::to_owned),
            content: content.into(),
        }
    }

    fn stored(id: &str, content: &str, status: &str) -> dispatch_memory::Model {
        dispatch_memory::Model {
            id: id.into(),
            content: content.into(),
            status: status.into(),
            source_task_id: None,
            created_at: 1,
            updated_at: 1,
        }
    }

    #[test]
    fn content_collapses_whitespace_and_is_trimmed() {
        assert_eq!(
            normalize_content("  Likes\n\n  metric   units \t ").as_deref(),
            Ok("Likes metric units")
        );
        assert!(normalize_content(" \n\t ").is_err());
        assert!(normalize_content("").is_err());
    }

    #[test]
    fn content_is_limited_to_200_characters_counted_as_characters() {
        assert_eq!(normalize_content(&"a".repeat(200)), Ok("a".repeat(200)));
        assert!(normalize_content(&"a".repeat(201)).is_err());
        // 200 accented letters are 400 bytes and still fit.
        assert_eq!(normalize_content(&"é".repeat(200)), Ok("é".repeat(200)));
        assert!(normalize_content(&"é".repeat(201)).is_err());
        // Collapsing runs of spaces counts the collapsed text, not the raw text.
        let spaced = format!("{}  {}", "a".repeat(100), "b".repeat(99));
        assert_eq!(
            normalize_content(&spaced).map(|t| t.chars().count()),
            Ok(200)
        );
    }

    #[test]
    fn duplicates_ignore_case_and_spacing() {
        assert_eq!(dedupe_key("  Likes   TEA "), dedupe_key("likes tea"));
        assert_ne!(dedupe_key("likes tea"), dedupe_key("likes coffee"));
    }

    #[test]
    fn a_status_round_trips_through_its_text() {
        assert_eq!("active".parse::<MemoryStatus>(), Ok(MemoryStatus::Active));
        assert_eq!(
            "suggested".parse::<MemoryStatus>(),
            Ok(MemoryStatus::Suggested)
        );
        assert!("Active".parse::<MemoryStatus>().is_err());
    }

    #[test]
    fn a_memory_serializes_with_camel_case_keys() {
        let memory = DispatchMemory {
            id: "m1".into(),
            content: "Prefers metric units.".into(),
            status: MemoryStatus::Suggested,
            source_task_id: Some("t1".into()),
            created_at: 1,
            updated_at: 2,
        };
        let json = serde_json::to_value(&memory).expect("serialize");
        assert_eq!(json["status"], "suggested");
        assert_eq!(json["sourceTaskId"], "t1");
        assert_eq!(json["createdAt"], 1);
        assert_eq!(json["updatedAt"], 2);
        assert!(json.get("source_task_id").is_none());
    }

    #[test]
    fn a_save_from_the_frontend_reads_its_id_and_content() {
        let text = r#"{"id":null,"content":"Lives in Leeds."}"#;
        let read: DispatchMemoryInput = serde_json::from_str(text).expect("parse");
        assert_eq!(read, input(None, "Lives in Leeds."));
    }

    #[tokio::test]
    async fn adding_and_editing_round_trip_and_delete_is_a_no_op_when_missing() {
        let (_tmp, db) = open("memory-round-trip").await;
        let added = save_memory(&db, input(None, "  Likes   tea. "))
            .await
            .expect("add");
        assert_eq!(added.content, "Likes tea.");
        assert_eq!(added.status, MemoryStatus::Active);
        assert_eq!(added.source_task_id, None);
        assert_eq!(added.created_at, added.updated_at);

        let edited = save_memory(&db, input(Some(&added.id), "Likes green tea."))
            .await
            .expect("edit");
        assert_eq!(edited.id, added.id);
        assert_eq!(edited.content, "Likes green tea.");
        assert_eq!(edited.created_at, added.created_at);
        assert_eq!(list_memories(&db).await, Ok(vec![edited.clone()]));

        delete_memory(&db, &added.id).await.expect("delete");
        assert!(list_memories(&db).await.expect("list").is_empty());
        delete_memory(&db, &added.id)
            .await
            .expect("a missing memory is a no-op");
    }

    #[tokio::test]
    async fn saving_a_missing_memory_is_an_error() {
        let (_tmp, db) = open("memory-missing").await;
        assert_eq!(
            save_memory(&db, input(Some("nope"), "Likes tea.")).await,
            Err("Dispatch memory not found.".to_owned())
        );
        assert!(list_memories(&db).await.expect("list").is_empty());
    }

    #[tokio::test]
    async fn list_is_oldest_first_and_includes_suggestions() {
        let (_tmp, db) = open("memory-order").await;
        let first = save_memory(&db, input(None, "First fact."))
            .await
            .expect("first");
        tokio::time::sleep(std::time::Duration::from_millis(3)).await;
        let second = suggest_memory(&db, "Second fact.", Some("t1".into()))
            .await
            .expect("suggest");
        let listed = list_memories(&db).await.expect("list");
        assert_eq!(listed, vec![first, second]);
    }

    #[tokio::test]
    async fn a_save_that_duplicates_another_active_memory_is_refused() {
        let (_tmp, db) = open("memory-dup-save").await;
        let first = save_memory(&db, input(None, "Likes tea."))
            .await
            .expect("first");
        save_memory(&db, input(None, "Lives in Leeds."))
            .await
            .expect("second");

        assert_eq!(
            save_memory(&db, input(None, "  LIKES   tea. ")).await,
            Err("That is already in memory.".to_owned())
        );
        assert_eq!(
            save_memory(&db, input(Some(&first.id), "lives in leeds.")).await,
            Err("That is already in memory.".to_owned())
        );
        // Keeping its own text is not a duplicate of itself.
        save_memory(&db, input(Some(&first.id), "likes TEA."))
            .await
            .expect("own text is fine");
        assert_eq!(list_memories(&db).await.expect("list").len(), 2);
    }

    #[tokio::test]
    async fn suggesting_stores_a_suggested_row_and_a_repeat_returns_it() {
        let (_tmp, db) = open("memory-suggest").await;
        let suggested = suggest_memory(&db, "Works nights.", Some("  t9 ".into()))
            .await
            .expect("suggest");
        assert_eq!(suggested.status, MemoryStatus::Suggested);
        assert_eq!(suggested.source_task_id.as_deref(), Some("t9"));

        let again = suggest_memory(&db, "works   NIGHTS.", Some("t10".into()))
            .await
            .expect("repeat");
        assert_eq!(again, suggested, "the same text returns the existing row");
        assert_eq!(list_memories(&db).await.expect("list").len(), 1);

        let blank_source = suggest_memory(&db, "Owns a dog.", Some("  ".into()))
            .await
            .expect("blank source");
        assert_eq!(blank_source.source_task_id, None);
    }

    #[tokio::test]
    async fn a_suggestion_matching_an_active_memory_is_not_inserted() {
        let (_tmp, db) = open("memory-suggest-active").await;
        let active = save_memory(&db, input(None, "Likes tea."))
            .await
            .expect("add");
        let returned = suggest_memory(&db, "likes tea.", Some("t1".into()))
            .await
            .expect("suggest");
        assert_eq!(returned, active);
        assert_eq!(returned.status, MemoryStatus::Active);
        assert_eq!(list_memories(&db).await.expect("list").len(), 1);
    }

    #[tokio::test]
    async fn accepting_a_suggestion_makes_it_active_with_the_new_text() {
        let (_tmp, db) = open("memory-accept").await;
        let suggested = suggest_memory(&db, "Works nights.", Some("t1".into()))
            .await
            .expect("suggest");
        let accepted = save_memory(&db, input(Some(&suggested.id), "Works night shifts."))
            .await
            .expect("accept");
        assert_eq!(accepted.id, suggested.id);
        assert_eq!(accepted.status, MemoryStatus::Active);
        assert_eq!(accepted.content, "Works night shifts.");
        assert_eq!(accepted.source_task_id.as_deref(), Some("t1"));
        assert_eq!(accepted.created_at, suggested.created_at);
        assert_eq!(list_memories(&db).await, Ok(vec![accepted]));
    }

    #[tokio::test]
    async fn accepting_a_suggestion_that_duplicates_an_active_memory_is_refused() {
        let (_tmp, db) = open("memory-accept-dup").await;
        save_memory(&db, input(None, "Likes tea."))
            .await
            .expect("add");
        // A suggestion of other text can be stored while the active one is there.
        let suggested = suggest_memory(&db, "Drinks coffee.", None)
            .await
            .expect("suggest");
        // Accepting it with the text of the active memory is refused, and the suggestion stays waiting.
        assert_eq!(
            save_memory(&db, input(Some(&suggested.id), "likes tea.")).await,
            Err("That is already in memory.".to_owned())
        );
        let still = list_memories(&db).await.expect("list");
        assert_eq!(
            still
                .iter()
                .find(|m| m.id == suggested.id)
                .map(|m| m.status),
            Some(MemoryStatus::Suggested)
        );
    }

    #[tokio::test]
    async fn rejecting_a_suggestion_deletes_it() {
        let (_tmp, db) = open("memory-reject").await;
        let suggested = suggest_memory(&db, "Owns a dog.", None)
            .await
            .expect("suggest");
        delete_memory(&db, &suggested.id).await.expect("reject");
        assert!(list_memories(&db).await.expect("list").is_empty());
    }

    #[test]
    fn active_memories_are_limited_to_fifty() {
        let existing: Vec<dispatch_memory::Model> = (0..MAX_ACTIVE_MEMORIES)
            .map(|i| stored(&format!("m{i}"), &format!("fact {i}"), "active"))
            .collect();
        let refused = plan_save(&existing, input(None, "one more"), "new".into(), 5);
        assert_eq!(refused.err(), Some(MEMORY_FULL.to_owned()));

        // An edit of one of the fifty is not a new memory.
        let edited = plan_save(&existing, input(Some("m0"), "fact zero"), "new".into(), 5);
        assert!(edited.is_ok());
    }

    #[tokio::test]
    async fn active_memory_count_limit_is_enforced_on_save() {
        let (_tmp, db) = open("memory-count").await;
        for i in 0..MAX_ACTIVE_MEMORIES {
            save_memory(&db, input(None, &format!("fact {i}")))
                .await
                .expect("within the limit");
        }
        assert_eq!(
            save_memory(&db, input(None, "one more")).await,
            Err("Memory is full. Delete or shorten an entry first.".to_owned())
        );
        // Suggestions do not count toward the active limit.
        suggest_memory(&db, "waiting", None)
            .await
            .expect("suggestion is not active");
    }

    #[tokio::test]
    async fn active_memories_total_at_most_2000_characters() {
        let (_tmp, db) = open("memory-total").await;
        // Ten memories of 200 characters fill the total exactly.
        for i in 0..10 {
            save_memory(&db, input(None, &text_of_len(&format!("#{i}"), 200)))
                .await
                .expect("within the total");
        }
        assert_eq!(
            save_memory(&db, input(None, "x")).await,
            Err("Memory is full. Delete or shorten an entry first.".to_owned())
        );

        // Shortening one entry makes room; an edit that grows it does not.
        let listed = list_memories(&db).await.expect("list");
        let first = listed[0].clone();
        assert_eq!(
            save_memory(&db, input(Some(&first.id), &text_of_len("#0", 201))).await,
            Err("A memory can be at most 200 characters.".to_owned())
        );
        save_memory(&db, input(Some(&first.id), &text_of_len("#0", 100)))
            .await
            .expect("a shorter edit fits");
        save_memory(&db, input(None, "x"))
            .await
            .expect("room from the shorter edit");
    }

    #[tokio::test]
    async fn an_accepted_suggestion_counts_toward_the_total() {
        let (_tmp, db) = open("memory-accept-total").await;
        for i in 0..10 {
            save_memory(&db, input(None, &text_of_len(&format!("#{i}"), 200)))
                .await
                .expect("fill");
        }
        let suggested = suggest_memory(&db, &text_of_len("waiting", 200), None)
            .await
            .expect("suggest");
        assert_eq!(
            save_memory(&db, input(Some(&suggested.id), "over")).await,
            Err("Memory is full. Delete or shorten an entry first.".to_owned())
        );
        let still = list_memories(&db).await.expect("list");
        assert_eq!(
            still
                .iter()
                .find(|m| m.id == suggested.id)
                .map(|m| m.status),
            Some(MemoryStatus::Suggested)
        );
    }

    #[test]
    fn suggestions_are_limited_to_thirty_and_active_memories_do_not_count() {
        let suggestions = |n: usize| -> Vec<dispatch_memory::Model> {
            (0..n)
                .map(|i| stored(&format!("s{i}"), &format!("idea {i}"), "suggested"))
                .collect()
        };
        let full = suggestions(MAX_SUGGESTIONS);
        let refused = plan_suggest(&full, "one more", None, "new".into(), 5);
        assert_eq!(refused.err(), Some(SUGGESTIONS_FULL.to_owned()));

        // An active memory does not take a place in the suggestion limit.
        let mut with_active = suggestions(MAX_SUGGESTIONS - 1);
        with_active.push(stored("a1", "a fact", "active"));
        assert!(plan_suggest(&with_active, "one more", None, "new".into(), 5).is_ok());
    }

    #[tokio::test]
    async fn the_suggestion_limit_is_enforced_and_accepting_frees_a_place() {
        let (_tmp, db) = open("memory-suggest-limit").await;
        let mut ids = Vec::new();
        for i in 0..MAX_SUGGESTIONS {
            let row = suggest_memory(&db, &format!("idea {i}"), None)
                .await
                .expect("within the limit");
            ids.push(row.id);
        }
        assert_eq!(
            suggest_memory(&db, "one more", None).await,
            Err("Too many suggestions are waiting. Review them first.".to_owned())
        );
        // Matching an existing suggestion is not a new one, so it still works.
        suggest_memory(&db, "IDEA 3", None)
            .await
            .expect("repeat returns the existing suggestion");

        save_memory(&db, input(Some(&ids[0]), "idea 0 accepted"))
            .await
            .expect("accept");
        suggest_memory(&db, "one more", None)
            .await
            .expect("a place is free after accepting");
    }

    #[tokio::test]
    async fn a_suggestion_must_still_pass_the_length_rule() {
        let (_tmp, db) = open("memory-suggest-long").await;
        assert!(suggest_memory(&db, &"s".repeat(201), None).await.is_err());
        assert!(suggest_memory(&db, "  ", None).await.is_err());
        assert!(list_memories(&db).await.expect("list").is_empty());
    }
}
