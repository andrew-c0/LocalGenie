//! The DuckDuckGo answers as hits: the HTML and Lite pages read into their results, and the redirect links
//! unwrapped to the pages they name.

use super::super::SearchHit;
use super::HTML_ADDRESS;
use crate::commands::tools::web::html_text::collapse_whitespace;
use dom_query::{Document, Selection};
use url::Url;

/// One result as the page wrote it, before its link is checked.
pub(super) struct RawHit {
    pub(super) title: String,
    pub(super) href: String,
    pub(super) snippet: String,
}

/// The results of the HTML page: each `div.result` that is not an ad, with its title link and snippet.
pub(super) fn parse_html(body: &str, limit: usize) -> Vec<SearchHit> {
    let document = Document::from(body);
    let raw: Vec<RawHit> = document
        .select("div.result")
        .iter()
        .filter(|result| !result.has_class("result--ad"))
        .filter_map(|result| {
            let link = result.select("a.result__a");
            link.exists().then(|| RawHit {
                title: collapse_whitespace(&link.text()),
                href: attribute_value(&link, "href"),
                snippet: collapse_whitespace(&result.select(".result__snippet").text()),
            })
        })
        .collect();
    collect_hits(raw, limit)
}

/// The results of the Lite page: each `a.result-link`, with the `td.result-snippet` that follows it.
pub(super) fn parse_lite(body: &str, limit: usize) -> Vec<SearchHit> {
    let document = Document::from(body);
    let mut raw: Vec<RawHit> = Vec::new();
    for node in document.select("a.result-link, td.result-snippet").iter() {
        if node.is("a") {
            raw.push(RawHit {
                title: collapse_whitespace(&node.text()),
                href: attribute_value(&node, "href"),
                snippet: String::new(),
            });
        } else if let Some(last) = raw.last_mut().filter(|last| last.snippet.is_empty()) {
            last.snippet = collapse_whitespace(&node.text());
        }
    }
    collect_hits(raw, limit)
}

fn attribute_value(selection: &Selection, name: &str) -> String {
    selection
        .attr(name)
        .map(|value| value.to_string())
        .unwrap_or_default()
}

/// The hits of the raw results, in order and at most `limit`. A result needs a title and a page of its
/// own, and each page is listed once.
pub(super) fn collect_hits(raw: Vec<RawHit>, limit: usize) -> Vec<SearchHit> {
    let mut hits: Vec<SearchHit> = Vec::new();
    for item in raw {
        if hits.len() == limit {
            break;
        }
        if item.title.is_empty() {
            continue;
        }
        let Some(url) = result_url(&item.href) else {
            continue;
        };
        if hits.iter().any(|hit| hit.url == url) {
            continue;
        }
        hits.push(SearchHit {
            title: item.title,
            url,
            snippet: item.snippet,
        });
    }
    hits
}

/// The page a result links to. DuckDuckGo's redirect (`/l/?uddg=...`) is unwrapped to the page it names.
/// `None` for a link that is not an http or https page outside DuckDuckGo.
pub(super) fn result_url(href: &str) -> Option<String> {
    let link = Url::parse(HTML_ADDRESS).ok()?.join(href.trim()).ok()?;
    let target = if is_redirect(&link) {
        redirect_target(&link)?
    } else {
        link
    };
    let outside = !target.host_str().is_some_and(is_duckduckgo_host);
    (matches!(target.scheme(), "http" | "https") && outside).then(|| target.into())
}

pub(super) fn is_duckduckgo_host(host: &str) -> bool {
    host == "duckduckgo.com" || host.ends_with(".duckduckgo.com")
}

fn is_redirect(link: &Url) -> bool {
    link.host_str().is_some_and(is_duckduckgo_host) && link.path() == "/l/"
}

/// The page a redirect names in its `uddg` parameter, decoded once by the URL parser.
pub(super) fn redirect_target(link: &Url) -> Option<Url> {
    let (_, target) = link.query_pairs().find(|(key, _)| key == "uddg")?;
    Url::parse(&target).ok()
}
