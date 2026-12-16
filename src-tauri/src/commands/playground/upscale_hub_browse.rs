//! The GGUF upscalers of the Hugging Face repo `wbruna/upscalers-sdcpp-gguf`, listed for the Playground's
//! add dialog. The files come from the repo's file tree; each file's licence and original page come from
//! the README's table. The list is cached for an hour. A failure is not cached, and neither is a list
//! whose README could not be read, so a retry goes back to the Hub. A missing README leaves the licence
//! and link null.

use std::collections::HashMap;
use std::sync::Mutex;
use std::time::{Duration, Instant};

use serde::Serialize;

use super::upscale_hub::{
    hub_id, hub_name, scale_of, unsupported_reason, validate_hub_file, HUB_REPO,
};
use crate::commands::constants::{HUGGING_FACE_TIMEOUT_SECS, RUNTIME_RELEASE_CACHE_SECS};

/// One GGUF upscaler of the repo, as the Playground's add dialog lists it. `unsupportedReason` says why a
/// file cannot be added, when it cannot. `license` and `originalUrl` are None when the README has no row
/// for the file.
#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct UpscaleHubModel {
    pub file_name: String,
    pub name: String,
    pub size_bytes: u64,
    pub scale: Option<u32>,
    pub license: Option<String>,
    pub original_url: Option<String>,
    pub unsupported_reason: Option<&'static str>,
    pub model_id: String,
}

/// A file of the repo's top folder, as its file tree lists it.
#[derive(Debug, Clone, PartialEq)]
struct RepoFile {
    name: String,
    size_bytes: u64,
}

/// One row of the README's table: the licence and the original page of the file it links.
#[derive(Debug, Clone, Default, PartialEq)]
struct ReadmeRow {
    license: Option<String>,
    original_url: Option<String>,
}

/// The last list read from the Hub, kept for an hour. Only a settled read is kept.
#[derive(Default)]
pub struct UpscaleHubCache {
    entry: Mutex<Option<(Instant, Vec<UpscaleHubModel>)>>,
}

impl UpscaleHubCache {
    /// The cached list while it is under an hour old.
    fn fresh(&self) -> Option<Vec<UpscaleHubModel>> {
        // A poisoned lock only means nothing is cached; the caller then reads the Hub again.
        let entry = self.entry.lock().ok()?;
        let (read_at, models) = entry.as_ref()?;
        (read_at.elapsed() < Duration::from_secs(RUNTIME_RELEASE_CACHE_SECS))
            .then(|| models.clone())
    }

    fn store(&self, models: &[UpscaleHubModel]) {
        if let Ok(mut entry) = self.entry.lock() {
            *entry = Some((Instant::now(), models.to_vec()));
        }
    }
}

/// The GGUF upscalers of the repo, in the order its file tree lists them. `refresh` reads the Hub again;
/// otherwise a list read within the hour is returned. Fails when the Hub cannot be reached, is rate
/// limited or does not answer in time, or its file tree is not a list.
pub(super) async fn list(
    cache: &UpscaleHubCache,
    refresh: bool,
) -> Result<Vec<UpscaleHubModel>, String> {
    if !refresh {
        if let Some(models) = cache.fresh() {
            return Ok(models);
        }
    }
    let client = hub_client()?;
    let tree = get_text(&client, &tree_url())
        .await?
        .ok_or_else(|| format!("Hugging Face has no file list for {HUB_REPO}"))?;
    let files = parse_tree(&tree)?;
    // A README that cannot be read leaves the licence and link null, and the list is not kept.
    let (readme, settled) = match get_text(&client, &readme_url()).await {
        Ok(text) => (
            text.as_deref().map(parse_readme_table).unwrap_or_default(),
            true,
        ),
        Err(_) => (HashMap::new(), false),
    };
    let models: Vec<UpscaleHubModel> = files
        .into_iter()
        .map(|file| describe(file, &readme))
        .collect();
    if settled {
        cache.store(&models);
    }
    Ok(models)
}

fn tree_url() -> String {
    format!("https://huggingface.co/api/models/{HUB_REPO}/tree/main")
}

fn readme_url() -> String {
    format!("https://huggingface.co/{HUB_REPO}/raw/main/README.md")
}

fn hub_client() -> Result<reqwest::Client, String> {
    reqwest::Client::builder()
        .user_agent("LocalGenie/0.1")
        .timeout(Duration::from_secs(HUGGING_FACE_TIMEOUT_SECS))
        .build()
        .map_err(|e| format!("Failed to build HTTP client: {e}"))
}

/// GET a Hugging Face URL as text. Returns None for a 404, which means the file is not there. A request
/// that never got an answer is "Failed to reach Hugging Face"; a rate limit and any other status keep
/// their HTTP code.
async fn get_text(client: &reqwest::Client, url: &str) -> Result<Option<String>, String> {
    let response = client
        .get(url)
        .send()
        .await
        .map_err(|e| reach_message(e.is_timeout(), &e.to_string()))?;
    let code = response.status().as_u16();
    if code == 404 {
        return Ok(None);
    }
    if code == 429 {
        return Err(
            "Hugging Face rate limit reached (HTTP 429). Wait a while and try again.".into(),
        );
    }
    if !response.status().is_success() {
        return Err(format!("Hugging Face returned HTTP {code}"));
    }
    response
        .text()
        .await
        .map(Some)
        .map_err(|e| reach_message(e.is_timeout(), &e.to_string()))
}

