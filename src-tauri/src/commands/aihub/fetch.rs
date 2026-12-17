//! Reads from the AI Hub: the bucket and GitHub URLs, the error that tells offline from other
//! failures, batching of probes and reads, and the cached protobuf bodies.

use std::future::Future;
use std::sync::Arc;

use futures_util::{stream, StreamExt};
use prost::Message;

use super::cache::AihubCache;
use super::version::resolve_version;
use crate::aihub_proto::{ManifestModelEntry, ModelInfo, ModelReleaseAssets, ReleaseManifest};
use crate::commands::constants::AIHUB_TIMEOUT_SECS;

pub(super) const AIHUB_BASE: &str =
    "https://qaihub-public-assets.s3.us-west-2.amazonaws.com/qai-hub-models";
pub(super) const README_BASE: &str = "https://raw.githubusercontent.com/qualcomm/ai-hub-models";

/// Message when the AI Hub gets no answer at all. The cause is appended after it (see `FetchError`).
pub(super) const AIHUB_UNREACHABLE: &str =
    "Could not reach the Qualcomm AI Hub. Check your internet connection.";

/// Decoded model info for one model. The bytes come through the body cache.
pub(super) async fn read_model_info(
    client: &reqwest::Client,
    cache: &AihubCache,
    id: &str,
    info_url: &str,
) -> Result<ModelInfo, FetchError> {
    let url = require_https(info_url).map_err(FetchError::Other)?;
    let info_bytes = cached_bytes(client, cache, url).await?;
    ModelInfo::decode(info_bytes.as_slice())
        .map_err(|e| FetchError::Other(format!("Could not read AI Hub model info for {id}: {e}")))
}

pub(super) async fn fetch_release_assets(
    client: &reqwest::Client,
    cache: &AihubCache,
    url: &str,
    id: &str,
) -> Result<ModelReleaseAssets, FetchError> {
    let url = require_https(url).map_err(FetchError::Other)?;
    let bytes = cached_bytes(client, cache, url).await?;
    ModelReleaseAssets::decode(bytes.as_slice()).map_err(|e| {
        FetchError::Other(format!(
            "Could not read AI Hub release assets for {id}: {e}"
        ))
    })
}

pub(super) fn manifest_url(version: &str) -> String {
    format!("{AIHUB_BASE}/releases/v{version}/manifest.pb")
}

pub(super) fn readme_url(version: &str, id: &str) -> String {
    format!("{README_BASE}/v{version}/src/qai_hub_models/models/{id}/README.md")
}

/// Model ids are folder names in the AI Hub repo. Anything else is refused before it reaches a URL.
pub(super) fn validate_model_id(id: &str) -> Result<(), String> {
    let ok = !id.is_empty()
        && id.len() <= 100
        && id
            .chars()
            .all(|c| c.is_ascii_alphanumeric() || c == '_' || c == '-' || c == '.')
        && !id.contains("..");
    if ok {
        Ok(())
    } else {
        Err(format!("Invalid AI Hub model id: {id}"))
    }
}

/// Manifest URLs come from the catalog; only https is followed.
pub(super) fn require_https(url: &str) -> Result<&str, String> {
    if url.starts_with("https://") {
        Ok(url)
    } else {
        Err(format!("Refusing non-https AI Hub URL: {url}"))
    }
}

pub(super) fn find_entry<'a>(
    manifest: &'a ReleaseManifest,
    id: &str,
) -> Result<&'a ManifestModelEntry, String> {
    manifest
        .models
        .iter()
        .find(|m| m.id == id)
        .ok_or_else(|| format!("{id} is not in the AI Hub catalog"))
}

pub(super) async fn load_manifest(
    client: &reqwest::Client,
    cache: &AihubCache,
) -> Result<ReleaseManifest, FetchError> {
    let version = resolve_version(client, cache).await?;
    let bytes = cached_bytes(client, cache, &manifest_url(&version)).await?;
    ReleaseManifest::decode(bytes.as_slice())
        .map_err(|e| FetchError::Other(format!("Could not read the AI Hub manifest: {e}")))
}

/// Why a read from the AI Hub failed. `Unreachable` means no answer came back (connect, DNS, timeout,
/// dropped connection), so the network is down. An HTTP error or an unreadable body is `Other`.
#[derive(Debug, Clone, PartialEq)]
pub(super) enum FetchError {
    Unreachable(String),
    Other(String),
}

impl From<FetchError> for String {
    fn from(err: FetchError) -> String {
        match err {
            FetchError::Unreachable(cause) => {
                format!("{AIHUB_UNREACHABLE} Failed to reach the AI Hub: {cause}")
            }
            FetchError::Other(message) => message,
        }
    }
}

/// A transfer that failed before or while the answer arrived is a network failure.
pub(super) fn transport_error(err: reqwest::Error) -> FetchError {
    FetchError::Unreachable(err.to_string())
}

/// Whether a read got an answer from the server. Only an unreachable read does not.
pub(super) fn has_answer<T>(read: &Result<T, FetchError>) -> bool {
    !matches!(read, Err(FetchError::Unreachable(_)))
}

/// The error to report when no read in `reads` got an answer: the network is down, so the first
/// read's error is returned. `None` when any read answered, or when there were no reads.
pub(super) fn network_down_error<T>(reads: &[Result<T, FetchError>]) -> Option<FetchError> {
    if reads.iter().any(has_answer) {
        return None;
    }
    reads.iter().find_map(|read| read.as_ref().err().cloned())
}

/// Runs `task` over `items`, `concurrency` at a time, one batch after another. Stops when no result
/// so far got an answer (`got_answer`), so an offline machine does not wait out the rest. Once any
/// result has an answer, every batch runs, so a probe set is never cut short by a slow batch.
pub(super) async fn run_in_batches<I, T, Fut>(
    mut items: Vec<I>,
    concurrency: usize,
    task: impl Fn(I) -> Fut,
    got_answer: impl Fn(&T) -> bool,
) -> Vec<T>
where
    Fut: Future<Output = T>,
{
    let width = concurrency.max(1);
    let mut results = Vec::new();
    while !items.is_empty() {
        let take = width.min(items.len());
        let batch: Vec<I> = items.drain(..take).collect();
        let done: Vec<T> = stream::iter(batch)
            .map(&task)
            .buffer_unordered(take)
            .collect()
            .await;
        results.extend(done);
        if !results.iter().any(&got_answer) {
            break;
        }
    }
    results
}

/// GET a protobuf body, cached for the session. Only a successful read is cached.
pub(super) async fn cached_bytes(
    client: &reqwest::Client,
    cache: &AihubCache,
    url: &str,
) -> Result<Arc<Vec<u8>>, FetchError> {
    if let Some(hit) = cache.bodies.lock().ok().and_then(|m| m.get(url).cloned()) {
        return Ok(hit);
    }
    let resp = client
        .get(url)
        .timeout(std::time::Duration::from_secs(AIHUB_TIMEOUT_SECS))
        .send()
        .await
        .map_err(transport_error)?;
    if !resp.status().is_success() {
        return Err(FetchError::Other(format!(
            "AI Hub returned HTTP {} for {url}",
            resp.status()
        )));
    }
    let body = Arc::new(resp.bytes().await.map_err(transport_error)?.to_vec());
    if let Ok(mut map) = cache.bodies.lock() {
        map.insert(url.to_string(), body.clone());
    }
    Ok(body)
}
