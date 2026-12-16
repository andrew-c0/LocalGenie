//! The GGUF upscalers a user added to the Playground from the Hugging Face repo `wbruna/upscalers-sdcpp-gguf`.
//! Only 4x files are supported. LocalGenie remembers each added file in `upscale_hub_models`; its file goes
//! into the same `upscalers` folder as the curated models, and it is downloaded only from the repo's
//! `resolve` URLs. `upscale_hub_browse` lists the repo's files.

use std::path::{Path, PathBuf};

use sea_orm::sea_query::OnConflict;
use sea_orm::{DatabaseConnection, EntityTrait, QueryOrder, Set};

use super::model_links::ModelLinks;
use super::ocr_hub::{HUB_DESCRIPTION, HUB_ID_PREFIX, HUB_LICENSE};
use super::upscale_args::UPSCALE_FACTOR;
use super::upscale_catalog::{self, UpscaleModel, UpscaleRecipe};
use crate::commands::database::now_millis;
use crate::commands::download::validate_file_name;
use crate::entities::upscale_hub_model;

/// The Hugging Face repo the Hub upscalers come from.
pub(super) const HUB_REPO: &str = "wbruna/upscalers-sdcpp-gguf";
/// The repo's page, which a Hub upscaler links to.
const HUB_PAGE: &str = "https://huggingface.co/wbruna/upscalers-sdcpp-gguf";
/// The prefix of every download from the repo: a `resolve` URL of its `main` branch.
pub(super) const HUB_RESOLVE_PREFIX: &str =
    "https://huggingface.co/wbruna/upscalers-sdcpp-gguf/resolve/main/";
/// The usage notes a Hub upscaler links to: the ESRGAN page of stable-diffusion.cpp.
const ESRGAN_DOCS_URL: &str =
    "https://github.com/leejet/stable-diffusion.cpp/blob/master/docs/esrgan.md";
const GGUF_EXTENSION: &str = ".gguf";
/// The longest file name a Hub upscaler may have.
const MAX_FILE_NAME_LEN: usize = 200;
/// Why a file is listed but cannot be added: it does not enlarge by 4x.
pub(super) const UNSUPPORTED_SCALE: &str = "Only 4x upscalers are supported yet";
const HUB_BEST_FOR: &str = "Untested";

/// An upscaler a command acts on: a curated recipe, or a Hub file the user added.
#[derive(Debug)]
pub(super) enum Upscaler {
    Curated(&'static UpscaleRecipe),
    Hub { file_name: String },
}

impl Upscaler {
    /// The id the webview uses: the recipe's id, or `hub:<file name>`.
    pub(super) fn id(&self) -> String {
        match self {
            Self::Curated(recipe) => recipe.id.to_string(),
            Self::Hub { file_name } => hub_id(file_name),
        }
    }

    pub(super) fn name(&self) -> String {
        match self {
            Self::Curated(recipe) => recipe.name.to_string(),
            Self::Hub { file_name } => hub_name(file_name),
        }
    }

    /// The file's name, on disk and in its repo.
    pub(super) fn file_name(&self) -> &str {
        match self {
            Self::Curated(recipe) => recipe.file_name(),
            Self::Hub { file_name } => file_name,
        }
    }

    /// The URL the file downloads from.
    pub(super) fn url(&self) -> String {
        match self {
            Self::Curated(recipe) => recipe.url.to_string(),
            Self::Hub { file_name } => format!("{HUB_RESOLVE_PREFIX}{file_name}"),
        }
    }

    /// True when the download URL is one this upscaler may be fetched from.
    pub(super) fn is_allowed_download(&self) -> bool {
        match self {
            Self::Curated(recipe) => upscale_catalog::is_allowed_upscale_url(recipe.url),
            Self::Hub { .. } => is_allowed_hub_url(&self.url()),
        }
    }

    pub(super) fn local_path(&self, models_root: &Path) -> PathBuf {
        upscale_catalog::file_path(models_root, self.file_name())
    }

