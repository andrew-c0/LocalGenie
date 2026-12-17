//! The URL and request rules of the hidden webview: which addresses it may navigate to or load, and
//! which host names need a DNS lookup before they load.

use super::BLANK_PAGE;
use crate::commands::tools::limits::RENDER_RESOLVE_TIMEOUT_SECS;
use crate::commands::tools::web::client::{check_destination, is_public_ip};
use std::collections::HashMap;
use std::net::SocketAddr;
use std::sync::{Arc, Mutex, PoisonError};
use std::time::Duration;
use tokio::sync::OnceCell;
use url::{Host, Url};

/// Whether the hidden webview may navigate to `url`: the blank start page, or a public http or https
/// address (the same rules as a static fetch, and never a `localhost` name).
pub(super) fn navigation_allowed(url: &Url) -> bool {
    url.as_str() == BLANK_PAGE || public_web_address(url)
}

/// What the hidden webview does with one request (a page, a frame or a resource).
#[derive(Debug, Clone, PartialEq, Eq)]
pub(super) enum RequestCheck {
    /// Loads at once: a literal public address, a data or blob URL, or the blank page.
    Allowed,
    /// Answered with an empty 403.
    Refused,
    /// A host name: loads only when every address it resolves to is public (`HostVerdicts`).
    ResolveHost(String),
}

/// The check of one request address. Literal addresses and local names are decided here; a host
/// name needs its addresses looked up. An address that does not parse is refused.
pub(super) fn check_request(address: &str) -> RequestCheck {
    let Ok(url) = Url::parse(address) else {
        return RequestCheck::Refused;
    };
    if matches!(url.scheme(), "data" | "blob") {
        return RequestCheck::Allowed;
    }
    if !navigation_allowed(&url) {
        return RequestCheck::Refused;
    }
    match url.host() {
        Some(Host::Domain(name)) => RequestCheck::ResolveHost(name.to_string()),
        _ => RequestCheck::Allowed,
    }
}

/// Whether every address in `addresses` is public. No address at all is not public.
pub(super) fn addresses_are_public(addresses: &[SocketAddr]) -> bool {
    !addresses.is_empty() && addresses.iter().all(|address| is_public_ip(address.ip()))
}

/// Whether a host name resolves only to public addresses. A lookup that fails or runs past the
/// resolve limit is not public.
async fn host_is_public(host: &str) -> bool {
    let lookup = tokio::net::lookup_host((host, 0));
    match tokio::time::timeout(Duration::from_secs(RENDER_RESOLVE_TIMEOUT_SECS), lookup).await {
        Ok(Ok(addresses)) => addresses_are_public(&addresses.collect::<Vec<_>>()),
        _ => false,
    }
}

/// The public-address verdict of each host name one render asks for. A host is looked up once per
/// render, however many requests go to it; the lookups in flight share their result.
#[derive(Default)]
pub(super) struct HostVerdicts {
    pub(super) cells: Mutex<HashMap<String, Arc<OnceCell<bool>>>>,
}

impl HostVerdicts {
    /// Whether `host` is public, looked up on the first call only.
    pub(super) async fn is_public(&self, host: &str) -> bool {
        let cell = {
            let mut cells = self.cells.lock().unwrap_or_else(PoisonError::into_inner);
            Arc::clone(cells.entry(host.to_string()).or_default())
        };
        *cell.get_or_init(|| host_is_public(host)).await
    }
}

fn public_web_address(url: &Url) -> bool {
    check_destination(url).is_ok() && !is_local_name(url)
}

/// `localhost` and any name under it. A trailing dot is part of the same name.
fn is_local_name(url: &Url) -> bool {
    let Some(Host::Domain(name)) = url.host() else {
        return false;
    };
    let name = name.trim_end_matches('.').to_ascii_lowercase();
    name == "localhost" || name.ends_with(".localhost")
}
