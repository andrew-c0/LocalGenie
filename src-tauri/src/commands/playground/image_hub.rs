//! The Hugging Face GGUF files a user added as Playground text-to-image and image-to-image models. A
//! Hub file runs only when its family is known: the family's curated recipe supplies the companion
//! files (text encoder, VAE, CLIP-L, T5-XXL), the sd-cli flags and the defaults, and the Hub file takes
//! the place of the recipe's model file. LocalGenie remembers each file in `image_hub_models`. Its files
//! go into the same folders as the curated models, and they are never imported into GenieX.

use sea_orm::sea_query::OnConflict;
use sea_orm::{DatabaseConnection, EntityTrait, QueryOrder, Set};
use serde::{Deserialize, Serialize};

use super::catalog::{
    self, ImageDefaults, ImageRecipe, ModelRole, ResolvedFile, ResolvedImage, RECIPES,
};
use super::model_links::ModelLinks;
use super::ocr_catalog::HF_PAGE_PREFIX;
use super::ocr_hub::{display_name, validate_repo, HUB_DESCRIPTION, HUB_ID_PREFIX, HUB_LICENSE};
use crate::commands::database::now_millis;
use crate::commands::download::validate_file_name;
use crate::entities::image_hub_model;

const GGUF_EXTENSION: &str = ".gguf";
/// The longest file name a Hub model may have.
const MAX_FILE_NAME_LEN: usize = 200;

/// The families a Hub file may belong to. Each has a curated recipe whose companion files, flags and
/// defaults the Hub file uses. Serialised as the webview's words.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum ImageFamily {
    Sd15,
    Sd15Turbo,
    Sdxl,
    SdxlTurbo,
    Flux1Schnell,
    Flux1Dev,
    Flux2Klein4b,
    Flux2Klein9b,
    ZImageTurbo,
}

impl ImageFamily {
    const ALL: [ImageFamily; 9] = [
        ImageFamily::Sd15,
        ImageFamily::Sd15Turbo,
        ImageFamily::Sdxl,
        ImageFamily::SdxlTurbo,
        ImageFamily::Flux1Schnell,
        ImageFamily::Flux1Dev,
        ImageFamily::Flux2Klein4b,
        ImageFamily::Flux2Klein9b,
        ImageFamily::ZImageTurbo,
    ];

    /// The word the table stores. It is the same as the webview's word.
    fn key(self) -> &'static str {
        match self {
            Self::Sd15 => "sd15",
            Self::Sd15Turbo => "sd15Turbo",
            Self::Sdxl => "sdxl",
            Self::SdxlTurbo => "sdxlTurbo",
            Self::Flux1Schnell => "flux1Schnell",
            Self::Flux1Dev => "flux1Dev",
            Self::Flux2Klein4b => "flux2Klein4b",
            Self::Flux2Klein9b => "flux2Klein9b",
            Self::ZImageTurbo => "zImageTurbo",
        }
    }

    fn from_key(key: &str) -> Option<Self> {
        Self::ALL.iter().copied().find(|family| family.key() == key)
    }

    /// The curated recipe a Hub file of this family is built from.
    fn base_recipe(self) -> &'static ImageRecipe {
        match self {
            Self::Sd15 => &catalog::SD15_Q4,
            Self::Sd15Turbo => &catalog::SD_TURBO_Q4,
            Self::Sdxl => &catalog::SDXL_BASE_Q4,
            Self::SdxlTurbo => &catalog::SDXL_TURBO_Q8,
            Self::Flux1Schnell | Self::Flux1Dev => &catalog::FLUX1_SCHNELL_Q4,
            Self::Flux2Klein4b => &catalog::FLUX2_KLEIN_4B_Q4,
            Self::Flux2Klein9b => &catalog::FLUX2_KLEIN_9B_Q4,
            Self::ZImageTurbo => &catalog::Z_IMAGE_TURBO_Q4,
        }
    }

    /// The defaults of a Hub file: its family's, except FLUX.1 dev, which takes 20 steps (the schnell
    /// recipe is four, for a distilled model).
    fn defaults(self, base: ImageDefaults) -> ImageDefaults {
        match self {
            Self::Flux1Dev => ImageDefaults { steps: 20, ..base },
            _ => base,
        }
    }
}

