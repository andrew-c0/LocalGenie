//! `web_fetch`: read one page, text file or PDF. Every hop is checked before it is requested (scheme,
//! credentials, public address, and robots.txt unless the call ignores it); the body is capped; the
//! text is read in windows by `start`, so a long page reads in parts. The first window of a page
//! starts with the data the page declares (its price, its date), which later windows do not repeat.
//! The first window also names the page's feeds and, when the page is long, lists its sections. A
//! page request that times out is tried once more, with a longer wait, if that still fits the read.

mod body;
mod output;
mod retry;
#[cfg(test)]
mod tests;

use super::charset::decode_text;
use super::client::{self, check_destination};
use super::feeds;
use super::page_cache::{self, FetchedPage, PageKey};
use super::pdf;
use super::render::{self, PageText};
use super::robots::RobotsCache;
use super::watch::{self, Comparison};
use super::watch_store;
use super::{FetchOptions, WatchRun};
use crate::commands::database::now_millis;
use crate::commands::tools::limits::MAX_REDIRECTS;
use crate::commands::tools::ToolOutput;
use body::{body_cap, content_type, declared_kind, plain_text, resolve_kind, BodyKind};
use output::page_output;
use reqwest::{Client, Response, StatusCode};
use retry::{read_body_retrying, send_page, PageRetry};
use std::time::Instant;
use tauri::AppHandle;
use url::Url;

const ROBOTS_REFUSED: &str = "The site's robots.txt does not allow this page.";
const TOO_MANY_REDIRECTS: &str = "The page redirected more than 5 times, so it is not read.";

/// The text of a page that timed out, after its one retry was not possible. The frontend reads the
/// `Could not reach the web:` start as a site that did not answer.
pub(super) const SLOW_SITE_TEXT: &str =
    "Could not reach the web: the site took too long to answer. Try again later.";

/// Where a `web_fetch` read starts and what it looks for. `start` is the character the window
/// begins at, or, with `find`, the character the search begins at. `find` is the word or phrase to
/// look for, when one is given.
#[derive(Debug, Clone, Copy, Default, PartialEq, Eq)]
pub(super) struct PageRead<'a> {
    pub(super) start: usize,
    pub(super) find: Option<&'a str>,
}

impl PageRead<'_> {
    /// Whether the call reads on from a position or searches, so a cached page may serve it. A read
    /// from the start of the page always fetches it again.
    fn reads_on(&self) -> bool {
        self.start > 0 || self.find.is_some()
    }
}

/// Read the page at `input` and return the part of its text that `read` asks for, at most
/// `max_chars` characters long, the result budget of the call. `options` sets whether robots.txt
/// is checked on each hop (`robots` answers from `cache`), which app, if any, renders a page
/// that needs JavaScript, and the scheduled watch the call belongs to, if any. A call that reads on
/// is served from the page cache when the page is held.
pub(super) async fn fetch_page(
    input: &str,
    read: PageRead<'_>,
    max_chars: usize,
    client: &Client,
    cache: &RobotsCache,
    options: FetchOptions<'_>,
) -> Result<ToolOutput, String> {
    let url = parse_public_url(input)?;
    let address = url.as_str().to_owned();
    let key = PageKey::new(&url, options.renderer.is_some(), options.robots);
    let held = read
        .reads_on()
        .then(|| page_cache::cached(&key, Instant::now()))
        .flatten();
    let fetched = match held {
        Some(page) => page,
        None => {
            let page = read_url(url, client, cache, options).await?;
            page_cache::remember(key, page.clone(), Instant::now());
            page
        }
    };
    let change = watch_change(options.watch, &address, &fetched.page).await;
    page_output(
        &fetched.source,
        fetched.status,
        &fetched.page,
        read,
        max_chars,
        change.as_ref(),
    )
}

