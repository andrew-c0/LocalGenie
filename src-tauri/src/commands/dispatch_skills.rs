//! Dispatch skills. A skill is text the user wrote; the app puts it in a Dispatch prompt, so the model
//! never reads this table. A task keeps a frozen snapshot of the skills attached at creation (the
//! `skills` column of `dispatch_tasks`, see `commands/dispatch`), so editing or deleting a skill later
//! does not change a running conversation or its stable prompt prefix.

use sea_orm::{ActiveModelTrait, DatabaseConnection, EntityTrait, Set, TransactionTrait};
use serde::{Deserialize, Serialize};

use super::database::now_millis;
use crate::entities::dispatch_skill;

/// Longest skill name, in characters.
const MAX_NAME_CHARS: usize = 40;
/// Longest skill description, in characters. An empty description is allowed.
const MAX_DESCRIPTION_CHARS: usize = 160;
/// Longest skill text (its steps), in characters.
const MAX_BODY_CHARS: usize = 4000;
/// Most skills the user can keep.
const MAX_SKILLS: usize = 30;
/// Most skills one Dispatch task can attach.
const MAX_ATTACHED_SKILLS: usize = 8;

// ─── Types ─────────────────────────────────────────────────────────

/// A skill as the frontend sees it.
#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DispatchSkill {
    pub id: String,
    pub name: String,
    pub description: String,
    pub body: String,
    pub enabled: bool,
    pub created_at: i64,
    pub updated_at: i64,
}

/// The fields the user sends to create or update a skill. No `id` creates a skill.
#[derive(Debug, Clone, PartialEq, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DispatchSkillInput {
    pub id: Option<String>,
    pub name: String,
    pub description: String,
    pub body: String,
    pub enabled: bool,
}

/// A skill attached to a task. The snapshot stores only what the prompt needs: name and text.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AttachedSkill {
    pub name: String,
    pub body: String,
}

// ─── Pure rules ────────────────────────────────────────────────────

/// The name without its surrounding spaces. A name is 1 to `MAX_NAME_CHARS` characters.
fn validate_name(name: &str) -> Result<String, String> {
    let name = name.trim();
    if name.is_empty() {
        return Err("A skill needs a name.".to_owned());
    }
    if name.chars().count() > MAX_NAME_CHARS {
        return Err(format!(
            "A skill name can be at most {MAX_NAME_CHARS} characters."
        ));
    }
    Ok(name.to_owned())
}

/// The description without its surrounding spaces. It may be empty, up to `MAX_DESCRIPTION_CHARS`.
fn validate_description(description: &str) -> Result<String, String> {
    let description = description.trim();
    if description.chars().count() > MAX_DESCRIPTION_CHARS {
        return Err(format!(
            "A skill description can be at most {MAX_DESCRIPTION_CHARS} characters."
        ));
    }
    Ok(description.to_owned())
}

/// The skill text without its surrounding spaces. It is 1 to `MAX_BODY_CHARS` characters.
fn validate_body(body: &str) -> Result<String, String> {
    let body = body.trim();
    if body.is_empty() {
        return Err("A skill needs its text (the steps to follow).".to_owned());
    }
    if body.chars().count() > MAX_BODY_CHARS {
        return Err(format!(
            "A skill's text can be at most {MAX_BODY_CHARS} characters."
        ));
    }
    Ok(body.to_owned())
}

/// Two names clash when they are equal ignoring case.
fn same_name(a: &str, b: &str) -> bool {
    a.to_lowercase() == b.to_lowercase()
}

/// Refuses `name` when one of `taken` has the same name, ignoring case.
fn ensure_unique<'a>(name: &str, taken: impl Iterator<Item = &'a str>) -> Result<(), String> {
    if taken.into_iter().any(|other| same_name(other, name)) {
        return Err(format!("A skill named \"{name}\" already exists."));
    }
    Ok(())
}

