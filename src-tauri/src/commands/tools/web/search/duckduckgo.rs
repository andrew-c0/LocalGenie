//! DuckDuckGo: general web results, read from its HTML page, with its Lite page as the fallback. It has
//! no public search API for this, so the source is best-effort and unofficial: its pages can change and
//! it can stop answering. The pacing, the request limit, the pause and the answer cache are in
//! `duckduckgo_guard`; this module builds the two requests, reads their answers and names the failures.
use super::duckduckgo_guard;
use parse::{parse_html, parse_lite};
use super::pacing::pace;
use super::{Answer, SearchHit, SearchSource};
use crate::commands::tools::limits::{
    DUCKDUCKGO_MIN_INTERVAL_MS, DUCKDUCKGO_PAGE_RESULTS, DUCKDUCKGO_PAUSE_SECS, SEARCH_MAX_BYTES,
};
use crate::commands::tools::web::client::{self, WebError};
use reqwest::{Client, StatusCode};
use std::time::Duration;
use url::Url;

mod parse;

const HTML_ADDRESS: &str = "https://html.duckduckgo.com/html/";
const LITE_ADDRESS: &str = "https://lite.duckduckgo.com/lite/";
const READ_FAILED: &str =
    "DuckDuckGo returned a page this app cannot read. The source may have changed.";
const NO_RESULTS_TEXT: &str = "no results";
const HUMAN_CHECK: &str = "a human check page";
/// Words (lower case) that mark a challenge or a block. They count only on a page with no results,
/// so a result that quotes one of them does not pause the source.
const CHALLENGE_MARKERS: [&str; 5] = [
    "anomaly-modal",
    "captcha",
    "unusual traffic",
    "bots use duckduckgo",
    "challenge-form",
];

/// DuckDuckGo: general web results. Best-effort, see the module text.
pub(super) struct DuckDuckGo;

impl SearchSource for DuckDuckGo {
    fn id(&self) -> &'static str {
        "duckduckgo"
    }

    fn label(&self) -> &'static str {
        "Web (DuckDuckGo)"
    }

    fn host(&self) -> &'static str {
        "duckduckgo.com"
    }

    fn description(&self) -> &'static str {
        "Good for general questions and news. Best-effort and unofficial: it reads DuckDuckGo's web pages, which are not an API, so it may stop working at any time. Your query goes to DuckDuckGo."
    }

    fn build_request(&self, _query: &str, _limit: usize) -> Result<Url, String> {
        Page::Html.url()
    }

    fn parse(&self, body: &str, limit: usize) -> Result<Vec<SearchHit>, String> {
        let hits = parse_html(body, limit);
        if hits.is_empty() && !mentions_no_results(body) {
            return Err(READ_FAILED.into());
        }
        Ok(hits)
    }

    fn min_interval(&self) -> Duration {
        Duration::from_millis(DUCKDUCKGO_MIN_INTERVAL_MS)
    }

    fn ask<'a>(&'a self, client: &'a Client, query: &'a str, limit: usize) -> Answer<'a> {
        Box::pin(answer(client, query, limit))
    }
}

/// The two DuckDuckGo pages the source reads. The query is the only field sent.
#[derive(Clone, Copy)]
enum Page {
    Html,
    Lite,
}

impl Page {
    fn url(self) -> Result<Url, String> {
        let address = match self {
            Self::Html => HTML_ADDRESS,
            Self::Lite => LITE_ADDRESS,
        };
        Url::parse(address).map_err(|error| format!("The search address is not valid: {error}"))
    }

    fn parse(self, body: &str) -> Vec<SearchHit> {
        match self {
            Self::Html => parse_html(body, DUCKDUCKGO_PAGE_RESULTS),
            Self::Lite => parse_lite(body, DUCKDUCKGO_PAGE_RESULTS),
        }
    }
}

/// What a page answer says. `Unreadable` is a page with no result and no explanation: the layout may
/// have changed.
#[derive(Debug, PartialEq, Eq)]
enum Reading {
    Results(Vec<SearchHit>),
    NoResults,
    Unreadable,
}

/// Why a page answer cannot be used at all.
#[derive(Debug, PartialEq, Eq)]
enum Refusal {
    /// DuckDuckGo asks the app to stop. The text says why.
    Challenged(String),
    /// A status other than success.
    Status(StatusCode),
}

/// The hits for `query`: a stored answer when there is one, else the HTML page and, when that page
/// gave nothing to read, the Lite page. A new answer is stored. At most `limit` hits are returned.
async fn answer(client: &Client, query: &str, limit: usize) -> Result<Vec<SearchHit>, WebError> {
    let key = duckduckgo_guard::cache_key(query);
    if let Some(hits) = duckduckgo_guard::cached_answer(&key)? {
        return Ok(hits.into_iter().take(limit).collect());
    }
    let hits = search_pages(client, query).await?;
    duckduckgo_guard::store_answer(key, &hits)?;
    Ok(hits.into_iter().take(limit).collect())
}

