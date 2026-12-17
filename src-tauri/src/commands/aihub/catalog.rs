//! The AI Hub catalog list: models that have a runnable asset, each with its card summary.

use tauri::State;

use super::cache::AihubCache;
use std::collections::HashMap;

use super::fetch::{
    fetch_release_assets, find_entry, has_answer, load_manifest, network_down_error,
    read_model_info, run_in_batches, FetchError,
};
use super::parse::{card_from, catalog_entries, model_assets};
use super::types::{AihubCardInfo, AihubCatalogEntry};
use crate::commands::AppState;

/// Models read at once for the catalog list (release assets, then the info file for the card).
pub(super) const CATALOG_CONCURRENCY: usize = 8;

/// Models in the catalog that have at least one runnable asset, each with its card summary. A model
/// whose release assets are missing or unreadable has nothing to download, so it is left out. A
/// model whose info file cannot be read stays, with `summary` None. When the AI Hub cannot be reached
/// at all, this fails instead of returning an empty or partial catalog.
#[tauri::command]
pub async fn aihub_list_models(
    state: State<'_, AppState>,
    cache: State<'_, AihubCache>,
) -> Result<Vec<AihubCatalogEntry>, String> {
    let manifest = load_manifest(&state.http_client, &cache).await?;
    let entries = catalog_entries(&manifest);
    let candidates: Vec<(String, String, String)> = entries
        .iter()
        .filter_map(|e| {
            let urls = find_entry(&manifest, &e.id).ok()?.manifest_urls.as_ref()?;
            Some((e.id.clone(), urls.release_assets.clone(), urls.info.clone()))
        })
        .collect();
    let client = &state.http_client;
    let cache: &AihubCache = &cache;
    let reads = run_in_batches(
        candidates,
        CATALOG_CONCURRENCY,
        |(id, assets_url, info_url)| async move {
            list_model(client, cache, id, &assets_url, &info_url).await
        },
        has_answer,
    )
    .await;
    if let Some(err) = network_down_error(&reads) {
        return Err(err.into());
    }
    let listed: HashMap<String, Option<AihubCardInfo>> =
        reads.into_iter().filter_map(Result::ok).flatten().collect();
    Ok(entries
        .into_iter()
        .filter_map(|mut e| {
            e.summary = listed.get(&e.id)?.clone();
            Some(e)
        })
        .collect())
}

/// One model's read for the catalog list. `Ok(None)` leaves the model out: it has no runnable asset,
/// or its assets could not be read although the server answered. `Ok(Some((id, summary)))` lists it,
/// with `summary` None when the info could not be read. `Err` only when the network gave no answer.
pub(super) async fn list_model(
    client: &reqwest::Client,
    cache: &AihubCache,
    id: String,
    assets_url: &str,
    info_url: &str,
) -> Result<Option<(String, Option<AihubCardInfo>)>, FetchError> {
    let assets = match fetch_release_assets(client, cache, assets_url, &id).await {
        Ok(assets) => assets,
        Err(err @ FetchError::Unreachable(_)) => return Err(err),
        Err(FetchError::Other(_)) => return Ok(None),
    };
    if model_assets(&assets.assets).is_empty() {
        return Ok(None);
    }
    let summary = card_info(client, cache, &id, info_url).await.ok();
    Ok(Some((id, summary)))
}

/// Card summary of a model, read from its info file. Parsed once per session and kept in
/// `AihubCache.cards`; the raw bytes stay in the body cache, so the detail call does not fetch again.
/// A failed read is returned as an error and not cached, so a later call tries again.
pub(super) async fn card_info(
    client: &reqwest::Client,
    cache: &AihubCache,
    id: &str,
    info_url: &str,
) -> Result<AihubCardInfo, FetchError> {
    if let Some(hit) = cache.cards.lock().ok().and_then(|m| m.get(id).cloned()) {
        return Ok(hit);
    }
    let info = read_model_info(client, cache, id, info_url).await?;
    let card = card_from(&info);
    if let Ok(mut map) = cache.cards.lock() {
        map.insert(id.to_string(), card.clone());
    }
    Ok(card)
}