/// Checks the skills attached to a task: at most `MAX_ATTACHED_SKILLS`, each with a valid name and
/// text, and no two with the same name. Returns them trimmed, in the order given.
pub fn validate_attached(skills: Vec<AttachedSkill>) -> Result<Vec<AttachedSkill>, String> {
    if skills.len() > MAX_ATTACHED_SKILLS {
        return Err(format!(
            "A Dispatch task can use at most {MAX_ATTACHED_SKILLS} skills."
        ));
    }
    let mut kept: Vec<AttachedSkill> = Vec::with_capacity(skills.len());
    for skill in skills {
        let name = validate_name(&skill.name)?;
        let body = validate_body(&skill.body)?;
        ensure_unique(&name, kept.iter().map(|k| k.name.as_str()))?;
        kept.push(AttachedSkill { name, body });
    }
    Ok(kept)
}

/// The JSON text stored in `dispatch_tasks.skills`.
pub fn snapshot_to_json(skills: &[AttachedSkill]) -> Result<String, String> {
    serde_json::to_string(skills).map_err(|e| e.to_string())
}

/// Reads the stored snapshot. A value that is not a list of skills reads as no skills, never an error.
pub fn snapshot_from_json(text: &str) -> Vec<AttachedSkill> {
    serde_json::from_str(text).unwrap_or_default()
}

// ─── Rows ──────────────────────────────────────────────────────────

fn skill_from_row(row: dispatch_skill::Model) -> DispatchSkill {
    DispatchSkill {
        id: row.id,
        name: row.name,
        description: row.description,
        body: row.body,
        enabled: row.enabled,
        created_at: row.created_at,
        updated_at: row.updated_at,
    }
}

/// Every column set, so an insert or update writes the whole row.
fn active_row(row: dispatch_skill::Model) -> dispatch_skill::ActiveModel {
    dispatch_skill::ActiveModel {
        id: Set(row.id),
        name: Set(row.name),
        description: Set(row.description),
        body: Set(row.body),
        enabled: Set(row.enabled),
        created_at: Set(row.created_at),
        updated_at: Set(row.updated_at),
    }
}

// ─── Database ──────────────────────────────────────────────────────

/// Every skill, by name ignoring case.
pub async fn list_skills(db: &DatabaseConnection) -> Result<Vec<DispatchSkill>, String> {
    let mut skills: Vec<DispatchSkill> = dispatch_skill::Entity::find()
        .all(db)
        .await
        .map_err(|e| e.to_string())?
        .into_iter()
        .map(skill_from_row)
        .collect();
    skills.sort_by_cached_key(|skill| skill.name.to_lowercase());
    Ok(skills)
}

/// The write a save makes: a new row, or the replacement of an existing one.
enum SkillWrite {
    Insert(dispatch_skill::Model),
    Update(dispatch_skill::Model),
}

/// Checks a save against the stored skills and returns the row to write. It does no database work, so
/// the rules stand apart from the writes. `new_id` is used only when the input has no id.
fn plan_skill_write(
    existing: &[dispatch_skill::Model],
    input: DispatchSkillInput,
    new_id: String,
    now: i64,
) -> Result<SkillWrite, String> {
    let name = validate_name(&input.name)?;
    let description = validate_description(&input.description)?;
    let body = validate_body(&input.body)?;
    match input.id {
        None => {
            if existing.len() >= MAX_SKILLS {
                return Err(format!(
                    "Dispatch keeps at most {MAX_SKILLS} skills. Delete one before adding another."
                ));
            }
            ensure_unique(&name, existing.iter().map(|r| r.name.as_str()))?;
            Ok(SkillWrite::Insert(dispatch_skill::Model {
                id: new_id,
                name,
                description,
                body,
                enabled: input.enabled,
                created_at: now,
                updated_at: now,
            }))
        }
        Some(id) => {
            let created_at = existing
                .iter()
                .find(|r| r.id == id)
                .ok_or_else(|| "Dispatch skill not found.".to_owned())?
                .created_at;
            ensure_unique(
                &name,
                existing
                    .iter()
                    .filter(|r| r.id != id)
                    .map(|r| r.name.as_str()),
            )?;
            Ok(SkillWrite::Update(dispatch_skill::Model {
                id,
                name,
                description,
                body,
                enabled: input.enabled,
                created_at,
                updated_at: now,
            }))
        }
    }
}