/// The id of the Hub file `file_name` of `repo`.
fn hub_id(repo: &str, file_name: &str) -> String {
    format!("{HUB_ID_PREFIX}{repo}:{file_name}")
}

/// The repo and file name a Hub model id names, or None for a curated id. A repo has no `:`, so the
/// first one after the prefix ends it.
fn split_id(model_id: &str) -> Option<(&str, &str)> {
    model_id.strip_prefix(HUB_ID_PREFIX)?.split_once(':')
}

/// Checks that `file_name` is one GGUF file at the top of a repo: plain letters, digits, `-`, `_` and
/// `.`, ending in `.gguf`, and not one part of a split model (`model-00001-of-00003.gguf`). Returns it.
fn validate_model_file(file_name: &str) -> Result<&str, String> {
    let refused = || {
        format!("{file_name} is not a single GGUF model file at the top of a Hugging Face repo.")
    };
    let is_plain_name = file_name.len() <= MAX_FILE_NAME_LEN
        && file_name
            .chars()
            .all(|c| c.is_ascii_alphanumeric() || matches!(c, '-' | '_' | '.'))
        && !file_name.starts_with('.')
        && !file_name.contains("..");
    let stem = gguf_stem(file_name);
    if !is_plain_name || stem.is_none_or(|stem| stem.is_empty() || is_split_shard(stem)) {
        return Err(refused());
    }
    validate_file_name(file_name).map_err(|_| refused())?;
    Ok(file_name)
}

/// The name without its `.gguf` extension (in any case), or None when it has none.
fn gguf_stem(file_name: &str) -> Option<&str> {
    let cut = file_name.len().checked_sub(GGUF_EXTENSION.len())?;
    (file_name.is_char_boundary(cut) && file_name[cut..].eq_ignore_ascii_case(GGUF_EXTENSION))
        .then(|| &file_name[..cut])
}

/// True for a part of a split model, such as `model-00001-of-00003`: a number, then `of`, then a number.
fn is_split_shard(stem: &str) -> bool {
    let is_index = |text: &str| !text.is_empty() && text.bytes().all(|b| b.is_ascii_digit());
    let parts: Vec<&str> = stem.split('-').collect();
    parts
        .windows(3)
        .any(|w| w[1].eq_ignore_ascii_case("of") && is_index(w[0]) && is_index(w[2]))
}

/// The quantisation a GGUF file name ends with (`Q4_0`, `q8_0`, `Q4_K_M`, `IQ4_XS`, `F16`), or None.
fn quantisation(file_name: &str) -> Option<&str> {
    let part = gguf_stem(file_name)?.rsplit(['-', '.']).next()?;
    looks_like_quantisation(part).then_some(part)
}

fn looks_like_quantisation(part: &str) -> bool {
    let upper = part.to_ascii_uppercase();
    let numbered = |prefix: &str| {
        upper
            .strip_prefix(prefix)
            .is_some_and(|rest| rest.starts_with(|c: char| c.is_ascii_digit()))
    };
    (numbered("Q") || numbered("IQ") || matches!(upper.as_str(), "F16" | "F32" | "BF16"))
        && part.chars().all(|c| c.is_ascii_alphanumeric() || c == '_')
}

/// The name a Hub model shows: the repo's name without `-GGUF`, and the quantisation of the file.
fn hub_name(repo: &str, file_name: &str) -> String {
    let name = display_name(repo);
    match quantisation(file_name) {
        Some(quant) => format!("{name} ({quant})"),
        None => name.to_string(),
    }
}

