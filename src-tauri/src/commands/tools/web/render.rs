//! Rendering for `web_fetch`: a page whose HTML is an empty shell (its text is built by JavaScript) is
//! read again in a hidden, isolated webview, and the HTML it ends up with goes through the same
//! `html_page_text` as a static page. The webview work is Windows-only (`webview`); everything else
//! here is plain Rust and runs on every platform, so the decision, the URL rules and the notes are
//! unit-tested anywhere.
//!
//! The window is a separate, InPrivate webview with no app permissions (`capabilities/default.json`
//! lists only `main`). It refuses new windows, downloads and permissions, and it blocks any request
//! to a private, loopback or local address. Those checks run on literal addresses only: the webview
//! resolves host names itself, so a name that resolves to a private address is not caught here.
#[cfg(windows)]
mod webview;

use super::client::{check_destination, is_public_ip};
use super::links::FileLink;
use super::markdown::{enough_text, read_html_page, HtmlPage};
use super::page_data::PageData;
use crate::commands::tools::limits::{
    FETCH_MAX_BYTES, RENDER_RESOLVE_TIMEOUT_SECS, RENDER_TIMEOUT_SECS,
};
use crate::commands::tools::output::shorten_chars;
use std::collections::HashMap;
use std::net::SocketAddr;
use std::sync::{Arc, Mutex, PoisonError};
use std::time::Duration;
use tauri::AppHandle;
use tokio::sync::OnceCell;
use url::{Host, Url};

/// The header line of a page that was rendered.
pub(super) const RENDERED_NOTE: &str = "Note: the page was rendered with JavaScript.";

/// The empty page the hidden window opens on, before the page itself is navigated to.
const BLANK_PAGE: &str = "about:blank";

/// Most characters of a render failure reason shown in the header note.
const REASON_MAX_CHARS: usize = 120;

/// The HTML of a page the hidden webview rendered, capped at the fetch size.
#[derive(Debug, PartialEq, Eq)]
pub(super) struct RenderedHtml {
    pub(super) html: String,
    pub(super) cut: bool,
}

/// The readable text of an HTML page, the addresses of its shortened document links, the data it
/// declares, its declared feeds, and the header notes that say how it was read.
#[derive(Debug, Clone, PartialEq, Eq)]
pub(super) struct PageText {
    pub(super) text: String,
    pub(super) files: Vec<FileLink>,
    pub(super) data: PageData,
    pub(super) feeds: Vec<String>,
    pub(super) notes: Vec<String>,
    pub(super) cut: bool,
}

impl PageText {
    /// The text of a page with no notes, no declared data, no feeds, no document links and nothing cut.
    pub(super) fn plain(text: String) -> Self {
        Self {
            text,
            files: Vec::new(),
            data: PageData::default(),
            feeds: Vec::new(),
            notes: Vec::new(),
            cut: false,
        }
    }
}

impl From<HtmlPage> for PageText {
    fn from(page: HtmlPage) -> Self {
        Self {
            text: page.text,
            files: page.files,
            data: page.data,
            feeds: page.feeds,
            notes: Vec::new(),
            cut: false,
        }
    }
}

/// The Markdown of an HTML page read from `url`, its final address, with the data it declares. The
/// static text is used unless rendering is on (`renderer` is `Some`), the text is thin and the HTML
/// has a script tag; then the rendered HTML is used. A failed render keeps the static text and says
/// why in a note.
pub(super) async fn html_page(raw: String, url: &Url, renderer: Option<&AppHandle>) -> PageText {
    let has_script = has_script_tag(&raw);
    let static_page = read_html_page(raw, url.clone()).await;
    let app = match renderer {
        Some(app) if should_render(&static_page.text, has_script) => app,
        _ => return static_page.into(),
    };
    match render_page(app, url).await {
        Ok(rendered) => {
            let page = read_html_page(rendered.html, url.clone()).await;
            PageText {
                notes: vec![RENDERED_NOTE.into()],
                cut: rendered.cut,
                ..page.into()
            }
        }
        Err(reason) => PageText {
            notes: vec![unrendered_note(&reason)],
            ..static_page.into()
        },
    }
}

