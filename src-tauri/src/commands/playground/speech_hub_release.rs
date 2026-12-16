//! The release assets the Playground lists as Hub models: the sherpa-onnx `asr-models` release (speech to
//! text), `tts-models` (text to speech) and the two audio releases (`speech-enhancement-models` and
//! `source-separation-models`). Each release is read with one GitHub request, whose `assets` list holds
//! every asset of the release. The list of a release is cached in memory for an hour, so a browse costs
//! one request per release against the anonymous limit of 60 an hour. Failures are not cached.

use std::collections::HashMap;
use std::sync::Mutex;
use std::time::{Duration, Instant};

use serde::Serialize;

use super::audio_catalog::{SOURCE_SEPARATION_TAG, SPEECH_ENHANCEMENT_TAG};
use super::speech_catalog::{SHERPA_REPO, SPEECH_RECOGNITION_TAG, SPEECH_SYNTHESIS_TAG};
use super::speech_hub::model_id_for_asset;
use super::speech_hub_classify::{self, HubFamily, HubKind, ARCHIVE_ENDING, ONNX_ENDING};
use crate::commands::constants::{GITHUB_TIMEOUT_SECS, RUNTIME_RELEASE_CACHE_SECS};
use crate::commands::runtimes::release::github_client;

/// One speech model a release offers, as the Playground lists it. `engine` and `engineLabel` are None,
/// and `unsupportedReason` says why, when the asset cannot run.
#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SpeechRelease {
    pub asset_name: String,
    pub name: String,
    pub size_bytes: u64,
    pub download_count: u64,
    pub updated_at: String,
    pub engine: Option<HubFamily>,
    pub engine_label: Option<&'static str>,
    pub unsupported_reason: Option<&'static str>,
    pub model_id: String,
}

impl SpeechRelease {
    fn from_asset(asset: RemoteAsset) -> Self {
        let (engine, unsupported_reason) = match speech_hub_classify::classify(&asset.name) {
            Ok(family) => (Some(family), None),
            Err(reason) => (None, Some(reason)),
        };
        Self {
            name: speech_hub_classify::display_name(&asset.name),
            model_id: model_id_for_asset(&asset.name),
            asset_name: asset.name,
            size_bytes: asset.size_bytes,
            download_count: asset.download_count,
            updated_at: asset.updated_at,
            engine,
            engine_label: engine.map(HubFamily::label),
            unsupported_reason,
        }
    }
}

/// One asset of a release, as GitHub lists it.
#[derive(Debug, Clone, PartialEq)]
pub(super) struct RemoteAsset {
    pub name: String,
    pub size_bytes: u64,
    pub download_count: u64,
    pub updated_at: String,
}

/// A release the Playground reads and the file endings it lists from it.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub(super) struct Source {
    pub tag: &'static str,
    pub endings: &'static [&'static str],
}

const STT_SOURCES: &[Source] = &[Source {
    tag: SPEECH_RECOGNITION_TAG,
    endings: &[ARCHIVE_ENDING],
}];
const TTS_SOURCES: &[Source] = &[Source {
    tag: SPEECH_SYNTHESIS_TAG,
    endings: &[ARCHIVE_ENDING],
}];
const AUDIO_SOURCES: &[Source] = &[
    Source {
        tag: SPEECH_ENHANCEMENT_TAG,
        endings: &[ONNX_ENDING, ARCHIVE_ENDING],
    },
    Source {
        tag: SOURCE_SEPARATION_TAG,
        endings: &[ONNX_ENDING, ARCHIVE_ENDING],
    },
];

/// The releases a list reads: one for speech to text and for text to speech, both audio releases for
/// the audio list.
pub(super) fn sources(kind: HubKind) -> &'static [Source] {
    match kind {
        HubKind::Stt => STT_SOURCES,
        HubKind::Tts => TTS_SOURCES,
        HubKind::Audio => AUDIO_SOURCES,
    }
}

/// The assets of each release, read once and kept for an hour. Only a successful read is kept.
#[derive(Default)]
pub struct SpeechReleaseCache {
    entries: Mutex<HashMap<&'static str, (Instant, Vec<RemoteAsset>)>>,
}

impl SpeechReleaseCache {
    /// The cached assets of `tag` while they are under an hour old.
    fn fresh(&self, tag: &str) -> Option<Vec<RemoteAsset>> {
        // A poisoned lock only means nothing is cached; the caller then reads GitHub again.
        let entries = self.entries.lock().ok()?;
        let (read_at, assets) = entries.get(tag)?;
        (read_at.elapsed() < Duration::from_secs(RUNTIME_RELEASE_CACHE_SECS))
            .then(|| assets.clone())
    }

    fn store(&self, tag: &'static str, assets: &[RemoteAsset]) {
        if let Ok(mut entries) = self.entries.lock() {
            entries.insert(tag, (Instant::now(), assets.to_vec()));
        }
    }
}