/// The recipe of a Hub file: the family's curated recipe with its model file replaced by the Hub file.
/// The companion files, flags and sd-cli behaviour are the family's.
pub(super) fn hub_recipe(
    family: ImageFamily,
    repo: &str,
    file_name: &str,
    size_bytes: u64,
) -> ResolvedImage {
    let base = family.base_recipe();
    let mut recipe = ResolvedImage::from(base);
    let model = ResolvedFile {
        repo: repo.to_string(),
        path_in_repo: file_name.to_string(),
        size_bytes,
        role: ModelRole::Model,
    };
    for file in recipe
        .files
        .iter_mut()
        .filter(|file| file.role == ModelRole::Model)
    {
        *file = model.clone();
    }
    let page = format!("{HF_PAGE_PREFIX}{repo}");
    recipe.id = hub_id(repo, file_name);
    recipe.name = hub_name(repo, file_name);
    recipe.description = HUB_DESCRIPTION.to_string();
    recipe.license = HUB_LICENSE.to_string();
    recipe.license_url = page.clone();
    recipe.links = ModelLinks {
        card_repo: Some(repo.to_string()),
        source_url: page,
        docs_url: None,
    };
    recipe.defaults = family.defaults(base.defaults);
    recipe.tested = false;
    recipe
}

/// The curated model that lists `repo`'s `file_name` as its model file, or None when no curated model
/// lists it. A file that is a curated model's companion is an error: it cannot run as a model.
fn curated_match(repo: &str, file_name: &str) -> Result<Option<&'static str>, String> {
    let found = RECIPES.iter().find_map(|recipe| {
        recipe
            .files
            .iter()
            .find(|file| file.repo == repo && file.path_in_repo == file_name)
            .map(|file| (recipe, file))
    });
    match found {
        None => Ok(None),
        Some((recipe, file)) if file.role == ModelRole::Model => Ok(Some(recipe.id)),
        Some((recipe, _)) => Err(format!(
            "{file_name} is a text encoder or autoencoder of {}, not a model.",
            recipe.name
        )),
    }
}

/// The size as the table stores it: a positive number of bytes that fits in an `i64`.
fn stored_size(size_bytes: u64) -> Result<i64, String> {
    i64::try_from(size_bytes)
        .ok()
        .filter(|size| *size > 0)
        .ok_or_else(|| "The file size must be a positive number of bytes.".to_string())
}

/// Remembers a Hugging Face GGUF file as a model of `family` and returns its id. A file that a curated
/// model already uses as its model returns that model's id and stores nothing. The same file of the
/// same family and size is not an error; the same file with another family or size is.
pub(super) async fn add(
    db: &DatabaseConnection,
    repo: &str,
    file_name: &str,
    size_bytes: u64,
    family: ImageFamily,
) -> Result<String, String> {
    let repo = validate_repo(repo)?;
    let file_name = validate_model_file(file_name)?;
    if let Some(curated_id) = curated_match(repo, file_name)? {
        return Ok(curated_id.to_string());
    }
    let size = stored_size(size_bytes)?;
    if let Some(row) = find_row(db, repo, file_name).await? {
        return if row.family == family.key() && row.size_bytes == size {
            Ok(hub_id(repo, file_name))
        } else {
            Err(format!(
                "{file_name} is already added with another family or size. Remove it before adding it again."
            ))
        };
    }
    image_hub_model::Entity::insert(image_hub_model::ActiveModel {
        repo: Set(repo.to_string()),
        file_name: Set(file_name.to_string()),
        size_bytes: Set(size),
        family: Set(family.key().to_string()),
        added_at: Set(now_millis()),
    })
    .on_conflict(
        OnConflict::columns([
            image_hub_model::Column::Repo,
            image_hub_model::Column::FileName,
        ])
        .do_nothing()
        .to_owned(),
    )
    .exec_without_returning(db)
    .await
    .map_err(|e| e.to_string())?;
    Ok(hub_id(repo, file_name))
}

async fn find_row(
    db: &DatabaseConnection,
    repo: &str,
    file_name: &str,
) -> Result<Option<image_hub_model::Model>, String> {
    image_hub_model::Entity::find_by_id((repo.to_string(), file_name.to_string()))
        .one(db)
        .await
        .map_err(|e| e.to_string())
}

