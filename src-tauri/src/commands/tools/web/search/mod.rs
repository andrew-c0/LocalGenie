//! `web_search`: public sources, one adapter per site. A source is pure: it builds its request
//! address and parses its answer. This module does the I/O (paced, timed, size-capped, limited to the
//! source's own host), picks the sources and merges their answers into the numbered list the model reads.
mod crates_io;
mod duckduckgo;
mod duckduckgo_guard;
mod hackernews;
mod npm;
mod stackoverflow;
mod pacing;
mod query;
mod wikipedia;

use super::client::{WebError, OFFLINE_PREFIX};
use crate::commands::tools::limits::{SEARCH_MIN_INTERVAL_MS, SNIPPET_MAX_CHARS};
use crate::commands::tools::output::{capped_output, shorten_chars};
use crate::commands::tools::ToolOutput;
use reqwest::Client;
use serde::Serialize;
use std::future::Future;
use std::pin::Pin;
use std::time::Duration;
use query::query_source;
use url::Url;

pub(super) use query::{search_all, Outcome};

const NONE_TURNED_ON: &str = "No search source is turned on in Settings > Tools.";

/// One result of a source: its title, the page it links to and a short snippet.
#[derive(Debug, Clone, PartialEq, Eq)]
pub(super) struct SearchHit {
    pub title: String,
    pub url: String,
    pub snippet: String,
}

/// The answer of one source to one query, as a boxed future so that sources can be called through
/// the trait object.
pub(super) type Answer<'a> =
    Pin<Box<dyn Future<Output = Result<Vec<SearchHit>, WebError>> + Send + 'a>>;

/// One public source of `web_search`.
pub(super) trait SearchSource: Sync {
    /// The id the model and the settings use.
    fn id(&self) -> &'static str;
    /// The name shown to people and used as the heading of the results.
    fn label(&self) -> &'static str;
    /// The only host the source's requests may go to.
    fn host(&self) -> &'static str;
    /// What the source is good for, one short line.
    fn description(&self) -> &'static str;
    /// The HTTPS address of the search request for `query`, with at most `limit` results.
    fn build_request(&self, query: &str, limit: usize) -> Result<Url, String>;
    /// The hits in an answer body, at most `limit`. A body that is not an answer is an error.
    fn parse(&self, body: &str, limit: usize) -> Result<Vec<SearchHit>, String>;
    /// The shortest gap between two requests to this source.
    fn min_interval(&self) -> Duration {
        Duration::from_millis(SEARCH_MIN_INTERVAL_MS)
    }
    /// The hits for `query`. The default is one paced GET of `build_request`, parsed by `parse`. A
    /// source with its own rules (a form POST, a fallback page, its own limits) overrides it.
    fn ask<'a>(&'a self, client: &'a Client, query: &'a str, limit: usize) -> Answer<'a> {
        Box::pin(query_source(client, self, query, limit))
    }
}

/// A source as the settings screen lists it.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SearchSourceInfo {
    pub id: String,
    pub label: String,
    pub host: String,
    pub description: String,
}

/// Every source, in the order they are listed and searched.
fn all() -> [&'static dyn SearchSource; 6] {
    [
        &wikipedia::Wikipedia,
        &hackernews::HackerNews,
        &stackoverflow::StackOverflow,
        &npm::Npm,
        &crates_io::CratesIo,
        &duckduckgo::DuckDuckGo,
    ]
}

/// The ids of every source, in order.
pub(in crate::commands::tools) fn source_ids() -> Vec<&'static str> {
    all().iter().map(|source| source.id()).collect()
}

/// The sources for the settings screen.
pub(in crate::commands::tools) fn source_infos() -> Vec<SearchSourceInfo> {
    all()
        .iter()
        .map(|source| SearchSourceInfo {
            id: source.id().to_string(),
            label: source.label().to_string(),
            host: source.host().to_string(),
            description: source.description().to_string(),
        })
        .collect()
}