    pub(super) fn is_downloaded(&self, models_root: &Path) -> bool {
        self.local_path(models_root).is_file()
    }
}

/// The id of the Hub upscaler of `file_name`.
pub(super) fn hub_id(file_name: &str) -> String {
    format!("{HUB_ID_PREFIX}{file_name}")
}

/// The name a Hub upscaler shows: its file name without `.gguf`.
pub(super) fn hub_name(file_name: &str) -> String {
    file_name
        .strip_suffix(GGUF_EXTENSION)
        .unwrap_or(file_name)
        .to_string()
}

/// The enlargement a file name states: the `4` of `4xNomos2_otf_esrgan.gguf` or of `RealESRGAN_x4plus.gguf`.
/// None when no part of the name states one.
pub(super) fn scale_of(file_name: &str) -> Option<u32> {
    file_name.split(['_', '-', '.']).find_map(scale_of_part)
}

/// The scale a part of a name states: `4x` in front (`4xNomos`) or `x4` (`x4plus`).
fn scale_of_part(part: &str) -> Option<u32> {
    let leading = part.chars().take_while(char::is_ascii_digit).count();
    if leading > 0 && part[leading..].starts_with(['x', 'X']) {
        return part[..leading].parse().ok();
    }
    let after_x = part.strip_prefix(['x', 'X'])?;
    let digits = after_x.chars().take_while(char::is_ascii_digit).count();
    if digits == 0 {
        return None;
    }
    after_x[..digits].parse().ok()
}

/// Why a file cannot be used: it does not enlarge by `UPSCALE_FACTOR`. A file whose name states no scale
/// is refused too, since its output size would be unknown. None for a usable file.
pub(super) fn unsupported_reason(file_name: &str) -> Option<&'static str> {
    (scale_of(file_name) != Some(UPSCALE_FACTOR)).then_some(UNSUPPORTED_SCALE)
}

/// Checks that `file_name` is one GGUF file at the top of the repo: plain letters, digits, `-`, `_` and
/// `.`, ending in `.gguf`, and not the name of a curated file. Returns it.
pub(super) fn validate_hub_file(file_name: &str) -> Result<&str, String> {
    let refused =
        || format!("{file_name} is not a GGUF upscaler file at the top of the Hugging Face repo.");
    let plain = file_name.len() <= MAX_FILE_NAME_LEN
        && !file_name.starts_with('.')
        && file_name
            .chars()
            .all(|c| c.is_ascii_alphanumeric() || matches!(c, '-' | '_' | '.'));
    let is_gguf = file_name.len() > GGUF_EXTENSION.len() && file_name.ends_with(GGUF_EXTENSION);
    let is_curated = upscale_catalog::RECIPES
        .iter()
        .any(|recipe| recipe.file_name() == file_name);
    if !(plain && is_gguf) || is_curated || validate_file_name(file_name).is_err() {
        return Err(refused());
    }
    Ok(file_name)
}

/// True for a download of one of the repo's GGUF files: a `resolve` URL under `HUB_RESOLVE_PREFIX` whose
/// rest is a plain file name, and nothing else (no query, no further path).
pub(super) fn is_allowed_hub_url(url: &str) -> bool {
    url.strip_prefix(HUB_RESOLVE_PREFIX)
        .is_some_and(|file_name| validate_hub_file(file_name).is_ok())
}

/// The listing entry of a remembered Hub upscaler, checking its file under `models_root`. Its licence is
/// on the repo page, since the list reads no Hub data.
pub(super) fn describe(file_name: &str, size_bytes: u64, models_root: &Path) -> UpscaleModel {
    UpscaleModel {
        id: hub_id(file_name),
        name: hub_name(file_name),
        description: HUB_DESCRIPTION.to_string(),
        license: HUB_LICENSE.to_string(),
        license_url: HUB_PAGE.to_string(),
        size_bytes,
        downloaded: upscale_catalog::file_path(models_root, file_name).is_file(),
        best_for: HUB_BEST_FOR.to_string(),
        links: ModelLinks {
            card_repo: Some(HUB_REPO.to_string()),
            source_url: HUB_PAGE.to_string(),
            docs_url: Some(ESRGAN_DOCS_URL.to_string()),
        },
        file_name: file_name.to_string(),
        tested: false,
    }
}

/// The size as the table stores it: a positive number of bytes that fits in an `i64`.
fn stored_size(size_bytes: u64) -> Result<i64, String> {
    i64::try_from(size_bytes)
        .ok()
        .filter(|size| *size > 0)
        .ok_or_else(|| "The file size must be a positive number of bytes.".to_string())
}