/// The model a stored row describes, or None when its family is not one this build knows.
fn from_row(row: &image_hub_model::Model) -> Option<ResolvedImage> {
    let family = ImageFamily::from_key(&row.family)?;
    let size = u64::try_from(row.size_bytes).ok()?;
    Some(hub_recipe(family, &row.repo, &row.file_name, size))
}

/// The image model `model_id` names: a curated model, or a remembered Hub file. Any other id is an error.
pub(super) async fn resolve(
    db: &DatabaseConnection,
    model_id: &str,
) -> Result<ResolvedImage, String> {
    let Some((repo, file_name)) = split_id(model_id) else {
        return Ok(ResolvedImage::from(catalog::find_recipe(model_id)?));
    };
    let row = find_row(db, repo, file_name)
        .await?
        .ok_or_else(|| format!("Unknown image model: {model_id}"))?;
    from_row(&row).ok_or_else(|| format!("Unknown image family in {model_id}"))
}

/// The Hub models in the order they were added. A row with a family this build does not know is left
/// out.
pub(super) async fn list(db: &DatabaseConnection) -> Result<Vec<ResolvedImage>, String> {
    let rows = image_hub_model::Entity::find()
        .order_by_asc(image_hub_model::Column::AddedAt)
        .order_by_asc(image_hub_model::Column::Repo)
        .order_by_asc(image_hub_model::Column::FileName)
        .all(db)
        .await
        .map_err(|e| e.to_string())?;
    Ok(rows.iter().filter_map(from_row).collect())
}

/// Every image model: the curated ones in their order, then the Hub models.
pub(super) async fn all_models(db: &DatabaseConnection) -> Result<Vec<ResolvedImage>, String> {
    let mut models = catalog::curated_models();
    models.extend(list(db).await?);
    Ok(models)
}

/// Forgets a Hub model's row. A curated id has no row, so nothing happens for one.
pub(super) async fn forget(db: &DatabaseConnection, model_id: &str) -> Result<(), String> {
    let Some((repo, file_name)) = split_id(model_id) else {
        return Ok(());
    };
    image_hub_model::Entity::delete_by_id((repo.to_string(), file_name.to_string()))
        .exec(db)
        .await
        .map(|_| ())
        .map_err(|e| e.to_string())
}

#[cfg(test)]
mod tests {
    use super::super::catalog::ImageInput;
    use super::super::test_support::Scratch;
    use super::*;
    use crate::commands::database::{init_database, test_support::TempDb};

    const SD15_SIZE: u64 = 1_747_190_784;

    async fn open(name: &str) -> (TempDb, DatabaseConnection) {
        let tmp = TempDb::new(name);
        let db = init_database(&tmp.url()).await.expect("migrations apply");
        (tmp, db)
    }

    #[test]
    fn family_words_are_the_webview_words() {
        for family in ImageFamily::ALL {
            let json = serde_json::to_value(family).expect("json");
            assert_eq!(json, family.key());
            assert_eq!(ImageFamily::from_key(family.key()), Some(family));
        }
        let parsed: ImageFamily =
            serde_json::from_value(serde_json::json!("flux2Klein9b")).expect("parse");
        assert_eq!(parsed, ImageFamily::Flux2Klein9b);
        assert!(serde_json::from_value::<ImageFamily>(serde_json::json!("flux2klein9b")).is_err());
        assert_eq!(ImageFamily::from_key("sd3"), None);
    }