/// The sources a call may use: all the enabled ones, or the one named by `requested`, which must be
/// enabled. A list with no enabled source is refused.
pub(super) fn plan(
    requested: Option<&str>,
    enabled: &[String],
) -> Result<Vec<&'static dyn SearchSource>, String> {
    let turned_on: Vec<&'static dyn SearchSource> = all()
        .into_iter()
        .filter(|source| enabled.iter().any(|id| id.as_str() == source.id()))
        .collect();
    if turned_on.is_empty() {
        return Err(NONE_TURNED_ON.into());
    }
    let Some(id) = requested else {
        return Ok(turned_on);
    };
    if let Some(source) = turned_on.iter().find(|source| source.id() == id) {
        return Ok(vec![*source]);
    }
    if all().iter().any(|source| source.id() == id) {
        let on: Vec<&str> = turned_on.iter().map(|source| source.id()).collect();
        return Err(format!(
            "The source '{id}' is not turned on. Turned on: {}.",
            on.join(", ")
        ));
    }
    Err(format!(
        "Unknown search source '{id}'. The sources are: {}.",
        source_ids().join(", ")
    ))
}

/// The numbered list the model reads: one group per source, numbered across the groups. A source
/// with no hits or a failure is one line. When nothing answered and the last source could not be
/// reached, the result is the offline failure instead. The list is capped at `max_chars`.
pub(super) fn merged_output(outcomes: &[Outcome], max_chars: usize) -> Result<ToolOutput, String> {
    let answered = outcomes.iter().any(|outcome| outcome.result.is_ok());
    if !answered {
        if let Some(Outcome {
            label,
            result: Err(WebError::Unreachable(reason)),
        }) = outcomes.last()
        {
            return Err(format!(
                "{OFFLINE_PREFIX} {label} did not answer ({reason})."
            ));
        }
    }

    let mut lines: Vec<String> = Vec::new();
    let mut number = 0;
    for (index, outcome) in outcomes.iter().enumerate() {
        if index > 0 {
            lines.push(String::new());
        }
        let label = outcome.label;
        match &outcome.result {
            Ok(hits) if !hits.is_empty() => {
                lines.push(label.to_string());
                for hit in hits {
                    number += 1;
                    lines.extend(hit_lines(number, hit));
                }
            }
            Ok(_) => lines.push(format!("{label}: no results.")),
            Err(WebError::Unreachable(reason)) => {
                lines.push(format!("{label}: could not reach the site ({reason})."));
            }
            Err(WebError::Failed(message)) => {
                lines.push(format!("{label}: the search failed ({message})."));
            }
        }
    }
    Ok(capped_output(&lines.join("\n"), max_chars, false))
}

/// The lines of one hit: `1. Title`, its address, and its snippet when it has one.
fn hit_lines(number: usize, hit: &SearchHit) -> Vec<String> {
    let mut lines = vec![format!("{number}. {}", hit.title), format!("   {}", hit.url)];
    if !hit.snippet.is_empty() {
        lines.push(format!(
            "   {}",
            shorten_chars(&hit.snippet, SNIPPET_MAX_CHARS)
        ));
    }
    lines
}

/// The address `endpoint` built from a base and query parameters. Values are encoded by the URL
/// crate's query serializer.
pub(super) fn endpoint(base: &str, params: &[(&str, &str)]) -> Result<Url, String> {
    let mut url = Url::parse(base)
        .map_err(|error| format!("The search address is not valid: {error}"))?;
    {
        let mut query = url.query_pairs_mut();
        for (key, value) in params {
            query.append_pair(key, value);
        }
    }
    Ok(url)
}

/// The address made of a base and path segments, each percent-encoded by the URL crate.
pub(super) fn path_url(base: &str, segments: &[&str]) -> Result<Url, String> {
    let mut url = Url::parse(base)
        .map_err(|error| format!("The page address is not valid: {error}"))?;
    {
        let mut path = url
            .path_segments_mut()
            .map_err(|()| "The page address cannot take a path.".to_string())?;
        path.pop_if_empty().extend(segments);
    }
    Ok(url)
}

/// The description of a package: its text and its version, in one line.
pub(super) fn describe(description: Option<&str>, version: &str) -> String {
    let text = description.map(str::trim).unwrap_or_default();
    match (text.is_empty(), version.is_empty()) {
        (true, true) => String::new(),
        (true, false) => format!("version {version}"),
        (false, true) => text.to_string(),
        (false, false) => format!("{text} (version {version})"),
    }
}

#[cfg(test)]
mod tests;