/// Remembers a Hub file as an upscaler and returns its id. A file already remembered returns its id
/// again. A file that is not a 4x upscaler is refused. Nothing is downloaded here.
pub(super) async fn add(
    db: &DatabaseConnection,
    file_name: &str,
    size_bytes: u64,
) -> Result<String, String> {
    let file_name = validate_hub_file(file_name)?;
    if let Some(reason) = unsupported_reason(file_name) {
        return Err(reason.to_string());
    }
    let size = stored_size(size_bytes)?;
    upscale_hub_model::Entity::insert(upscale_hub_model::ActiveModel {
        file_name: Set(file_name.to_string()),
        size_bytes: Set(size),
        added_at: Set(now_millis()),
    })
    .on_conflict(
        OnConflict::column(upscale_hub_model::Column::FileName)
            .do_nothing()
            .to_owned(),
    )
    .exec_without_returning(db)
    .await
    .map_err(|e| e.to_string())?;
    Ok(hub_id(file_name))
}

async fn find_row(
    db: &DatabaseConnection,
    file_name: &str,
) -> Result<Option<upscale_hub_model::Model>, String> {
    upscale_hub_model::Entity::find_by_id(file_name.to_string())
        .one(db)
        .await
        .map_err(|e| e.to_string())
}

/// The upscaler `model_id` names: a curated recipe, or a remembered Hub file. Any other id is an error.
pub(super) async fn resolve(db: &DatabaseConnection, model_id: &str) -> Result<Upscaler, String> {
    let Some(file_name) = model_id.strip_prefix(HUB_ID_PREFIX) else {
        return Ok(Upscaler::Curated(upscale_catalog::find_recipe(model_id)?));
    };
    find_row(db, file_name)
        .await?
        .map(|row| Upscaler::Hub {
            file_name: row.file_name,
        })
        .ok_or_else(|| format!("Unknown upscaling model: {model_id}"))
}

/// The Hub upscalers in the order they were added, as listing entries.
pub(super) async fn list_models(
    db: &DatabaseConnection,
    models_root: &Path,
) -> Result<Vec<UpscaleModel>, String> {
    let rows = upscale_hub_model::Entity::find()
        .order_by_asc(upscale_hub_model::Column::AddedAt)
        .order_by_asc(upscale_hub_model::Column::FileName)
        .all(db)
        .await
        .map_err(|e| e.to_string())?;
    rows.iter()
        .map(|row| -> Result<UpscaleModel, String> {
            let size = u64::try_from(row.size_bytes).map_err(|e| e.to_string())?;
            Ok(describe(&row.file_name, size, models_root))
        })
        .collect()
}

/// Forgets a Hub upscaler's row. A curated upscaler has no row, so nothing happens for one.
pub(super) async fn forget(db: &DatabaseConnection, upscaler: &Upscaler) -> Result<(), String> {
    let Upscaler::Hub { file_name } = upscaler else {
        return Ok(());
    };
    upscale_hub_model::Entity::delete_by_id(file_name.clone())
        .exec(db)
        .await
        .map(|_| ())
        .map_err(|e| e.to_string())
}

#[cfg(test)]
mod tests {
    use super::super::test_support::Scratch;
    use super::*;
    use crate::commands::database::{init_database, test_support::TempDb};

    async fn open(name: &str) -> (TempDb, DatabaseConnection) {
        let tmp = TempDb::new(name);
        let db = init_database(&tmp.url()).await.expect("migrations apply");
        (tmp, db)
    }

    #[test]
    fn the_scale_is_read_from_a_name_prefix_or_an_x_token() {
        for (name, scale) in [
            ("4xNomos2_otf_esrgan.gguf", Some(4)),
            ("2x-ESRGAN.gguf", Some(2)),
            ("2xPSNR.gguf", Some(2)),
            ("smbss_2x_RRDB_Animation.gguf", Some(2)),
            ("RealESRGAN_x4plus.gguf", Some(4)),
            ("RealESRGAN_x4plus_anime_6B.gguf", Some(4)),
            ("4x_foolhardy_Remacri_ExtraSmoother.gguf", Some(4)),
            ("4xUltrasharpV10.gguf", Some(4)),
            ("model.gguf", None),
            ("Model6B.gguf", None),
            ("x.gguf", None),
        ] {
            assert_eq!(scale_of(name), scale, "{name}");
        }
    }