    #[test]
    fn every_family_keeps_its_companions_and_swaps_only_the_model_file() {
        for family in ImageFamily::ALL {
            let base = family.base_recipe();
            let hub = hub_recipe(family, "owner/model-GGUF", "model-Q4_0.gguf", 77);
            assert_eq!(hub.files.len(), base.files.len(), "{family:?}");
            for (hub_file, base_file) in hub.files.iter().zip(base.files) {
                assert_eq!(hub_file.role, base_file.role, "{family:?}");
                if base_file.role == ModelRole::Model {
                    assert_eq!(hub_file.repo, "owner/model-GGUF", "{family:?}");
                    assert_eq!(hub_file.path_in_repo, "model-Q4_0.gguf", "{family:?}");
                    assert_eq!(hub_file.size_bytes, 77, "{family:?}");
                } else {
                    assert_eq!(hub_file.repo, base_file.repo, "{family:?}");
                    assert_eq!(hub_file.path_in_repo, base_file.path_in_repo, "{family:?}");
                    assert_eq!(hub_file.size_bytes, base_file.size_bytes, "{family:?}");
                }
            }
            assert_eq!(hub.flags, base.flags, "{family:?}");
            assert_eq!(hub.image_input, base.image_input, "{family:?}");
            assert_eq!(
                hub.supports_negative_prompt, base.supports_negative_prompt,
                "{family:?}"
            );
            assert_eq!(hub.cfg_adjustable, base.cfg_adjustable, "{family:?}");
        }
    }

    #[test]
    fn flux1_dev_runs_twenty_steps_with_the_schnell_files_and_flags() {
        let dev = hub_recipe(
            ImageFamily::Flux1Dev,
            "owner/flux1-dev-GGUF",
            "flux1-dev-Q4_0.gguf",
            1,
        );
        let schnell = ResolvedImage::from(&catalog::FLUX1_SCHNELL_Q4);
        assert_eq!(dev.defaults.steps, 20);
        assert_eq!(dev.defaults.cfg_scale, schnell.defaults.cfg_scale);
        assert_eq!(dev.defaults.width, schnell.defaults.width);
        assert_eq!(dev.image_input, ImageInput::None);
        assert_eq!(dev.files.len(), 4);
        assert_eq!(dev.flags, schnell.flags);
        assert_eq!(schnell.defaults.steps, 4, "schnell keeps its own default");
    }

    #[test]
    fn sd15_turbo_is_the_sd_turbo_checkpoint_with_its_fixed_settings() {
        let hub = hub_recipe(ImageFamily::Sd15Turbo, "owner/x-GGUF", "x-Q4_0.gguf", 5);
        assert_eq!(hub.files.len(), 1);
        assert_eq!(hub.defaults.steps, 4);
        assert!(!hub.supports_negative_prompt);
        assert!(!hub.cfg_adjustable);
    }

    #[test]
    fn a_hub_recipe_names_its_repo_and_is_untested() {
        let hub = hub_recipe(
            ImageFamily::Sdxl,
            "stabilityai/Some-Model-GGUF",
            "some-model.Q8_0.gguf",
            9,
        );
        assert_eq!(
            hub.id,
            "hub:stabilityai/Some-Model-GGUF:some-model.Q8_0.gguf"
        );
        assert_eq!(hub.name, "Some-Model (Q8_0)");
        assert_eq!(hub.description, HUB_DESCRIPTION);
        assert_eq!(hub.license, "See model page");
        assert_eq!(
            hub.license_url,
            "https://huggingface.co/stabilityai/Some-Model-GGUF"
        );
        assert_eq!(
            hub.links.card_repo.as_deref(),
            Some("stabilityai/Some-Model-GGUF")
        );
        assert_eq!(hub.links.source_url, hub.license_url);
        assert_eq!(hub.links.docs_url, None);
        assert!(!hub.tested);
    }

    #[test]
    fn a_hub_model_lists_its_repo_and_is_not_tested() {
        let scratch = Scratch::new("image-hub-json");
        let hub = hub_recipe(ImageFamily::Sd15, "owner/model-GGUF", "model-Q4_0.gguf", 5);
        let json = serde_json::to_value(catalog::describe(&hub, scratch.path())).expect("json");
        assert_eq!(json["id"], "hub:owner/model-GGUF:model-Q4_0.gguf");
        assert_eq!(json["repo"], "owner/model-GGUF");
        assert_eq!(json["tested"], false);
        assert_eq!(json["downloaded"], false);
        assert_eq!(json["files"][0]["source"], "owner/model-GGUF");
        assert_eq!(json["links"]["cardRepo"], "owner/model-GGUF");
    }