/// The render decision for a page that is being read with rendering on: its text is thin (it is not
/// long enough to be the readable content) and its HTML has a script tag.
pub(super) fn should_render(text: &str, has_script: bool) -> bool {
    has_script && !enough_text(text)
}

/// Whether raw HTML has a `<script` tag, in any letter case.
fn has_script_tag(html: &str) -> bool {
    const SCRIPT_OPEN: &[u8] = b"<script";
    html.as_bytes()
        .windows(SCRIPT_OPEN.len())
        .any(|window| window.eq_ignore_ascii_case(SCRIPT_OPEN))
}

/// The header note of a page whose render failed, with the short reason.
pub(super) fn unrendered_note(reason: &str) -> String {
    format!(
        "Note: the page needs JavaScript and could not be rendered ({}).",
        shorten_chars(reason, REASON_MAX_CHARS)
    )
}

/// Render `url` in the hidden webview, within the render time limit. The window is closed on every
/// path, including the timeout.
#[cfg(windows)]
async fn render_page(app: &AppHandle, url: &Url) -> Result<RenderedHtml, String> {
    let html = tokio::time::timeout(
        Duration::from_secs(RENDER_TIMEOUT_SECS),
        webview::render_html(app, url),
    )
    .await
    .map_err(|_| format!("timed out after {RENDER_TIMEOUT_SECS} seconds"))??;
    Ok(cap_html(html, FETCH_MAX_BYTES))
}

/// Rendering is only built for Windows (WebView2); elsewhere the static read stands.
#[cfg(not(windows))]
async fn render_page(_app: &AppHandle, _url: &Url) -> Result<RenderedHtml, String> {
    Err("rendering is only available on Windows".into())
}

/// Keep at most `max_bytes` of the HTML, cut on a character boundary, and say whether it was cut.
fn cap_html(mut html: String, max_bytes: usize) -> RenderedHtml {
    if html.len() <= max_bytes {
        return RenderedHtml { html, cut: false };
    }
    let mut end = max_bytes;
    while !html.is_char_boundary(end) {
        end -= 1;
    }
    html.truncate(end);
    RenderedHtml { html, cut: true }
}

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
    cells: Mutex<HashMap<String, Arc<OnceCell<bool>>>>,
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

/// Runs in every document before the page's own scripts. A WebView2 document-created script, which
/// the page cannot undo: the sockets, peer connections and service workers that could skip the
/// request filter are unusable. Each stub throws; the page can still load pages, which the filter
/// checks.
pub(super) const BLOCKED_API_SCRIPT: &str = r#"(function () {
  function refuse(name) {
    return function () { throw new TypeError(name + ' is turned off in this page.'); };
  }
  function lock(owner, name) {
    try {
      Object.defineProperty(owner, name, { value: refuse(name), writable: false, configurable: false });
    } catch (error) {
      // Already locked: nothing to add.
    }
  }
  ['WebSocket', 'WebTransport', 'RTCPeerConnection', 'webkitRTCPeerConnection'].forEach(function (name) {
    lock(window, name);
  });
  try {
    Object.defineProperty(Navigator.prototype, 'serviceWorker', {
      get: function () { return undefined; },
      configurable: false
    });
  } catch (error) {
    // Already locked: nothing to add.
  }
})();"#;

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

#[cfg(test)]
mod tests {
    use super::*;

    fn url(text: &str) -> Url {
        Url::parse(text).expect("test url")
    }

    fn long_text() -> String {
        "w".repeat(400)
    }

    #[test]
    fn a_thin_text_with_a_script_tag_is_rendered() {
        assert!(should_render("# Title", true));
        assert!(should_render("", true));
    }