    #[test]
    fn only_a_4x_file_is_supported() {
        assert_eq!(unsupported_reason("4xLSDIRplusC.gguf"), None);
        assert_eq!(unsupported_reason("RealESRGAN_x4plus.gguf"), None);
        assert_eq!(
            unsupported_reason("2x-ESRGAN.gguf"),
            Some(UNSUPPORTED_SCALE)
        );
        assert_eq!(unsupported_reason("model.gguf"), Some(UNSUPPORTED_SCALE));
    }

    #[test]
    fn a_hub_file_is_one_gguf_name_at_the_top_of_the_repo() {
        for name in [
            "4xNomos2_otf_esrgan.gguf",
            "RealESRGAN_x4plus.gguf",
            "a-b.c.gguf",
        ] {
            assert_eq!(validate_hub_file(name), Ok(name), "{name}");
        }
        for name in [
            "",
            ".gguf",
            "a.pth",
            "a.GGUF",
            "sub/a.gguf",
            "..\\a.gguf",
            "../a.gguf",
            ".hidden.gguf",
            "a b.gguf",
            "a?x=1.gguf",
            "a%20b.gguf",
            "4xNomos2_hq_mosr.pth",
        ] {
            assert!(validate_hub_file(name).is_err(), "{name} is accepted");
        }
        let long = format!("{}.gguf", "a".repeat(MAX_FILE_NAME_LEN));
        assert!(validate_hub_file(&long).is_err());
    }

    #[test]
    fn only_a_resolve_url_of_a_plain_gguf_file_in_the_repo_is_allowed() {
        assert!(is_allowed_hub_url(
            "https://huggingface.co/wbruna/upscalers-sdcpp-gguf/resolve/main/4xLSDIRplusC.gguf"
        ));
        for url in [
            "http://huggingface.co/wbruna/upscalers-sdcpp-gguf/resolve/main/a.gguf",
            "https://huggingface.co/other/repo/resolve/main/a.gguf",
            "https://huggingface.co/wbruna/upscalers-sdcpp-gguf/blob/main/a.gguf",
            "https://huggingface.co/wbruna/upscalers-sdcpp-gguf/resolve/main/a.gguf?download=true",
            "https://huggingface.co/wbruna/upscalers-sdcpp-gguf/resolve/main/sub/a.gguf",
            "https://huggingface.co/wbruna/upscalers-sdcpp-gguf/resolve/main/a.pth",
            "https://github.com/wbruna/upscalers-sdcpp-gguf/resolve/main/a.gguf",
        ] {
            assert!(!is_allowed_hub_url(url), "{url}");
        }
    }

    #[test]
    fn a_hub_upscaler_downloads_from_the_repo_and_a_curated_one_keeps_its_github_rule() {
        let hub = Upscaler::Hub {
            file_name: "4xLSDIRplusC.gguf".to_string(),
        };
        assert_eq!(hub.id(), "hub:4xLSDIRplusC.gguf");
        assert_eq!(
            hub.url(),
            "https://huggingface.co/wbruna/upscalers-sdcpp-gguf/resolve/main/4xLSDIRplusC.gguf"
        );
        assert!(hub.is_allowed_download());

        let curated =
            Upscaler::Curated(upscale_catalog::find_recipe("realesrgan-x4plus").expect("x4plus"));
        assert!(curated.is_allowed_download());
        assert!(!is_allowed_hub_url(
            "https://github.com/xinntao/Real-ESRGAN/releases/download/v1/a.pth"
        ));
    }

    #[test]
    fn a_hub_upscaler_lists_its_repo_and_is_untested() {
        let scratch = Scratch::new("upscale-hub-describe");
        let model = describe("4xLSDIRplusC.gguf", 66_845_536, scratch.path());
        let json = serde_json::to_value(&model).expect("json");
        assert_eq!(json["id"], "hub:4xLSDIRplusC.gguf");
        assert_eq!(json["name"], "4xLSDIRplusC");
        assert_eq!(json["fileName"], "4xLSDIRplusC.gguf");
        assert_eq!(json["sizeBytes"], 66_845_536u64);
        assert_eq!(json["downloaded"], false);
        assert_eq!(json["tested"], false);
        assert_eq!(json["licenseUrl"], HUB_PAGE);
        assert_eq!(json["links"]["cardRepo"], HUB_REPO);
        assert_eq!(json.as_object().expect("object").len(), 11);
    }