    #[test]
    fn a_model_file_is_one_gguf_name_at_the_top_of_a_repo() {
        for name in [
            "model-Q4_0.gguf",
            "model.gguf",
            "Model.GGUF",
            "flux_1-dev.Q8_0.gguf",
        ] {
            assert_eq!(validate_model_file(name), Ok(name), "{name}");
        }
        for name in [
            "",
            ".gguf",
            "model.bin",
            "model",
            "sub/model.gguf",
            "..\\model.gguf",
            "../model.gguf",
            ".hidden.gguf",
            "a..b.gguf",
            "model name.gguf",
            "model:x.gguf",
            "a%20b.gguf",
            "model-00001-of-00003.gguf",
            "model-1-of-3.gguf",
        ] {
            assert!(validate_model_file(name).is_err(), "{name} is accepted");
        }
        let long = format!("{}.gguf", "a".repeat(MAX_FILE_NAME_LEN));
        assert!(validate_model_file(&long).is_err());
    }

    #[test]
    fn the_quantisation_is_read_from_the_file_name() {
        assert_eq!(quantisation("flux1-schnell-Q4_0.gguf"), Some("Q4_0"));
        assert_eq!(quantisation("sd_xl_turbo_1.0.q8_0.gguf"), Some("q8_0"));
        assert_eq!(quantisation("model-Q4_K_M.gguf"), Some("Q4_K_M"));
        assert_eq!(quantisation("model-IQ4_XS.gguf"), Some("IQ4_XS"));
        assert_eq!(quantisation("model-F16.gguf"), Some("F16"));
        assert_eq!(quantisation("model-Qwen.gguf"), None);
        assert_eq!(quantisation("model.gguf"), None);
    }

    #[test]
    fn the_hub_id_splits_back_into_repo_and_file() {
        assert_eq!(
            split_id("hub:owner/model-GGUF:model.gguf"),
            Some(("owner/model-GGUF", "model.gguf"))
        );
        assert_eq!(split_id("sd15-q4"), None);
        assert_eq!(split_id("hub:owner/model"), None);
    }

    #[tokio::test]
    async fn adding_a_curated_model_file_returns_the_curated_id_and_stores_nothing() {
        let (_tmp, db) = open("image-hub-curated").await;
        let id = add(
            &db,
            "gpustack/stable-diffusion-v1-5-GGUF",
            "stable-diffusion-v1-5-Q4_0.gguf",
            SD15_SIZE,
            ImageFamily::Sd15,
        )
        .await;
        assert_eq!(id, Ok("sd15-q4".to_string()));
        assert!(list(&db).await.expect("list").is_empty());
    }

    #[tokio::test]
    async fn a_companion_file_of_a_curated_model_is_refused() {
        let (_tmp, db) = open("image-hub-companion").await;
        let result = add(
            &db,
            "unsloth/Qwen3-4B-GGUF",
            "Qwen3-4B-Q4_K_M.gguf",
            2_497_281_312,
            ImageFamily::Flux2Klein4b,
        )
        .await;
        assert!(result.is_err());
        assert!(list(&db).await.expect("list").is_empty());
    }

    #[tokio::test]
    async fn adding_a_hub_file_twice_stores_one_row_and_resolves() {
        let (_tmp, db) = open("image-hub-add").await;
        let first = add(
            &db,
            "owner/model-GGUF",
            "model-Q4_0.gguf",
            1234,
            ImageFamily::Sdxl,
        )
        .await
        .expect("add");
        assert_eq!(first, "hub:owner/model-GGUF:model-Q4_0.gguf");
        let again = add(
            &db,
            "owner/model-GGUF",
            "model-Q4_0.gguf",
            1234,
            ImageFamily::Sdxl,
        )
        .await
        .expect("add again");
        assert_eq!(again, first);
        assert_eq!(list(&db).await.expect("list").len(), 1);
        let model = resolve(&db, &first).await.expect("resolves");
        assert_eq!(model.id, first);
        assert_eq!(model.files[0].size_bytes, 1234);
        assert_eq!(model.defaults.width, 1024, "the SDXL family's size");
    }

