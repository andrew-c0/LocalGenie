//! The Hugging Face repos a user added as Playground OCR models. LocalGenie only remembers which repos
//! are OCR models: the Models tab downloads and imports their files, and a run goes through the GenieX
//! server like a curated model. A Hub model is untested, so it has a fixed text mode and table mode and
//! no curated settings.

use std::collections::HashMap;

use sea_orm::sea_query::OnConflict;
use sea_orm::{DatabaseConnection, EntityTrait, QueryOrder, Set};

use super::ocr_catalog::{
    self, folder_name, ModeRecipe, OcrLinks, OcrMode, OcrModel, ResolvedOcr, TableFormat,
    HF_PAGE_PREFIX,
};
use crate::commands::database::now_millis;
use crate::commands::download::validate_file_name;
use crate::entities::ocr_hub_model;

/// The id prefix of a Hub model: `hub:owner/name`.
pub(super) const HUB_ID_PREFIX: &str = "hub:";
/// The longest owner or name of a Hugging Face repo.
const MAX_PART_LEN: usize = 96;
const GGUF_SUFFIX: &str = "-GGUF";
pub(super) const HUB_DESCRIPTION: &str = "Added from Hugging Face. Not tested in LocalGenie.";
/// The licence line of a Hub model: its licence is on the model page.
pub(super) const HUB_LICENSE: &str = "See model page";
/// Output cap and window of a Hub model: the same as the curated models that read a page as a table.
const HUB_MAX_TOKENS: u32 = 4096;
const HUB_CONTEXT_TOKENS: u32 = 16384;
const HUB_MODES: &[ModeRecipe] = &[
    ModeRecipe {
        mode: OcrMode::Text,
        label: "Text",
        prompt: "Read all the text in this image.",
    },
    ModeRecipe {
        mode: OcrMode::Table,
        label: "Table",
        prompt: "Extract the table in this image as a Markdown table.",
    },
];

/// The id of the Hub model of `repo`.
fn hub_id(repo: &str) -> String {
    format!("{HUB_ID_PREFIX}{repo}")
}

/// Checks that `repo` is `owner/name`, each part made of letters, digits, `-`, `_` and `.`, with no
/// part that starts or ends with a dot. Returns the repo.
pub(super) fn validate_repo(repo: &str) -> Result<&str, String> {
    let refused = || format!("{repo} is not a Hugging Face repo. Use owner/name.");
    let (owner, name) = repo.split_once('/').ok_or_else(refused)?;
    if !(valid_part(owner) && valid_part(name)) {
        return Err(refused());
    }
    validate_file_name(&folder_name(repo)).map_err(|_| refused())?;
    Ok(repo)
}

fn valid_part(part: &str) -> bool {
    !part.is_empty()
        && part.len() <= MAX_PART_LEN
        && !part.starts_with('.')
        && !part.ends_with('.')
        && part
            .chars()
            .all(|c| c.is_ascii_alphanumeric() || matches!(c, '-' | '_' | '.'))
}

/// The name a Hub model shows: the repo's name part without a trailing `-GGUF`, in any case.
pub(super) fn display_name(repo: &str) -> &str {
    let name = repo.split_once('/').map_or(repo, |(_, name)| name);
    match name.len().checked_sub(GGUF_SUFFIX.len()) {
        Some(cut)
            if cut > 0
                && name.is_char_boundary(cut)
                && name[cut..].eq_ignore_ascii_case(GGUF_SUFFIX) =>
        {
            &name[..cut]
        }
        _ => name,
    }
}