/// The results of the HTML page, or of the Lite page when the HTML page had nothing to read.
async fn search_pages(client: &Client, query: &str) -> Result<Vec<SearchHit>, WebError> {
    match read_page(client, Page::Html, query).await? {
        Reading::Unreadable => hits_of(read_page(client, Page::Lite, query).await?),
        reading => hits_of(reading),
    }
}

/// One paced and counted request to a page, and what its answer says. A challenge pauses the source;
/// a status other than success is named by its code. Nothing is retried.
async fn read_page(client: &Client, page: Page, query: &str) -> Result<Reading, WebError> {
    duckduckgo_guard::admit_request()?;
    pace(DuckDuckGo.id(), DuckDuckGo.min_interval()).await?;
    let (status, body) = fetch_page(client, page, query).await?;
    let judged = tokio::task::spawn_blocking(move || classify_answer(page, status, &body))
        .await
        .map_err(|_| WebError::Failed(READ_FAILED.into()))?;
    match judged {
        Ok(reading) => Ok(reading),
        Err(Refusal::Challenged(reason)) => {
            duckduckgo_guard::pause_source()?;
            Err(WebError::Failed(challenged_text(&reason)))
        }
        Err(Refusal::Status(status)) => Err(WebError::Failed(format!("HTTP {}", status.as_u16()))),
    }
}

/// The status and the text of one page answer. A request that gets no answer is named after
/// DuckDuckGo, with its cause kept after the name, so the frontend reads it as offline.
async fn fetch_page(
    client: &Client,
    page: Page,
    query: &str,
) -> Result<(StatusCode, String), WebError> {
    let url = page.url().map_err(WebError::Failed)?;
    let response = client::send_form(client, url, &[("q", query)])
        .await
        .map_err(reach_error)?;
    let status = response.status();
    let body = client::read_body(response, SEARCH_MAX_BYTES)
        .await
        .map_err(reach_error)?;
    if body.cut {
        return Err(WebError::Failed(format!(
            "the answer is larger than {} KiB",
            SEARCH_MAX_BYTES / 1024
        )));
    }
    Ok((status, String::from_utf8_lossy(&body.bytes).into_owned()))
}

fn reach_error(error: WebError) -> WebError {
    match error {
        WebError::Unreachable(cause) => {
            WebError::Unreachable(format!("Failed to reach DuckDuckGo: {cause}"))
        }
        other => other,
    }
}

/// What one answer says: its status, its text and the hits read from it. Runs on the blocking pool,
/// with the parse. A result that is there wins over a marker word in its text.
fn classify_answer(page: Page, status: StatusCode, body: &str) -> Result<Reading, Refusal> {
    if matches!(status, StatusCode::ACCEPTED | StatusCode::TOO_MANY_REQUESTS) {
        return Err(Refusal::Challenged(format!("HTTP {}", status.as_u16())));
    }
    let hits = page.parse(body);
    if status.is_success() && !hits.is_empty() {
        return Ok(Reading::Results(hits));
    }
    if challenge_marker(body).is_some() {
        return Err(Refusal::Challenged(HUMAN_CHECK.into()));
    }
    if !status.is_success() {
        return Err(Refusal::Status(status));
    }
    if mentions_no_results(body) {
        Ok(Reading::NoResults)
    } else {
        Ok(Reading::Unreadable)
    }
}

/// The challenge marker a page carries, if any.
fn challenge_marker(body: &str) -> Option<&'static str> {
    let lower = body.to_ascii_lowercase();
    CHALLENGE_MARKERS
        .into_iter()
        .find(|marker| lower.contains(marker))
}

fn mentions_no_results(body: &str) -> bool {
    body.to_ascii_lowercase().contains(NO_RESULTS_TEXT)
}

/// The hits of a settled reading. A page with nothing to read is the failure that says the layout
/// may have changed.
fn hits_of(reading: Reading) -> Result<Vec<SearchHit>, WebError> {
    match reading {
        Reading::Results(hits) => Ok(hits),
        Reading::NoResults => Ok(Vec::new()),
        Reading::Unreadable => Err(WebError::Failed(READ_FAILED.into())),
    }
}

/// The failure of a challenge: why, and how long the source stays paused.
fn challenged_text(reason: &str) -> String {
    format!(
        "DuckDuckGo is limiting automated searches ({reason}). The source is paused for {}. Try again later or use another source.",
        duckduckgo_guard::minutes_text(DUCKDUCKGO_PAUSE_SECS / 60)
    )
}

#[cfg(test)]
mod tests;