/// Where the list of assets comes from: the cache while it is fresh, or GitHub read again.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub(super) enum AssetSource {
    Cache,
    GitHub,
}

/// The models of the lists `kind` covers, in the order GitHub lists each release's assets.
pub(super) async fn list(
    cache: &SpeechReleaseCache,
    kind: HubKind,
    source: AssetSource,
) -> Result<Vec<SpeechRelease>, String> {
    let mut releases = Vec::new();
    for release in sources(kind) {
        let cached = match source {
            AssetSource::Cache => cache.fresh(release.tag),
            AssetSource::GitHub => None,
        };
        let assets = match cached {
            Some(assets) => assets,
            None => {
                let assets = fetch_assets(release).await?;
                cache.store(release.tag, &assets);
                assets
            }
        };
        releases.extend(assets.into_iter().map(SpeechRelease::from_asset));
    }
    Ok(releases)
}

/// Read the assets of one release tag. The release is looked up by tag, and its `assets` list is kept
/// when its name ends in one of the release's endings.
async fn fetch_assets(release: &Source) -> Result<Vec<RemoteAsset>, String> {
    let client = github_client(GITHUB_TIMEOUT_SECS)?;
    let json = get_json(
        &client,
        &format!(
            "https://api.github.com/repos/{SHERPA_REPO}/releases/tags/{}",
            release.tag
        ),
    )
    .await?;
    let entries = json
        .get("assets")
        .and_then(serde_json::Value::as_array)
        .ok_or_else(|| "GitHub release has no asset list".to_string())?;
    Ok(entries
        .iter()
        .filter_map(|entry| parse_asset(entry, release.endings))
        .collect())
}

/// One entry of the assets list. Only an asset whose name ends in one of `endings` is kept.
fn parse_asset(entry: &serde_json::Value, endings: &[&str]) -> Option<RemoteAsset> {
    let name = entry.get("name")?.as_str()?;
    if !endings.iter().any(|ending| name.ends_with(ending)) {
        return None;
    }
    Some(RemoteAsset {
        name: name.to_string(),
        size_bytes: entry
            .get("size")
            .and_then(serde_json::Value::as_u64)
            .unwrap_or(0),
        download_count: entry
            .get("download_count")
            .and_then(serde_json::Value::as_u64)
            .unwrap_or(0),
        updated_at: entry
            .get("updated_at")
            .and_then(serde_json::Value::as_str)
            .unwrap_or_default()
            .to_string(),
    })
}

/// GET a GitHub API URL as JSON. A request that never got an answer is reported as offline or as a
/// timeout, in words the webview classifies; a rate limit and any other status keep their HTTP code.
async fn get_json(client: &reqwest::Client, url: &str) -> Result<serde_json::Value, String> {
    let response = client.get(url).send().await.map_err(|e| {
        if e.is_timeout() {
            "GitHub request timed out. Try again.".to_string()
        } else {
            format!("Failed to reach GitHub releases: {e}")
        }
    })?;
    let status = response.status();
    if status.as_u16() == 429 || is_exhausted(&response) {
        return Err(format!(
            "GitHub rate limit reached (HTTP {}). Wait a while and try again.",
            status.as_u16()
        ));
    }
    if !status.is_success() {
        return Err(format!("GitHub API returned HTTP {}", status.as_u16()));
    }
    response
        .json()
        .await
        .map_err(|e| format!("Failed to parse GitHub release: {e}"))
}