    #[test]
    fn a_long_text_or_a_page_without_a_script_is_not_rendered() {
        assert!(!should_render(&long_text(), true));
        assert!(!should_render("# Title", false));
        assert!(!should_render(&long_text(), false));
    }

    #[test]
    fn the_thin_text_threshold_is_the_main_content_threshold() {
        let short = "a".repeat(199);
        let exact = "a".repeat(200);
        assert!(should_render(&short, true));
        assert!(!should_render(&exact, true));
    }

    #[test]
    fn a_script_tag_is_found_in_any_letter_case() {
        assert!(has_script_tag("<html><SCRIPT src=x></SCRIPT>"));
        assert!(has_script_tag("<body><script>var a;</script>"));
        assert!(!has_script_tag("<p>script is a word</p>"));
        assert!(!has_script_tag("<scr"));
    }

    #[test]
    fn the_rendered_note_and_the_failure_note_are_fixed_lines() {
        assert_eq!(
            RENDERED_NOTE,
            "Note: the page was rendered with JavaScript."
        );
        assert_eq!(
            unrendered_note("timed out after 20 seconds"),
            "Note: the page needs JavaScript and could not be rendered (timed out after 20 seconds)."
        );
    }

    #[test]
    fn a_long_render_failure_reason_is_shortened_in_the_note() {
        let note = unrendered_note(&"x".repeat(1000));
        assert!(note.chars().count() < 200, "{note}");
        assert!(note.ends_with("...)."));
    }

    #[test]
    fn rendered_html_within_the_cap_is_kept_whole() {
        let capped = cap_html("<p>ok</p>".into(), 100);
        assert_eq!(
            capped,
            RenderedHtml {
                html: "<p>ok</p>".into(),
                cut: false
            }
        );
    }

    #[test]
    fn rendered_html_over_the_cap_is_cut_on_a_character_boundary() {
        // "é" is two bytes: a cap of 3 bytes must not split it.
        let capped = cap_html("aéé".into(), 3);
        assert_eq!(capped.html, "aé");
        assert!(capped.cut);
        let exact = cap_html("aé".into(), 3);
        assert_eq!(exact.html, "aé");
        assert!(!exact.cut);
    }

    #[test]
    fn public_https_addresses_are_allowed_to_navigate_and_load() {
        for text in [
            "https://example.com/",
            "https://docs.rs/tokio?x=1",
            "http://93.184.216.34/",
        ] {
            let address = url(text);
            assert!(navigation_allowed(&address), "{text}");
            assert_ne!(check_request(text), RequestCheck::Refused, "{text}");
        }
    }

    #[test]
    fn private_loopback_and_link_local_literals_are_refused() {
        for text in [
            "http://127.0.0.1:8080/",
            "http://10.0.0.5/",
            "http://192.168.1.20/admin",
            "http://172.16.4.4/",
            "http://[::1]/",
            "http://169.254.169.254/latest/meta-data/",
            "http://[fe80::1]/",
            "http://0.0.0.0/",
        ] {
            let address = url(text);
            assert!(!navigation_allowed(&address), "{text}");
            assert_eq!(check_request(text), RequestCheck::Refused, "{text}");
        }
    }

    #[test]
    fn localhost_names_are_refused_even_with_a_trailing_dot() {
        for text in [
            "http://localhost/",
            "http://LOCALHOST:3000/",
            "http://api.localhost/",
            "http://localhost./",
        ] {
            let address = url(text);
            assert!(!navigation_allowed(&address), "{text}");
            assert_eq!(check_request(text), RequestCheck::Refused, "{text}");
        }
    }

    #[test]
    fn file_and_javascript_addresses_are_refused() {
        for text in ["file:///C:/Users/me/secret.txt", "javascript:alert(1)"] {
            let address = url(text);
            assert!(!navigation_allowed(&address), "{text}");
            assert_eq!(check_request(text), RequestCheck::Refused, "{text}");
        }
    }