/// Describe a Hub model for the webview. `size_bytes` is the size GenieX has, or 0 when it is unknown.
pub(super) fn describe(repo: &str, size_bytes: u64) -> OcrModel {
    let page = format!("{HF_PAGE_PREFIX}{repo}");
    OcrModel {
        id: hub_id(repo),
        name: display_name(repo).to_string(),
        repo: repo.to_string(),
        description: HUB_DESCRIPTION,
        best_for: "Untested",
        license: HUB_LICENSE,
        license_url: page.clone(),
        size_bytes,
        downloaded: true,
        tested: false,
        modes: ocr_catalog::mode_infos(HUB_MODES),
        links: OcrLinks {
            card_repo: Some(repo.to_string()),
            source_url: page,
            docs_url: None,
        },
    }
}

/// The Hub entries of the model list: one per remembered repo that GenieX has installed, in the order
/// they were added. A repo GenieX does not have is left out.
pub(super) fn listed_entries(
    remembered: &[String],
    installed: &HashMap<String, u64>,
) -> Vec<OcrModel> {
    remembered
        .iter()
        .filter_map(|repo| installed.get(repo).map(|size| describe(repo, *size)))
        .collect()
}

/// The resolved form of a Hub model. Its files are the Models tab's, so none are listed here.
fn resolved(repo: &str) -> ResolvedOcr {
    ResolvedOcr {
        id: hub_id(repo),
        name: display_name(repo).to_string(),
        repo: repo.to_string(),
        file_names: Vec::new(),
        modes: HUB_MODES,
        max_tokens: HUB_MAX_TOKENS,
        context_tokens: HUB_CONTEXT_TOKENS,
        table_format: TableFormat::HtmlOrMarkdown,
        vision_cpu_only: false,
    }
}

/// The OCR model `model_id` names: a curated recipe, or a remembered Hub model. Any other id is an
/// error.
pub(super) async fn resolve(
    db: &DatabaseConnection,
    model_id: &str,
) -> Result<ResolvedOcr, String> {
    if let Some(repo) = model_id.strip_prefix(HUB_ID_PREFIX) {
        return if contains(db, repo).await? {
            Ok(resolved(repo))
        } else {
            Err(format!("Unknown OCR model: {model_id}"))
        };
    }
    Ok(ResolvedOcr::curated(ocr_catalog::find_recipe(model_id)?))
}

/// Remembers `repo` as an OCR model. A repo already remembered is left as it is. A curated model's repo
/// is accepted and stores nothing, since the recipe already lists it.
pub(super) async fn add(db: &DatabaseConnection, repo: &str) -> Result<(), String> {
    let repo = validate_repo(repo)?;
    if ocr_catalog::RECIPES
        .iter()
        .any(|recipe| recipe.repo == repo)
    {
        return Ok(());
    }
    ocr_hub_model::Entity::insert(ocr_hub_model::ActiveModel {
        repo: Set(repo.to_string()),
        added_at: Set(now_millis()),
    })
    .on_conflict(
        OnConflict::column(ocr_hub_model::Column::Repo)
            .do_nothing()
            .to_owned(),
    )
    .exec_without_returning(db)
    .await
    .map(|_| ())
    .map_err(|e| e.to_string())
}

/// The remembered repos, in the order they were added.
pub(super) async fn list(db: &DatabaseConnection) -> Result<Vec<String>, String> {
    ocr_hub_model::Entity::find()
        .order_by_asc(ocr_hub_model::Column::AddedAt)
        .order_by_asc(ocr_hub_model::Column::Repo)
        .all(db)
        .await
        .map(|rows| rows.into_iter().map(|row| row.repo).collect())
        .map_err(|e| e.to_string())
}

async fn contains(db: &DatabaseConnection, repo: &str) -> Result<bool, String> {
    ocr_hub_model::Entity::find_by_id(repo)
        .one(db)
        .await
        .map(|row| row.is_some())
        .map_err(|e| e.to_string())
}