/// The error for a request that never got a full answer. It starts with "Failed to reach Hugging Face" so
/// the webview reads it as offline, and keeps the cause after it.
fn reach_message(timed_out: bool, cause: &str) -> String {
    if timed_out {
        "Failed to reach Hugging Face: the request timed out. Try again.".to_string()
    } else {
        format!("Failed to reach Hugging Face: {cause}")
    }
}

/// The repo's files at its top folder that can be added: GGUF names with a size. Other entries are
/// left out, as are files of unknown size.
fn parse_tree(text: &str) -> Result<Vec<RepoFile>, String> {
    let json: serde_json::Value = serde_json::from_str(text)
        .map_err(|e| format!("Failed to parse the Hugging Face file list: {e}"))?;
    let entries = json
        .as_array()
        .ok_or_else(|| "The Hugging Face file list is not a list".to_string())?;
    Ok(entries.iter().filter_map(repo_file).collect())
}

fn repo_file(entry: &serde_json::Value) -> Option<RepoFile> {
    if entry.get("type")?.as_str()? != "file" {
        return None;
    }
    let name = entry.get("path")?.as_str()?;
    if name.contains('/') || validate_hub_file(name).is_err() {
        return None;
    }
    // The size is the file's own, or its LFS size when the tree leaves the file's own at zero.
    let size_bytes = [entry.get("size"), entry.pointer("/lfs/size")]
        .into_iter()
        .flatten()
        .find_map(|size| size.as_u64().filter(|size| *size > 0))?;
    Some(RepoFile {
        name: name.to_string(),
        size_bytes,
    })
}

/// The rows of the README's table, keyed by the GGUF file each row links. A row that links two files
/// gives both the same licence and link.
fn parse_readme_table(text: &str) -> HashMap<String, ReadmeRow> {
    let mut rows = HashMap::new();
    for line in text
        .lines()
        .map(str::trim)
        .filter(|line| line.starts_with('|'))
    {
        let cells: Vec<&str> = line.trim_matches('|').split('|').map(str::trim).collect();
        let [_, files, original, license] = cells.as_slice() else {
            continue;
        };
        let row = ReadmeRow {
            license: non_empty(license),
            original_url: https_url(original),
        };
        for file in linked_files(files) {
            rows.entry(file).or_insert_with(|| row.clone());
        }
    }
    rows
}

/// The GGUF files a README cell links: each `](./<file>)` target that is a valid Hub file name.
fn linked_files(cell: &str) -> Vec<String> {
    cell.split("](./")
        .skip(1)
        .filter_map(|rest| rest.split_once(')').map(|(name, _)| name))
        .filter(|name| validate_hub_file(name).is_ok())
        .map(str::to_string)
        .collect()
}

fn non_empty(text: &str) -> Option<String> {
    (!text.is_empty()).then(|| text.to_string())
}

/// A link the list shows: an `https` address with no spaces in it.
fn https_url(text: &str) -> Option<String> {
    (text.starts_with("https://") && !text.contains(char::is_whitespace)).then(|| text.to_string())
}

