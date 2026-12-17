//! The session cache for AI Hub fetches: the catalog version, raw protobuf bodies by URL, the card
//! summaries and the asset URLs of opened models.

use std::collections::HashMap;
use std::sync::{Arc, Mutex};

use super::types::AihubCardInfo;

/// Cache for AI Hub fetches, managed by Tauri. Holds the session's catalog version, raw protobuf
/// bodies by URL, and the parsed card summary of each model read for the list. Only successful
/// reads are stored.
#[derive(Default)]
pub struct AihubCache {
    /// Set only by a probe that got an answer from the AI Hub (see `resolve_version`).
    pub(super) version: tokio::sync::OnceCell<String>,
    pub(super) bodies: Mutex<HashMap<String, Arc<Vec<u8>>>>,
    /// Card summaries by model id, from the info file. A failed read is not cached.
    pub(super) cards: Mutex<HashMap<String, AihubCardInfo>>,
    /// QAIRT asset URLs of the models opened this session, with the chipsets listed for each (`None`
    /// for an asset not tied to one). A URL can be listed for more than one chipset. The only AI Hub
    /// URLs `download_file` accepts (`check_asset_download`).
    pub(super) asset_urls: Mutex<HashMap<String, Vec<Option<String>>>>,
}
