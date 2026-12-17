use super::cache::AihubCache;
use super::detail::remember_asset_urls;
use super::download_gate::{asset_allowed, check_remembered};
use super::types::AihubAsset;

#[test]
fn asset_download_accepts_only_this_devices_chipset_or_universal() {
    assert!(asset_allowed(None, None));
    assert!(asset_allowed(None, Some("snapdragon_x2_elite")));
    assert!(asset_allowed(
        Some("snapdragon_x2_elite"),
        Some("snapdragon_x2_elite")
    ));
    assert!(asset_allowed(
        Some("Snapdragon_X2_Elite"),
        Some("snapdragon_x2_elite")
    ));
    // Another chipset, and a chipset-specific asset on a device with no chipset set.
    assert!(!asset_allowed(
        Some("snapdragon_x_elite"),
        Some("snapdragon_x2_elite")
    ));
    assert!(!asset_allowed(Some("snapdragon_x2_elite"), None));
}

#[test]
fn asset_chipset_matches_genie_display_name_with_sku_suffix() {
    // AI Hub's name against GenieX's display name, which can carry a SKU word after it.
    assert!(asset_allowed(
        Some("qualcomm-snapdragon-x-elite"),
        Some("Snapdragon X Elite CRD")
    ));
    assert!(asset_allowed(
        Some("qualcomm-snapdragon-8-elite-for-galaxy"),
        Some("Snapdragon 8 Elite for Galaxy")
    ));
    // Different chipsets, including one whose name only starts the same way.
    assert!(!asset_allowed(
        Some("qualcomm-snapdragon-x-elite"),
        Some("Snapdragon X2 Elite")
    ));
    assert!(!asset_allowed(
        Some("qualcomm-snapdragon-8-elite"),
        Some("Snapdragon 8 Elite for Galaxy")
    ));
    assert!(!asset_allowed(
        Some("qualcomm-snapdragon-x-elite"),
        Some("Snapdragon X Plus 8 Core")
    ));
}

#[test]
fn shared_asset_url_is_allowed_for_any_chipset_it_is_listed_for() {
    // AI Hub lists one zip under two chipsets. The zip is for this device, so it is allowed.
    let cache = AihubCache::default();
    let shared = "https://qaihub-public-assets.s3.us-west-2.amazonaws.com/a/shared.zip";
    let chip = |c: &str| AihubAsset {
        precision: "W4A16".into(),
        chipset: Some(c.into()),
        download_url: shared.into(),
    };
    remember_asset_urls(
        &cache,
        &[
            chip("qualcomm-snapdragon-x-elite"),
            chip("qualcomm-snapdragon-x-plus-8-core"),
        ],
    );
    assert!(check_remembered(&cache, shared, Some("Snapdragon X Elite CRD")).is_ok());
    assert!(check_remembered(&cache, shared, Some("Snapdragon X2 Elite")).is_err());
}

#[test]
fn asset_download_rejects_urls_the_session_did_not_list() {
    let cache = AihubCache::default();
    let chip = |c: Option<&str>, url: &str| AihubAsset {
        precision: "W4A16".into(),
        chipset: c.map(String::from),
        download_url: url.into(),
    };
    let mine = "https://qaihub-public-assets.s3.us-west-2.amazonaws.com/a/mine.zip";
    let other = "https://qaihub-public-assets.s3.us-west-2.amazonaws.com/a/other.zip";
    let any = "https://qaihub-public-assets.s3.us-west-2.amazonaws.com/a/any.zip";
    remember_asset_urls(
        &cache,
        &[
            chip(Some("snapdragon_x2_elite"), mine),
            chip(Some("snapdragon_x_elite"), other),
            chip(None, any),
        ],
    );
    let dev = Some("snapdragon_x2_elite");
    // Accept: this device's zip, and the universal one.
    assert!(check_remembered(&cache, mine, dev).is_ok());
    assert!(check_remembered(&cache, any, dev).is_ok());
    assert!(check_remembered(&cache, any, None).is_ok());
    // Reject: another chipset's zip, a zip with no chipset set, a URL never listed, a non-zip.
    assert!(check_remembered(&cache, other, dev).is_err());
    assert!(check_remembered(&cache, mine, None).is_err());
    let unlisted = "https://qaihub-public-assets.s3.us-west-2.amazonaws.com/x/evil.zip";
    assert!(check_remembered(&cache, unlisted, dev).is_err());
    let not_zip = "https://qaihub-public-assets.s3.us-west-2.amazonaws.com/a/mine.pb";
    assert!(check_remembered(&cache, not_zip, dev).is_err());
}
