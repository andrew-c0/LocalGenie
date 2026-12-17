//! Which AI Hub URLs a download may fetch: only a zip an opened model listed, for this device's
//! chipset (or one with no chipset).

use super::cache::AihubCache;
use super::fetch::require_https;

/// Check an AI Hub URL before `download_file` fetches it. Only a zip that an opened model listed,
/// for the chipset this device has (or one not tied to a chipset), is accepted.
pub(in crate::commands) async fn check_asset_download(
    cache: &AihubCache,
    url: &str,
) -> Result<(), String> {
    require_https(url)?;
    let device = device_chipset().await;
    check_remembered(cache, url, device.as_deref())
}

/// The rule behind `check_asset_download`, given the device chipset. Pure apart from the cache read.
pub(super) fn check_remembered(
    cache: &AihubCache,
    url: &str,
    device: Option<&str>,
) -> Result<(), String> {
    if !url.ends_with(".zip") {
        return Err(format!("Not an AI Hub asset zip: {url}"));
    }
    let chipsets = cache
        .asset_urls
        .lock()
        .map_err(|_| "AI Hub asset list is unavailable".to_string())?
        .get(url)
        .cloned()
        .ok_or_else(|| format!("Not an AI Hub asset of a model opened in LocalGenie: {url}"))?;
    if chipsets.iter().any(|c| asset_allowed(c.as_deref(), device)) {
        return Ok(());
    }
    let listed: Vec<&str> = chipsets
        .iter()
        .map(|c| c.as_deref().unwrap_or("any chipset"))
        .collect();
    Err(format!(
        "This AI Hub asset is for {}, and this device is {}",
        listed.join(" or "),
        device.unwrap_or("not set to a chipset")
    ))
}

/// A chipset-specific asset is allowed only for the device's chipset. An asset with no chipset is
/// allowed for any device. A device with no chipset set matches none.
pub(super) fn asset_allowed(asset_chipset: Option<&str>, device: Option<&str>) -> bool {
    match asset_chipset {
        None => true,
        Some(asset) => device.is_some_and(|d| same_chipset(asset, d)),
    }
}

/// Whether the device's chipset name is the asset's chipset. AI Hub names a chipset like
/// `qualcomm-snapdragon-x-elite`, while GenieX reports its display name (`Snapdragon X Elite CRD`),
/// so both are compared as lower-case words without the `qualcomm` vendor word. The device name may
/// add one word after the asset's, such as a SKU suffix.
pub(super) fn same_chipset(asset: &str, device: &str) -> bool {
    let asset_words = chipset_words(asset);
    let device_words = chipset_words(device);
    !asset_words.is_empty()
        && (device_words == asset_words
            || (device_words.len() == asset_words.len() + 1
                && device_words.starts_with(&asset_words)))
}

pub(super) fn chipset_words(name: &str) -> Vec<String> {
    name.split(|c: char| !c.is_ascii_alphanumeric())
        .filter(|w| !w.is_empty() && !w.eq_ignore_ascii_case("qualcomm"))
        .map(str::to_ascii_lowercase)
        .collect()
}

/// The chipset this device has: the one in GenieX's config (`chipset`), which GenieX sets from
/// its own detection or from the user's choice. None when it is not set or cannot be read.
pub(super) async fn device_chipset() -> Option<String> {
    crate::commands::cli::config_get("chipset".to_string())
        .await
        .ok()
        .flatten()
        .map(|c| c.trim().to_string())
        .filter(|c| !c.is_empty())
}
