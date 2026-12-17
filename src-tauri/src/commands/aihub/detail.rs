//! The AI Hub model detail and README commands, and the asset URLs an opened model lists.

use tauri::State;

use super::cache::AihubCache;
use super::fetch::{
    fetch_release_assets, find_entry, load_manifest, read_model_info, readme_url, transport_error,
    validate_model_id, FetchError,
};
use super::parse::detail_from;
use super::types::{AihubAsset, AihubModelDetail};
use super::version::resolve_version;
use crate::commands::constants::AIHUB_TIMEOUT_SECS;
use crate::commands::AppState;

/// Model info and QAIRT assets for one model id.
#[tauri::command]
pub async fn aihub_model_detail(
    state: State<'_, AppState>,
    cache: State<'_, AihubCache>,
    id: String,
) -> Result<AihubModelDetail, String> {
    let manifest = load_manifest(&state.http_client, &cache).await?;
    let entry = find_entry(&manifest, &id)?;
    let urls = entry
        .manifest_urls
        .as_ref()
        .ok_or_else(|| format!("AI Hub manifest has no URLs for {id}"))?;
    let info = read_model_info(&state.http_client, &cache, &id, &urls.info).await?;
    // Only the info is required. A failed assets read still shows the model, with no assets, unless
    // the network gave no answer: then the model cannot be opened and the error is returned.
    let assets =
        match fetch_release_assets(&state.http_client, &cache, &urls.release_assets, &id).await {
            Ok(assets) => Some(assets),
            Err(err @ FetchError::Unreachable(_)) => return Err(err.into()),
            Err(FetchError::Other(message)) => {
                eprintln!("AI Hub release assets unavailable: {message}");
                None
            }
        };
    let detail = detail_from(&info, assets.as_ref());
    if let Some(list) = &detail.assets {
        remember_asset_urls(&cache, list);
    }
    Ok(detail)
}

/// Record the asset URLs of an opened model, so a later download of one of them is allowed.
pub(super) fn remember_asset_urls(cache: &AihubCache, assets: &[AihubAsset]) {
    if let Ok(mut map) = cache.asset_urls.lock() {
        for a in assets {
            let chipsets = map.entry(a.download_url.clone()).or_default();
            if !chipsets.contains(&a.chipset) {
                chipsets.push(a.chipset.clone());
            }
        }
    }
}

/// Raw README for a model at the session's release. `None` when the repo has no README (404).
#[tauri::command]
pub async fn aihub_model_readme(
    state: State<'_, AppState>,
    cache: State<'_, AihubCache>,
    id: String,
) -> Result<Option<String>, String> {
    validate_model_id(&id)?;
    let version = resolve_version(&state.http_client, &cache).await?;
    let url = readme_url(&version, &id);
    let resp = state
        .http_client
        .get(&url)
        .timeout(std::time::Duration::from_secs(AIHUB_TIMEOUT_SECS))
        .send()
        .await
        .map_err(transport_error)?;
    if resp.status() == reqwest::StatusCode::NOT_FOUND {
        return Ok(None);
    }
    if !resp.status().is_success() {
        return Err(format!("README request returned HTTP {}", resp.status()));
    }
    let text = resp.text().await.map_err(transport_error)?;
    Ok(Some(text))
}