/// Creates a skill when `input.id` is None, otherwise updates that skill. The checks and the write
/// run in one transaction, so two saves cannot both take the same name or pass the skill limit.
pub async fn save_skill(
    db: &DatabaseConnection,
    input: DispatchSkillInput,
) -> Result<DispatchSkill, String> {
    let txn = db.begin().await.map_err(|e| e.to_string())?;
    let existing = dispatch_skill::Entity::find()
        .all(&txn)
        .await
        .map_err(|e| e.to_string())?;
    let write = plan_skill_write(
        &existing,
        input,
        uuid::Uuid::new_v4().to_string(),
        now_millis(),
    )?;
    let row = match write {
        SkillWrite::Insert(row) => active_row(row).insert(&txn).await,
        SkillWrite::Update(row) => active_row(row).update(&txn).await,
    }
    .map_err(|e| e.to_string())?;
    txn.commit().await.map_err(|e| e.to_string())?;
    Ok(skill_from_row(row))
}

/// Deletes a skill. A missing skill is a no-op. Tasks keep their own snapshot of it.
pub async fn delete_skill(db: &DatabaseConnection, id: &str) -> Result<(), String> {
    dispatch_skill::Entity::delete_by_id(id)
        .exec(db)
        .await
        .map(|_| ())
        .map_err(|e| e.to_string())
}

// ─── Commands ──────────────────────────────────────────────────────

#[tauri::command]
pub async fn dispatch_skill_list(
    db: tauri::State<'_, DatabaseConnection>,
) -> Result<Vec<DispatchSkill>, String> {
    list_skills(&db).await
}

#[tauri::command]
pub async fn dispatch_skill_save(
    db: tauri::State<'_, DatabaseConnection>,
    skill: DispatchSkillInput,
) -> Result<DispatchSkill, String> {
    save_skill(&db, skill).await
}

#[tauri::command]
pub async fn dispatch_skill_delete(
    db: tauri::State<'_, DatabaseConnection>,
    id: String,
) -> Result<(), String> {
    delete_skill(&db, &id).await
}

// ─── Tests ─────────────────────────────────────────────────────────

#[cfg(test)]
mod tests {
    use super::*;
    use crate::commands::database::init_database;
    use crate::commands::database::test_support::TempDb;

    fn input(id: Option<&str>, name: &str, body: &str) -> DispatchSkillInput {
        DispatchSkillInput {
            id: id.map(str::to_owned),
            name: name.into(),
            description: String::new(),
            body: body.into(),
            enabled: true,
        }
    }

    fn attached(name: &str, body: &str) -> AttachedSkill {
        AttachedSkill {
            name: name.into(),
            body: body.into(),
        }
    }

    async fn open(name: &str) -> (TempDb, DatabaseConnection) {
        let tmp = TempDb::new(name);
        let db = init_database(&tmp.url()).await.expect("migrations apply");
        (tmp, db)
    }

    #[test]
    fn name_is_trimmed_and_limited_to_forty_characters() {
        assert_eq!(
            validate_name("  Weekly report \n").as_deref(),
            Ok("Weekly report")
        );
        assert!(validate_name("   ").is_err());
        assert!(validate_name("").is_err());
        assert_eq!(validate_name(&"a".repeat(40)), Ok("a".repeat(40)));
        assert!(validate_name(&"a".repeat(41)).is_err());
        // Characters, not bytes: 40 accented letters are 80 bytes and still fit.
        assert_eq!(validate_name(&"é".repeat(40)), Ok("é".repeat(40)));
        assert!(validate_name(&"é".repeat(41)).is_err());
    }