/// Forgets `repo`. Nothing happens when it is not remembered.
pub(super) async fn forget(db: &DatabaseConnection, repo: &str) -> Result<(), String> {
    ocr_hub_model::Entity::delete_by_id(repo)
        .exec(db)
        .await
        .map(|_| ())
        .map_err(|e| e.to_string())
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::commands::database::{init_database, test_support::TempDb};

    async fn open(name: &str) -> (TempDb, DatabaseConnection) {
        let tmp = TempDb::new(name);
        let db = init_database(&tmp.url()).await.expect("migrations apply");
        (tmp, db)
    }

    #[test]
    fn a_repo_is_owner_and_name_of_hugging_face_characters() {
        for repo in [
            "PaddlePaddle/PaddleOCR-VL-1.6-GGUF",
            "owner/name",
            "a_b/c.d-e",
            "x/y",
        ] {
            assert_eq!(validate_repo(repo), Ok(repo), "{repo}");
        }
    }

    #[test]
    fn a_path_or_a_malformed_repo_is_refused() {
        for repo in [
            "",
            "owner",
            "/name",
            "owner/",
            "owner/name/extra",
            "../name",
            "owner/..",
            "owner/.hidden",
            "owner/name.",
            "owner\\name",
            "C:/name",
            "owner/na me",
            "owner/na%20me",
            "owner/a?b",
            "owner/a#b",
            "hub:owner/name",
            "owner/a:b",
        ] {
            assert!(validate_repo(repo).is_err(), "{repo} is accepted");
        }
        let long = format!("owner/{}", "a".repeat(MAX_PART_LEN + 1));
        assert!(validate_repo(&long).is_err());
        let longest = format!("owner/{}", "a".repeat(MAX_PART_LEN));
        assert!(validate_repo(&longest).is_ok());
    }

    #[test]
    fn the_name_drops_a_trailing_gguf_in_any_case() {
        assert_eq!(
            display_name("PaddlePaddle/PaddleOCR-VL-1.6-GGUF"),
            "PaddleOCR-VL-1.6"
        );
        assert_eq!(display_name("owner/model-gguf"), "model");
        assert_eq!(display_name("owner/plain"), "plain");
        assert_eq!(display_name("owner/-GGUF"), "-GGUF");
    }

    #[test]
    fn a_hub_model_lists_the_repo_as_untested() {
        let model = describe("owner/model-GGUF", 123);
        assert_eq!(model.id, "hub:owner/model-GGUF");
        assert_eq!(model.name, "model");
        let json = serde_json::to_value(&model).expect("json");
        assert_eq!(json["repo"], "owner/model-GGUF");
        assert_eq!(json["description"], HUB_DESCRIPTION);
        assert_eq!(json["bestFor"], "Untested");
        assert_eq!(json["license"], "See model page");
        assert_eq!(
            json["licenseUrl"],
            "https://huggingface.co/owner/model-GGUF"
        );
        assert_eq!(json["sizeBytes"], 123);
        assert_eq!(json["downloaded"], true);
        assert_eq!(json["tested"], false);
        assert_eq!(json["links"]["cardRepo"], "owner/model-GGUF");
        assert_eq!(
            json["links"]["sourceUrl"],
            "https://huggingface.co/owner/model-GGUF"
        );
        assert!(json["links"]["docsUrl"].is_null());
        assert_eq!(
            json["modes"],
            serde_json::json!([
                {"id": "text", "label": "Text"},
                {"id": "table", "label": "Table"}
            ])
        );
    }

    #[test]
    fn a_hub_model_runs_with_the_fixed_prompts_and_limits() {
        let model = resolved("owner/model");
        assert_eq!(model.id, "hub:owner/model");
        assert_eq!(model.repo, "owner/model");
        assert!(model.file_names.is_empty());
        assert_eq!(model.max_tokens, 4096);
        assert_eq!(model.context_tokens, 16384);
        assert_eq!(model.table_format, TableFormat::HtmlOrMarkdown);
        assert!(!model.vision_cpu_only);
        assert_eq!(
            model.mode(OcrMode::Text).expect("text").prompt,
            "Read all the text in this image."
        );
        assert_eq!(
            model.mode(OcrMode::Table).expect("table").prompt,
            "Extract the table in this image as a Markdown table."
        );
    }

    #[test]
    fn the_list_keeps_the_added_order_and_leaves_out_what_is_not_installed() {
        let remembered = vec!["a/b".to_string(), "c/d".to_string(), "e/f".to_string()];
        let installed = HashMap::from([("c/d".to_string(), 5), ("a/b".to_string(), 3)]);
        let listed = listed_entries(&remembered, &installed);
        let ids: Vec<&str> = listed.iter().map(|model| model.id.as_str()).collect();
        assert_eq!(ids, ["hub:a/b", "hub:c/d"]);
        assert_eq!(listed[0].size_bytes, 3);
        assert_eq!(listed[1].size_bytes, 5);
    }

    #[tokio::test]
    async fn adding_a_repo_twice_stores_one_row() {
        let (_tmp, db) = open("ocr-hub-add-twice").await;
        add(&db, "owner/model").await.expect("add");
        add(&db, "owner/model").await.expect("add again");
        assert_eq!(list(&db).await.expect("list"), ["owner/model"]);
    }

    #[tokio::test]
    async fn a_curated_repo_is_accepted_and_stores_nothing() {
        let (_tmp, db) = open("ocr-hub-curated").await;
        let curated = ocr_catalog::find_recipe("glm-ocr").expect("glm").repo;
        add(&db, curated).await.expect("accepted");
        assert!(list(&db).await.expect("list").is_empty());
    }

    #[tokio::test]
    async fn a_bad_repo_is_refused_and_stores_nothing() {
        let (_tmp, db) = open("ocr-hub-bad").await;
        assert!(add(&db, "../etc").await.is_err());
        assert!(list(&db).await.expect("list").is_empty());
    }

    #[tokio::test]
    async fn the_list_is_in_the_order_the_repos_were_added() {
        let (_tmp, db) = open("ocr-hub-order").await;
        for (repo, added_at) in [("z/last", 1), ("a/first", 2)] {
            ocr_hub_model::Entity::insert(ocr_hub_model::ActiveModel {
                repo: Set(repo.to_string()),
                added_at: Set(added_at),
            })
            .exec(&db)
            .await
            .expect("insert");
        }
        assert_eq!(list(&db).await.expect("list"), ["z/last", "a/first"]);
    }

    #[tokio::test]
    async fn forgetting_a_repo_removes_only_that_repo() {
        let (_tmp, db) = open("ocr-hub-forget").await;
        add(&db, "owner/one").await.expect("add");
        add(&db, "owner/two").await.expect("add");
        forget(&db, "owner/one").await.expect("forget");
        forget(&db, "owner/missing")
            .await
            .expect("nothing to forget");
        assert_eq!(list(&db).await.expect("list"), ["owner/two"]);
    }

    #[tokio::test]
    async fn only_a_remembered_hub_id_resolves() {
        let (_tmp, db) = open("ocr-hub-resolve").await;
        assert!(resolve(&db, "hub:owner/model").await.is_err());
        add(&db, "owner/model").await.expect("add");
        let model = resolve(&db, "hub:owner/model").await.expect("resolves");
        assert_eq!(model.repo, "owner/model");
        forget(&db, "owner/model").await.expect("forget");
        assert!(resolve(&db, "hub:owner/model").await.is_err());
    }

    #[tokio::test]
    async fn a_curated_id_resolves_to_its_recipe_and_an_unknown_one_is_refused() {
        let (_tmp, db) = open("ocr-hub-curated-resolve").await;
        let model = resolve(&db, "glm-ocr").await.expect("glm");
        assert_eq!(model.id, "glm-ocr");
        assert_eq!(model.max_tokens, 8192);
        assert!(resolve(&db, "nope").await.is_err());
        assert!(resolve(&db, "hub:").await.is_err());
    }
}