    #[test]
    fn addresses_with_credentials_are_refused() {
        let address = url("https://user:pass@example.com/");
        assert!(!navigation_allowed(&address));
        assert_eq!(
            check_request("https://user:pass@example.com/"),
            RequestCheck::Refused
        );
    }

    #[test]
    fn data_and_blob_resources_load_but_do_not_navigate() {
        assert_eq!(check_request("data:text/plain,hi"), RequestCheck::Allowed);
        assert_eq!(
            check_request("blob:https://example.com/1234"),
            RequestCheck::Allowed
        );
        assert!(!navigation_allowed(&url("data:text/html,<p>hi")));
        assert!(!navigation_allowed(&url("blob:https://example.com/1234")));
    }

    #[test]
    fn the_blank_start_page_is_allowed_and_other_about_pages_are_not() {
        assert!(navigation_allowed(&url("about:blank")));
        assert_eq!(check_request("about:blank"), RequestCheck::Allowed);
        assert!(!navigation_allowed(&url("about:srcdoc")));
    }

    #[test]
    fn a_host_name_needs_its_addresses_checked_and_a_literal_does_not() {
        assert_eq!(
            check_request("https://example.com/a"),
            RequestCheck::ResolveHost("example.com".into())
        );
        assert_eq!(
            check_request("https://docs.rs/tokio"),
            RequestCheck::ResolveHost("docs.rs".into())
        );
        assert_eq!(
            check_request("http://93.184.216.34/"),
            RequestCheck::Allowed
        );
        assert_eq!(check_request("http://localhost/"), RequestCheck::Refused);
        assert_eq!(check_request("not a url"), RequestCheck::Refused);
    }

    #[test]
    fn a_name_is_public_only_when_every_address_it_resolves_to_is_public() {
        let public: SocketAddr = "93.184.216.34:443".parse().expect("public");
        let private: SocketAddr = "192.168.1.1:443".parse().expect("private");
        let loopback: SocketAddr = "[::1]:443".parse().expect("loopback");
        assert!(addresses_are_public(&[public]));
        assert!(!addresses_are_public(&[public, private]));
        assert!(!addresses_are_public(&[loopback]));
        assert!(!addresses_are_public(&[]));
    }

    #[tokio::test]
    async fn a_name_that_resolves_to_loopback_is_refused_and_its_verdict_is_kept() {
        let verdicts = HostVerdicts::default();
        assert!(!verdicts.is_public("localhost").await);
        assert!(!verdicts.is_public("localhost").await);
        assert_eq!(verdicts.cells.lock().expect("cells").len(), 1);
    }

    #[test]
    fn the_blocked_api_script_names_every_channel_it_stubs() {
        for name in [
            "WebSocket",
            "WebTransport",
            "RTCPeerConnection",
            "webkitRTCPeerConnection",
            "serviceWorker",
            "Navigator.prototype",
            "configurable: false",
        ] {
            assert!(BLOCKED_API_SCRIPT.contains(name), "{name}");
        }
    }

    #[test]
    fn the_render_window_capability_lists_only_the_main_window() {
        let capability: serde_json::Value =
            serde_json::from_str(include_str!("../../../../capabilities/default.json"))
                .expect("capability json");
        let windows: Vec<&str> = capability["windows"]
            .as_array()
            .expect("windows list")
            .iter()
            .filter_map(serde_json::Value::as_str)
            .collect();
        assert_eq!(windows, ["main"]);
        assert!(!windows.iter().any(|label| label.contains('*')));
    }

    #[tokio::test]
    async fn a_page_with_no_renderer_keeps_its_static_text_and_has_no_note() {
        let html =
            "<html><head><title>Shell</title></head><body><script>app()</script></body></html>";
        let page = html_page(html.into(), &url("https://example.com/app"), None).await;
        assert!(page.notes.is_empty());
        assert!(!page.cut);
        assert_eq!(page.text.trim(), "Shell");
    }
}