    #[test]
    fn description_may_be_empty_and_is_limited_to_160_characters() {
        assert_eq!(validate_description("   "), Ok(String::new()));
        assert_eq!(validate_description(" Short. "), Ok("Short.".to_owned()));
        assert_eq!(validate_description(&"b".repeat(160)), Ok("b".repeat(160)));
        assert!(validate_description(&"b".repeat(161)).is_err());
    }

    #[test]
    fn body_is_trimmed_and_limited_to_4000_characters() {
        assert_eq!(
            validate_body("\n 1. Open the file. \n").as_deref(),
            Ok("1. Open the file.")
        );
        assert!(validate_body("  ").is_err());
        assert_eq!(validate_body(&"c".repeat(4000)), Ok("c".repeat(4000)));
        assert!(validate_body(&"c".repeat(4001)).is_err());
        // 4000 two-byte characters are 8000 bytes; the limit counts characters.
        assert_eq!(validate_body(&"é".repeat(4000)), Ok("é".repeat(4000)));
        assert!(validate_body(&"é".repeat(4001)).is_err());
    }

    #[test]
    fn names_clash_ignoring_case_only_with_other_skills() {
        assert!(ensure_unique("Weekly", ["Daily", "Monthly"].into_iter()).is_ok());
        let clash = ensure_unique("WEEKLY", ["daily", "weekly"].into_iter());
        assert_eq!(
            clash,
            Err("A skill named \"WEEKLY\" already exists.".to_owned())
        );
    }

    #[test]
    fn attached_skills_are_trimmed_and_checked() {
        let kept = validate_attached(vec![
            attached(" Summarise ", " Read the file. "),
            attached("Email", "Draft the email."),
        ]);
        assert_eq!(
            kept,
            Ok(vec![
                attached("Summarise", "Read the file."),
                attached("Email", "Draft the email."),
            ])
        );
        assert_eq!(validate_attached(vec![]), Ok(vec![]));
        assert!(validate_attached(vec![attached("A", "x"), attached("a", "y")]).is_err());
        assert!(validate_attached(vec![attached("A", " ")]).is_err());
        assert!(validate_attached(vec![attached(" ", "x")]).is_err());
    }

    #[test]
    fn a_task_attaches_at_most_eight_skills() {
        let eight: Vec<AttachedSkill> = (0..8)
            .map(|i| attached(&format!("skill {i}"), "step"))
            .collect();
        assert_eq!(validate_attached(eight.clone()).map(|k| k.len()), Ok(8));
        let mut nine = eight;
        nine.push(attached("skill 8", "step"));
        assert_eq!(
            validate_attached(nine),
            Err("A Dispatch task can use at most 8 skills.".to_owned())
        );
    }