/// True when GitHub says the anonymous quota is used up: a 403 with no requests left.
fn is_exhausted(response: &reqwest::Response) -> bool {
    response.status().as_u16() == 403
        && response
            .headers()
            .get("x-ratelimit-remaining")
            .and_then(|value| value.to_str().ok())
            == Some("0")
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    fn remote(name: &str) -> RemoteAsset {
        RemoteAsset {
            name: name.to_string(),
            size_bytes: 5,
            download_count: 1,
            updated_at: "t".to_string(),
        }
    }

    #[test]
    fn only_the_endings_of_a_release_are_kept_and_their_fields_are_read() {
        let kept = parse_asset(
            &json!({
                "name": "sherpa-onnx-whisper-tiny.en.tar.bz2",
                "size": 118_071_777,
                "download_count": 42,
                "updated_at": "2025-01-02T03:04:05Z"
            }),
            &[ARCHIVE_ENDING],
        )
        .expect("kept");
        assert_eq!(kept.name, "sherpa-onnx-whisper-tiny.en.tar.bz2");
        assert_eq!(kept.size_bytes, 118_071_777);
        assert_eq!(kept.download_count, 42);
        assert_eq!(kept.updated_at, "2025-01-02T03:04:05Z");

        assert!(parse_asset(&json!({"name": "silero_vad.onnx"}), &[ARCHIVE_ENDING]).is_none());
        assert!(parse_asset(&json!({"name": "a.txt"}), &[ARCHIVE_ENDING, ONNX_ENDING]).is_none());
        assert!(parse_asset(&json!({"size": 1}), &[ARCHIVE_ENDING]).is_none());
        assert!(parse_asset(&json!({"name": "gtcrn_simple.onnx"}), &[ONNX_ENDING]).is_some());
    }

    #[test]
    fn a_missing_number_reads_as_zero() {
        let asset = parse_asset(&json!({"name": "a.tar.bz2"}), &[ARCHIVE_ENDING]).expect("kept");
        assert_eq!(asset.size_bytes, 0);
        assert_eq!(asset.download_count, 0);
        assert_eq!(asset.updated_at, "");
    }

    #[test]
    fn each_list_reads_its_releases_and_the_audio_list_reads_both_audio_tags() {
        let tags = |kind| -> Vec<&'static str> { sources(kind).iter().map(|s| s.tag).collect() };
        assert_eq!(tags(HubKind::Stt), ["asr-models"]);
        assert_eq!(tags(HubKind::Tts), ["tts-models"]);
        assert_eq!(
            tags(HubKind::Audio),
            ["speech-enhancement-models", "source-separation-models"]
        );
    }

    #[test]
    fn a_supported_asset_lists_its_engine_and_label_and_no_reason() {
        let release = SpeechRelease::from_asset(remote("sherpa-onnx-whisper-tiny.tar.bz2"));
        assert_eq!(release.engine, Some(HubFamily::Whisper));
        assert_eq!(release.engine_label, Some("Whisper"));
        assert_eq!(release.unsupported_reason, None);
        assert_eq!(release.model_id, "hub:sherpa-onnx-whisper-tiny");
        assert_eq!(release.name, "Whisper tiny");
    }

    #[test]
    fn an_unsupported_asset_lists_no_engine_and_its_reason() {
        let release = SpeechRelease::from_asset(remote(
            "sherpa-onnx-streaming-zipformer-en-2023-06-26.tar.bz2",
        ));
        assert_eq!(release.engine, None);
        assert_eq!(release.engine_label, None);
        assert_eq!(
            release.unsupported_reason,
            Some("Streaming models are not supported")
        );
    }

    #[test]
    fn a_curated_asset_is_listed_as_supported_under_its_curated_id() {
        let release = SpeechRelease::from_asset(remote("matcha-icefall-en_US-ljspeech.tar.bz2"));
        assert_eq!(release.engine_label, Some("Matcha"));
        assert_eq!(release.unsupported_reason, None);
        assert_eq!(release.model_id, "matcha-ljspeech");
    }

    #[test]
    fn a_curated_asset_keeps_the_curated_id() {
        let release = SpeechRelease::from_asset(remote("sherpa-onnx-whisper-tiny.en.tar.bz2"));
        assert_eq!(release.model_id, "whisper-tiny-en");
    }

    #[test]
    fn the_release_serialises_with_the_camel_case_contract() {
        let release = SpeechRelease::from_asset(RemoteAsset {
            name: "vits-piper-en_US-amy-low.tar.bz2".to_string(),
            size_bytes: 9,
            download_count: 3,
            updated_at: "2026-01-01T00:00:00Z".to_string(),
        });
        let json = serde_json::to_value(&release).expect("json");
        assert_eq!(json["assetName"], "vits-piper-en_US-amy-low.tar.bz2");
        assert_eq!(json["sizeBytes"], 9);
        assert_eq!(json["downloadCount"], 3);
        assert_eq!(json["updatedAt"], "2026-01-01T00:00:00Z");
        assert_eq!(json["engine"], "vits");
        assert_eq!(json["engineLabel"], "Piper / VITS");
        assert!(json["unsupportedReason"].is_null());
        assert_eq!(json["modelId"], "hub:vits-piper-en_US-amy-low");
    }

    #[test]
    fn a_refused_asset_serialises_with_null_engine_fields() {
        let release = SpeechRelease::from_asset(remote("vits-coqui-en-ljspeech.tar.bz2"));
        let json = serde_json::to_value(&release).expect("json");
        assert!(json["engine"].is_null());
        assert!(json["engineLabel"].is_null());
        assert_eq!(json["unsupportedReason"], "Model type not supported yet");
    }

    #[test]
    fn the_cache_keeps_each_release_separately_and_nothing_before_it() {
        let cache = SpeechReleaseCache::default();
        assert!(cache.fresh("tts-models").is_none());
        let asset = remote("a.tar.bz2");
        cache.store("tts-models", std::slice::from_ref(&asset));
        assert_eq!(cache.fresh("tts-models"), Some(vec![asset]));
        assert!(cache.fresh("asr-models").is_none());
    }
}