    #[tokio::test]
    async fn the_same_file_with_another_family_or_size_is_refused() {
        let (_tmp, db) = open("image-hub-conflict").await;
        add(&db, "owner/model", "model.gguf", 5, ImageFamily::Sdxl)
            .await
            .expect("add");
        assert!(add(&db, "owner/model", "model.gguf", 5, ImageFamily::Sd15)
            .await
            .is_err());
        assert!(add(&db, "owner/model", "model.gguf", 6, ImageFamily::Sdxl)
            .await
            .is_err());
        assert_eq!(list(&db).await.expect("list").len(), 1);
    }

    #[tokio::test]
    async fn a_bad_file_name_repo_or_size_stores_nothing() {
        let (_tmp, db) = open("image-hub-bad").await;
        assert!(
            add(&db, "owner/model", "../model.gguf", 5, ImageFamily::Sd15)
                .await
                .is_err()
        );
        assert!(add(&db, "owner/model", "model.gguf", 0, ImageFamily::Sd15)
            .await
            .is_err());
        assert!(add(&db, "owner", "model.gguf", 5, ImageFamily::Sd15)
            .await
            .is_err());
        assert!(add(
            &db,
            "owner/model",
            "model.gguf",
            u64::MAX,
            ImageFamily::Sd15
        )
        .await
        .is_err());
        assert!(list(&db).await.expect("list").is_empty());
    }

    #[tokio::test]
    async fn only_a_remembered_hub_id_resolves_and_forgetting_removes_it() {
        let (_tmp, db) = open("image-hub-resolve").await;
        assert!(resolve(&db, "hub:owner/model:model.gguf").await.is_err());
        let id = add(&db, "owner/model", "model.gguf", 5, ImageFamily::Sd15)
            .await
            .expect("add");
        resolve(&db, &id).await.expect("resolves");
        forget(&db, &id).await.expect("forget");
        assert!(resolve(&db, &id).await.is_err());
        forget(&db, &id).await.expect("forgetting twice is fine");
        assert!(resolve(&db, "nope").await.is_err());
        assert!(resolve(&db, "hub:").await.is_err());
        assert_eq!(
            resolve(&db, "sd15-q4").await.expect("curated").id,
            "sd15-q4"
        );
    }

    #[tokio::test]
    async fn the_list_keeps_the_added_order_and_skips_an_unknown_family() {
        let (_tmp, db) = open("image-hub-order").await;
        for (repo, file, added_at, family) in [
            ("z/last", "last.gguf", 1, "sd15"),
            ("b/bad", "bad.gguf", 2, "sd3"),
            ("a/first", "first.gguf", 3, "sd15"),
        ] {
            image_hub_model::Entity::insert(image_hub_model::ActiveModel {
                repo: Set(repo.to_string()),
                file_name: Set(file.to_string()),
                size_bytes: Set(5),
                family: Set(family.to_string()),
                added_at: Set(added_at),
            })
            .exec(&db)
            .await
            .expect("insert");
        }
        let ids: Vec<String> = list(&db)
            .await
            .expect("list")
            .into_iter()
            .map(|model| model.id)
            .collect();
        assert_eq!(ids, ["hub:z/last:last.gguf", "hub:a/first:first.gguf"]);
    }

    #[tokio::test]
    async fn all_models_is_the_curated_list_then_the_hub_files() {
        let (_tmp, db) = open("image-hub-all").await;
        add(&db, "owner/model-GGUF", "model.gguf", 5, ImageFamily::Sd15)
            .await
            .expect("add");
        let all = all_models(&db).await.expect("all");
        assert_eq!(all.len(), RECIPES.len() + 1);
        assert_eq!(
            all.last().map(|model| model.id.as_str()),
            Some("hub:owner/model-GGUF:model.gguf")
        );
        assert!(all[..RECIPES.len()].iter().all(|model| model.tested));
    }
}