    #[test]
    fn a_hub_upscaler_is_downloaded_when_its_file_is_under_the_upscalers_folder() {
        let scratch = Scratch::new("upscale-hub-on-disk");
        let model = describe("4xLSDIRplusC.gguf", 1, scratch.path());
        assert!(!model.downloaded);
        let path = upscale_catalog::file_path(scratch.path(), "4xLSDIRplusC.gguf");
        std::fs::create_dir_all(path.parent().expect("parent")).expect("folder");
        std::fs::write(&path, b"gguf").expect("file");
        assert!(describe("4xLSDIRplusC.gguf", 1, scratch.path()).downloaded);
    }

    #[tokio::test]
    async fn adding_a_4x_file_twice_stores_one_row_and_resolves() {
        let (_tmp, db) = open("upscale-hub-add").await;
        let id = add(&db, "4xLSDIRplusC.gguf", 66_845_536)
            .await
            .expect("add");
        assert_eq!(id, "hub:4xLSDIRplusC.gguf");
        assert_eq!(
            add(&db, "4xLSDIRplusC.gguf", 66_845_536)
                .await
                .expect("again"),
            id
        );
        let upscaler = resolve(&db, &id).await.expect("resolves");
        assert_eq!(upscaler.file_name(), "4xLSDIRplusC.gguf");
        let scratch = Scratch::new("upscale-hub-list");
        let listed = list_models(&db, scratch.path()).await.expect("list");
        assert_eq!(listed.len(), 1);
        assert_eq!(listed[0].id, id);
    }

    #[tokio::test]
    async fn a_2x_or_badly_named_file_is_refused_and_stores_nothing() {
        let (_tmp, db) = open("upscale-hub-refuse").await;
        let two_x = add(&db, "2x-ESRGAN.gguf", 66_697_696)
            .await
            .expect_err("2x");
        assert_eq!(two_x, UNSUPPORTED_SCALE);
        assert!(add(&db, "../4x.gguf", 5).await.is_err());
        assert!(add(&db, "4xLSDIRplusC.gguf", 0).await.is_err());
        assert!(add(&db, "4xLSDIRplusC.pth", 5).await.is_err());
        let scratch = Scratch::new("upscale-hub-refuse-list");
        assert!(list_models(&db, scratch.path())
            .await
            .expect("list")
            .is_empty());
    }

    #[tokio::test]
    async fn only_a_remembered_hub_id_resolves_and_forgetting_removes_it() {
        let (_tmp, db) = open("upscale-hub-resolve").await;
        assert!(resolve(&db, "hub:4xLSDIRplusC.gguf").await.is_err());
        let id = add(&db, "4xLSDIRplusC.gguf", 5).await.expect("add");
        let upscaler = resolve(&db, &id).await.expect("resolves");
        forget(&db, &upscaler).await.expect("forget");
        assert!(resolve(&db, &id).await.is_err());
        forget(&db, &upscaler)
            .await
            .expect("forgetting twice is fine");
        assert_eq!(
            resolve(&db, "realesrgan-x4plus")
                .await
                .expect("curated")
                .id(),
            "realesrgan-x4plus"
        );
        assert!(resolve(&db, "hub:").await.is_err());
    }

    #[tokio::test]
    async fn the_list_keeps_the_added_order() {
        let (_tmp, db) = open("upscale-hub-order").await;
        for (file, added_at) in [("z-4x.gguf", 1), ("a-4x.gguf", 2)] {
            upscale_hub_model::Entity::insert(upscale_hub_model::ActiveModel {
                file_name: Set(file.to_string()),
                size_bytes: Set(5),
                added_at: Set(added_at),
            })
            .exec(&db)
            .await
            .expect("insert");
        }
        let scratch = Scratch::new("upscale-hub-order-list");
        let ids: Vec<String> = list_models(&db, scratch.path())
            .await
            .expect("list")
            .into_iter()
            .map(|model| model.id)
            .collect();
        assert_eq!(ids, ["hub:z-4x.gguf", "hub:a-4x.gguf"]);
    }
}