    #[test]
    fn snapshot_round_trips_as_name_and_body_json() {
        let skills = vec![attached("Summarise", "1. Read.")];
        let text = snapshot_to_json(&skills).expect("serialize");
        assert_eq!(text, r#"[{"name":"Summarise","body":"1. Read."}]"#);
        assert_eq!(snapshot_from_json(&text), skills);
        assert_eq!(snapshot_from_json("[]"), vec![]);
    }

    #[test]
    fn a_bad_snapshot_reads_as_no_skills() {
        assert_eq!(snapshot_from_json("not json"), vec![]);
        assert_eq!(snapshot_from_json(r#"{"name":"x"}"#), vec![]);
        assert_eq!(snapshot_from_json(""), vec![]);
    }

    #[tokio::test]
    async fn create_update_list_and_delete_round_trip() {
        let (_tmp, db) = open("skills-round-trip").await;
        let created = save_skill(&db, input(None, "  weekly report ", "1. Read the notes."))
            .await
            .expect("create");
        assert_eq!(created.name, "weekly report");
        assert_eq!(created.body, "1. Read the notes.");
        assert!(created.enabled);
        assert_eq!(created.created_at, created.updated_at);

        let renamed = save_skill(
            &db,
            DispatchSkillInput {
                enabled: false,
                ..input(Some(&created.id), "Weekly", "1. Read the notes.\n2. Reply.")
            },
        )
        .await
        .expect("update");
        assert_eq!(renamed.id, created.id);
        assert_eq!(renamed.name, "Weekly");
        assert!(!renamed.enabled);
        assert_eq!(renamed.created_at, created.created_at);
        assert!(renamed.updated_at >= created.updated_at);
        assert_eq!(list_skills(&db).await, Ok(vec![renamed.clone()]));

        delete_skill(&db, &created.id).await.expect("delete");
        assert!(list_skills(&db).await.expect("list").is_empty());
        delete_skill(&db, &created.id)
            .await
            .expect("a missing skill is a no-op");
    }

    #[tokio::test]
    async fn list_sorts_by_name_ignoring_case() {
        let (_tmp, db) = open("skills-order").await;
        for name in ["banana", "Apple", "cherry"] {
            save_skill(&db, input(None, name, "step"))
                .await
                .expect("create");
        }
        let names: Vec<String> = list_skills(&db)
            .await
            .expect("list")
            .into_iter()
            .map(|s| s.name)
            .collect();
        assert_eq!(names, ["Apple", "banana", "cherry"]);
    }

    #[tokio::test]
    async fn saves_refuse_a_taken_name_but_allow_the_same_skill_to_keep_its_own() {
        let (_tmp, db) = open("skills-unique").await;
        let first = save_skill(&db, input(None, "Email", "step"))
            .await
            .expect("first");
        save_skill(&db, input(None, "Notes", "step"))
            .await
            .expect("second");

        let clash = save_skill(&db, input(None, "EMAIL", "step")).await;
        assert_eq!(
            clash,
            Err("A skill named \"EMAIL\" already exists.".to_owned())
        );
        let rename_clash = save_skill(&db, input(Some(&first.id), "notes", "step")).await;
        assert!(rename_clash.is_err());

        save_skill(&db, input(Some(&first.id), "email", "new text"))
            .await
            .expect("keeping its own name is fine");
        assert_eq!(list_skills(&db).await.expect("list").len(), 2);
    }

    #[tokio::test]
    async fn the_library_keeps_at_most_thirty_skills() {
        let (_tmp, db) = open("skills-limit").await;
        for i in 0..MAX_SKILLS {
            save_skill(&db, input(None, &format!("skill {i}"), "step"))
                .await
                .expect("within the limit");
        }
        let refused = save_skill(&db, input(None, "one more", "step")).await;
        assert_eq!(
            refused,
            Err("Dispatch keeps at most 30 skills. Delete one before adding another.".to_owned())
        );
        let existing = list_skills(&db).await.expect("list");
        assert_eq!(existing.len(), MAX_SKILLS);
        // Editing an existing skill is not blocked by the limit.
        save_skill(&db, input(Some(&existing[0].id), "renamed", "step"))
            .await
            .expect("update at the limit");
    }

    #[tokio::test]
    async fn saves_are_checked_before_storage() {
        let (_tmp, db) = open("skills-invalid").await;
        assert!(save_skill(&db, input(None, " ", "step")).await.is_err());
        assert!(save_skill(&db, input(None, "Name", "  ")).await.is_err());
        let long_description = DispatchSkillInput {
            description: "d".repeat(161),
            ..input(None, "Name", "step")
        };
        assert!(save_skill(&db, long_description).await.is_err());
        assert!(list_skills(&db).await.expect("list").is_empty());
    }

    #[tokio::test]
    async fn updating_a_missing_skill_is_an_error() {
        let (_tmp, db) = open("skills-missing").await;
        let result = save_skill(&db, input(Some("nope"), "Name", "step")).await;
        assert_eq!(result, Err("Dispatch skill not found.".to_owned()));
    }
}