/// The change of this read of `page` at `address` against the previous run of the watch, which is
/// stored as it is read. A call that watches nothing has no change. A storage failure is logged and
/// leaves the change out, so the fetch itself still succeeds.
async fn watch_change(
    watch: Option<WatchRun<'_>>,
    address: &str,
    page: &PageText,
) -> Option<Comparison> {
    let watch = watch?;
    let lines = watch::page_lines(page);
    match watch_store::record(
        watch.db,
        watch.scope,
        watch.run,
        address,
        lines,
        now_millis(),
    )
    .await
    {
        Ok(change) => Some(change),
        Err(error) => {
            eprintln!("[web_fetch] the watch was not updated: {error}");
            None
        }
    }
}

/// Fetch the page at `url`, following its redirects one checked hop at a time, and extract its text.
/// Errors are returned, never cached.
async fn read_url(
    mut url: Url,
    client: &Client,
    cache: &RobotsCache,
    options: FetchOptions<'_>,
) -> Result<FetchedPage, String> {
    let mut retry = PageRetry::start();
    let mut hops = 0;
    loop {
        if !options.robots.permits(cache, client, &url).await? {
            return Err(ROBOTS_REFUSED.into());
        }
        let response = send_page(client, &url, &mut retry).await?;
        match client::redirect_target(&url, &response)? {
            None => return read_page(client, &url, response, &mut retry, options.renderer).await,
            Some(next) => {
                hops += 1;
                if hops > MAX_REDIRECTS {
                    return Err(TOO_MANY_REDIRECTS.into());
                }
                check_destination(&next)?;
                url = next;
            }
        }
    }
}

/// A URL the user typed, checked before any request: it parses, uses http or https, has no
/// credentials and, when it names an IP address, names a public one.
fn parse_public_url(input: &str) -> Result<Url, String> {
    let url = Url::parse(input.trim())
        .map_err(|error| format!("The address is not a valid URL: {error}"))?;
    check_destination(&url)?;
    Ok(url)
}

/// Turn a final response into the page: a status check, a content type check, the capped body and
/// its readable text (rendered when the static text is too thin).
async fn read_page(
    client: &Client,
    url: &Url,
    response: Response,
    retry: &mut PageRetry,
    renderer: Option<&AppHandle>,
) -> Result<FetchedPage, String> {
    let status = response.status();
    if !status.is_success() {
        return Err(status_refusal(status));
    }
    let content_type = content_type(&response);
    let declared = declared_kind(content_type.as_deref())?;
    let body = read_body_retrying(client, url, response, retry, body_cap(&declared)).await?;
    let kind = resolve_kind(declared, &body.bytes)?;
    let page = match kind {
        BodyKind::Pdf => return pdf_page(url, status, body).await,
        BodyKind::Html => {
            let raw = decode_text(&body.bytes, content_type.as_deref());
            render::html_page(raw, url, renderer).await
        }
        BodyKind::Text => {
            let raw = decode_text(&body.bytes, content_type.as_deref());
            PageText::plain(plain_text(&raw))
        }
        BodyKind::Feed => {
            let raw = decode_text(&body.bytes, content_type.as_deref());
            PageText::plain(plain_text(&feeds::feed_text(&raw)))
        }
    };
    Ok(FetchedPage {
        source: url.as_str().to_string(),
        status,
        page: PageText {
            cut: body.cut || page.cut,
            ..page
        },
    })
}

/// The page of a PDF body: its text, read whole. A body that was cut at the cap is refused, because a
/// cut PDF cannot be parsed.
async fn pdf_page(
    url: &Url,
    status: StatusCode,
    body: client::Body,
) -> Result<FetchedPage, String> {
    if body.cut {
        return Err(pdf::too_large_text());
    }
    let page = pdf::read_pdf(body.bytes).await?;
    Ok(FetchedPage {
        source: url.as_str().to_string(),
        status,
        page,
    })
}

/// What the model reads for a page whose response is not a success: what happened, and what to do.
fn status_refusal(status: StatusCode) -> String {
    let code = status.as_u16();
    match code {
        404 | 410 => format!(
            "The page is not there (HTTP {code}): the address does not exist. Do not guess other addresses."
        ),
        401 | 403 | 429 => format!(
            "The site refuses automated reading (HTTP {code}). Do not use proxy or cache services to get round it; tell the user."
        ),
        500..=599 => format!("The site had a server error (HTTP {code}). Try again later."),
        _ => format!("The page returned HTTP {status}."),
    }
}