fn describe(file: RepoFile, readme: &HashMap<String, ReadmeRow>) -> UpscaleHubModel {
    let row = readme.get(&file.name);
    UpscaleHubModel {
        model_id: hub_id(&file.name),
        name: hub_name(&file.name),
        size_bytes: file.size_bytes,
        scale: scale_of(&file.name),
        license: row.and_then(|row| row.license.clone()),
        original_url: row.and_then(|row| row.original_url.clone()),
        unsupported_reason: unsupported_reason(&file.name),
        file_name: file.name,
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    /// The table rows of the repo's README, as they are written.
    const README: &str = "# Upscalers\n\
| | GGUF | original | license |\n\
|:---:|:---|:---|:---|\n\
| 2x | [2x-ESRGAN.gguf](./2x-ESRGAN.gguf) | https://openmodeldb.info/models/2x-ESRGAN | Apache-2.0 |\n\
| 4x | [4x_foolhardy_Remacri_ExtraSmoother.gguf](./4x_foolhardy_Remacri_ExtraSmoother.gguf)<br>[4x_foolhardy_Remacri.gguf](./4x_foolhardy_Remacri.gguf)  | https://openmodeldb.info/models/4x-Remacri | CC-BY-NC-SA-4.0 |\n\
| 4x | [4xUltrasharpV10.gguf](./4xUltrasharpV10.gguf) |not a link | |\n";

    #[test]
    fn the_tree_keeps_the_top_gguf_files_with_a_size() {
        let tree = json!([
            {"type": "file", "path": ".gitattributes", "size": 2532},
            {"type": "file", "path": "2x-ESRGAN.gguf", "size": 66697696},
            {"type": "file", "path": "4xNomos2_otf_esrgan.gguf", "size": 0, "lfs": {"size": 33449568}},
            {"type": "file", "path": "Upper.GGUF", "size": 5},
            {"type": "file", "path": "sub/a.gguf", "size": 5},
            {"type": "directory", "path": "old", "size": 0},
            {"type": "file", "path": "4xUnsized.gguf"},
            {"type": "file", "path": "README.md", "size": 2994}
        ]);
        let files = parse_tree(&tree.to_string()).expect("tree");
        let names: Vec<(&str, u64)> = files
            .iter()
            .map(|file| (file.name.as_str(), file.size_bytes))
            .collect();
        assert_eq!(
            names,
            [
                ("2x-ESRGAN.gguf", 66697696),
                ("4xNomos2_otf_esrgan.gguf", 33449568)
            ]
        );
    }

    #[test]
    fn a_tree_that_is_not_a_list_is_an_error() {
        assert!(parse_tree("{\"error\": 1}").is_err());
        assert!(parse_tree("not json").is_err());
    }

    #[test]
    fn the_readme_table_gives_each_linked_file_its_licence_and_link() {
        let rows = parse_readme_table(README);
        let two_x = rows.get("2x-ESRGAN.gguf").expect("2x row");
        assert_eq!(two_x.license.as_deref(), Some("Apache-2.0"));
        assert_eq!(
            two_x.original_url.as_deref(),
            Some("https://openmodeldb.info/models/2x-ESRGAN")
        );
        let both = rows.get("4x_foolhardy_Remacri.gguf").expect("second file");
        assert_eq!(both.license.as_deref(), Some("CC-BY-NC-SA-4.0"));
        assert_eq!(
            rows.get("4x_foolhardy_Remacri_ExtraSmoother.gguf"),
            Some(both)
        );
    }

    #[test]
    fn a_row_without_a_link_or_licence_gives_none_and_the_header_gives_nothing() {
        let rows = parse_readme_table(README);
        let bad = rows.get("4xUltrasharpV10.gguf").expect("row");
        assert_eq!(bad.original_url, None, "not https");
        assert_eq!(bad.license, None, "empty licence");
        assert!(!rows.contains_key("GGUF"));
        assert_eq!(rows.len(), 4);
        assert!(parse_readme_table("no table here").is_empty());
    }

    #[test]
    fn a_listed_file_carries_its_readme_row_and_its_support() {
        let rows = parse_readme_table(README);
        let two_x = describe(
            RepoFile {
                name: "2x-ESRGAN.gguf".into(),
                size_bytes: 9,
            },
            &rows,
        );
        assert_eq!(two_x.model_id, "hub:2x-ESRGAN.gguf");
        assert_eq!(two_x.name, "2x-ESRGAN");
        assert_eq!(two_x.scale, Some(2));
        assert_eq!(
            two_x.unsupported_reason,
            Some(super::super::upscale_hub::UNSUPPORTED_SCALE)
        );
        assert_eq!(two_x.license.as_deref(), Some("Apache-2.0"));

        let unlisted = describe(
            RepoFile {
                name: "4xNew.gguf".into(),
                size_bytes: 9,
            },
            &rows,
        );
        assert_eq!(unlisted.scale, Some(4));
        assert_eq!(unlisted.unsupported_reason, None);
        assert_eq!(unlisted.license, None);
        assert_eq!(unlisted.original_url, None);
    }

    #[test]
    fn the_listing_serialises_with_the_camel_case_contract() {
        let model = describe(
            RepoFile {
                name: "RealESRGAN_x4plus.gguf".into(),
                size_bytes: 66_839_328,
            },
            &HashMap::new(),
        );
        let json = serde_json::to_value(&model).expect("json");
        assert_eq!(json["fileName"], "RealESRGAN_x4plus.gguf");
        assert_eq!(json["sizeBytes"], 66_839_328u64);
        assert_eq!(json["scale"], 4);
        assert!(json["license"].is_null());
        assert!(json["originalUrl"].is_null());
        assert!(json["unsupportedReason"].is_null());
        assert_eq!(json["modelId"], "hub:RealESRGAN_x4plus.gguf");
        assert_eq!(json.as_object().expect("object").len(), 8);
    }

    #[test]
    fn an_unreachable_hub_is_reported_as_offline_and_a_timeout_as_a_timeout() {
        let offline = reach_message(false, "dns error");
        assert!(
            offline.starts_with("Failed to reach Hugging Face"),
            "{offline}"
        );
        assert!(offline.ends_with("dns error"), "{offline}");
        let slow = reach_message(true, "operation timed out");
        assert!(slow.starts_with("Failed to reach Hugging Face"), "{slow}");
        assert!(slow.contains("timed out"), "{slow}");
    }

    #[test]
    fn a_new_cache_holds_nothing() {
        let cache = UpscaleHubCache::default();
        assert!(cache.fresh().is_none());
        let model = describe(
            RepoFile {
                name: "4xA.gguf".into(),
                size_bytes: 1,
            },
            &HashMap::new(),
        );
        cache.store(std::slice::from_ref(&model));
        assert_eq!(cache.fresh(), Some(vec![model]));
    }
}
