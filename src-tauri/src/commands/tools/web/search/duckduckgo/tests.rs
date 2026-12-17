use super::parse::*;
use super::*;

/// Two results, an ad, a duplicate, a link that is not a web page and a DuckDuckGo link.
const HTML_SAMPLE: &str = r#"<html><body><div id="links" class="results">
<div class="result results_links results_links_deep web-result ">
  <h2 class="result__title"><a rel="nofollow" class="result__a" href="//duckduckgo.com/l/?uddg=https%3A%2F%2Fwww.rust-lang.org%2F&amp;rut=abc">Rust   Programming
     Language</a></h2>
  <a class="result__snippet" href="//duckduckgo.com/l/?uddg=https%3A%2F%2Fwww.rust-lang.org%2F&amp;rut=abc">A language  empowering
   everyone &amp; reliable.</a>
</div>
<div class="result results_links results_links_deep result--ad result--ad--small">
  <a class="result__a" href="//duckduckgo.com/y.js?ad_provider=x">Sponsored result</a>
  <a class="result__snippet">Buy now</a>
</div>
<div class="result"><a class="result__a" href="https://doc.rust-lang.org/book/">The Rust Book</a><a class="result__snippet">Learn   Rust.</a></div>
<div class="result"><a class="result__a" href="//duckduckgo.com/l/?uddg=https%3A%2F%2Fexample.org%2Fa%3Fq%3D%C3%BC%26x%3D1&amp;rut=zz">Encoded   link</a><a class="result__snippet">Percent encoded.</a></div>
<div class="result"><a class="result__a" href="https://www.rust-lang.org/">Same page again</a></div>
<div class="result"><a class="result__a" href="mailto:someone@example.org">Mail link</a></div>
<div class="result"><a class="result__a" href="javascript:void(0)">Script link</a></div>
<div class="result"><a class="result__a" href="/?q=rust&amp;ia=web">Back to search</a></div>
<div class="result"><a class="result__a" href="https://duckduckgo.com/about">About DuckDuckGo</a></div>
<div class="result"><a class="result__a" href="//duckduckgo.com/l/?uddg=https%3A%2F%2Fduckduckgo.com%2F">Redirect to DuckDuckGo</a></div>
<div class="result"><a class="result__a" href="https://example.net/empty">   </a></div>
</div></body></html>"#;

/// The Lite layout: a link row, then its snippet row. One result links to DuckDuckGo itself.
const LITE_SAMPLE: &str = r#"<html><body><table>
<tr><td valign="top">1.&nbsp;</td><td><a rel="nofollow" href="//duckduckgo.com/l/?uddg=https%3A%2F%2Fwww.python.org%2F&amp;rut=q" class='result-link'>Python.org</a></td></tr>
<tr><td>&nbsp;</td><td class='result-snippet'>The official   home of
  the Python language.</td></tr>
<tr><td valign="top">2.&nbsp;</td><td><a rel="nofollow" href="https://docs.python.org/3/" class='result-link'>Python docs</a></td></tr>
<tr><td>&nbsp;</td><td class='result-snippet'>Reference &amp; tutorial.</td></tr>
<tr><td><a href="/?q=python" class='result-link'>Internal</a></td></tr>
<tr><td>&nbsp;</td><td class='result-snippet'>Internal snippet</td></tr>
</table></body></html>"#;

fn hit(title: &str, url: &str, snippet: &str) -> SearchHit {
    SearchHit {
        title: title.into(),
        url: url.into(),
        snippet: snippet.into(),
    }
}

#[test]
fn the_html_page_gives_titles_unwrapped_links_and_plain_snippets() {
    let hits = parse_html(HTML_SAMPLE, 10);
    assert_eq!(
        hits,
        [
            hit(
                "Rust Programming Language",
                "https://www.rust-lang.org/",
                "A language empowering everyone & reliable."
            ),
            hit(
                "The Rust Book",
                "https://doc.rust-lang.org/book/",
                "Learn Rust."
            ),
            hit(
                "Encoded link",
                "https://example.org/a?q=%C3%BC&x=1",
                "Percent encoded."
            ),
        ]
    );
}

#[test]
fn the_html_page_keeps_the_limit() {
    assert_eq!(parse_html(HTML_SAMPLE, 1).len(), 1);
    assert_eq!(parse_html(HTML_SAMPLE, 2)[1].title, "The Rust Book");
}

#[test]
fn the_lite_page_pairs_each_link_with_the_snippet_after_it() {
    let hits = parse_lite(LITE_SAMPLE, 10);
    assert_eq!(
        hits,
        [
            hit(
                "Python.org",
                "https://www.python.org/",
                "The official home of the Python language."
            ),
            hit(
                "Python docs",
                "https://docs.python.org/3/",
                "Reference & tutorial."
            ),
        ]
    );
}

#[test]
fn a_page_with_no_result_markup_gives_no_hits() {
    assert!(parse_html("<html><body><p>Hello</p></body></html>", 10).is_empty());
    assert!(parse_lite("<html><body><p>Hello</p></body></html>", 10).is_empty());
}

#[test]
fn redirects_are_unwrapped_with_their_percent_encoding_and_slashes() {
    assert_eq!(
        result_url(
            "//duckduckgo.com/l/?uddg=https%3A%2F%2Fexample.org%2Fa%3Fq%3D%C3%BC%26x%3D1&rut=zz"
        )
        .as_deref(),
        Some("https://example.org/a?q=%C3%BC&x=1")
    );
    assert_eq!(
        result_url("https://duckduckgo.com/l/?uddg=https%3A%2F%2Fexample.org%2F").as_deref(),
        Some("https://example.org/")
    );
}

#[test]
fn direct_web_links_are_kept_as_they_are() {
    assert_eq!(
        result_url("https://doc.rust-lang.org/book/").as_deref(),
        Some("https://doc.rust-lang.org/book/")
    );
    assert_eq!(
        result_url("http://example.org/page").as_deref(),
        Some("http://example.org/page")
    );
}

#[test]
fn links_that_are_not_web_pages_or_stay_on_duckduckgo_are_dropped() {
    for href in [
        "mailto:someone@example.org",
        "javascript:void(0)",
        "ftp://example.org/file",
        "/?q=rust",
        "//html.duckduckgo.com/html/",
        "https://duckduckgo.com/about",
        "",
        "//duckduckgo.com/l/?uddg=https%3A%2F%2Fduckduckgo.com%2F",
        "//duckduckgo.com/l/?rut=no-target",
    ] {
        assert_eq!(result_url(href), None, "{href}");
    }
}

#[test]
fn a_result_needs_a_title_and_is_listed_once() {
    let raw = vec![
        RawHit {
            title: String::new(),
            href: "https://example.org/untitled".into(),
            snippet: String::new(),
        },
        RawHit {
            title: "First".into(),
            href: "https://example.org/same".into(),
            snippet: "one".into(),
        },
        RawHit {
            title: "Again".into(),
            href: "https://example.org/same".into(),
            snippet: "two".into(),
        },
    ];
    assert_eq!(
        collect_hits(raw, 10),
        [hit("First", "https://example.org/same", "one")]
    );
}

#[test]
fn each_challenge_marker_on_a_page_with_no_results_is_a_challenge() {
    for marker in CHALLENGE_MARKERS {
        let body = format!("<html><body><div>{marker}</div></body></html>");
        assert_eq!(challenge_marker(&body), Some(marker), "{marker}");
        assert_eq!(
            classify_answer(Page::Html, StatusCode::OK, &body),
            Err(Refusal::Challenged(HUMAN_CHECK.into())),
            "{marker}"
        );
    }
}

#[test]
fn markers_are_found_in_any_case() {
    assert_eq!(
        challenge_marker("<p>Please solve the CAPTCHA</p>"),
        Some("captcha")
    );
    assert_eq!(challenge_marker("<p>Ordinary page</p>"), None);
}

#[test]
fn a_page_with_results_is_read_even_when_a_result_quotes_a_marker_word() {
    let body = HTML_SAMPLE.replace(
        "Learn   Rust.",
        "Why every captcha is different and unusual traffic too.",
    );
    let Ok(Reading::Results(hits)) = classify_answer(Page::Html, StatusCode::OK, &body) else {
        panic!("results expected");
    };
    assert_eq!(hits.len(), 3);
}

#[test]
fn a_status_of_202_or_429_is_a_challenge_whatever_the_body() {
    assert_eq!(
        classify_answer(Page::Html, StatusCode::ACCEPTED, HTML_SAMPLE),
        Err(Refusal::Challenged("HTTP 202".into()))
    );
    assert_eq!(
        classify_answer(Page::Lite, StatusCode::TOO_MANY_REQUESTS, ""),
        Err(Refusal::Challenged("HTTP 429".into()))
    );
}

#[test]
fn a_page_that_says_there_are_no_results_is_an_empty_answer() {
    let body = "<html><body><div class='no-results'>No results.</div></body></html>";
    assert_eq!(
        classify_answer(Page::Html, StatusCode::OK, body),
        Ok(Reading::NoResults)
    );
    assert_eq!(hits_of(Reading::NoResults), Ok(Vec::new()));
}

#[test]
fn a_page_with_nothing_readable_says_the_layout_may_have_changed() {
    let body = "<html><body><div class='new-layout'>Something new</div></body></html>";
    assert_eq!(
        classify_answer(Page::Html, StatusCode::OK, body),
        Ok(Reading::Unreadable)
    );
    assert_eq!(
        hits_of(Reading::Unreadable),
        Err(WebError::Failed(
            "DuckDuckGo returned a page this app cannot read. The source may have changed.".into()
        ))
    );
}

#[test]
fn a_status_other_than_success_without_a_marker_is_a_status_refusal() {
    assert_eq!(
        classify_answer(
            Page::Html,
            StatusCode::INTERNAL_SERVER_ERROR,
            "<html></html>"
        ),
        Err(Refusal::Status(StatusCode::INTERNAL_SERVER_ERROR))
    );
}

#[test]
fn the_challenge_text_names_the_reason_and_the_pause() {
    assert_eq!(
        challenged_text("HTTP 429"),
        "DuckDuckGo is limiting automated searches (HTTP 429). The source is paused for 15 minutes. Try again later or use another source."
    );
}

#[test]
fn a_request_that_gets_no_answer_names_duckduckgo_and_keeps_the_cause() {
    assert_eq!(
        reach_error(WebError::Unreachable("the request took too long".into())),
        WebError::Unreachable("Failed to reach DuckDuckGo: the request took too long".into())
    );
    assert_eq!(
        reach_error(WebError::Failed("HTTP 500".into())),
        WebError::Failed("HTTP 500".into())
    );
}

#[test]
fn both_pages_are_fixed_https_addresses_on_duckduckgo() {
    for page in [Page::Html, Page::Lite] {
        let url = page.url().expect("address");
        assert_eq!(url.scheme(), "https");
        assert!(url.host_str().is_some_and(is_duckduckgo_host), "{url}");
    }
    assert_eq!(
        Page::Html.url().expect("address").host_str(),
        Some("html.duckduckgo.com")
    );
}

#[test]
fn the_source_is_listed_as_unofficial_best_effort_and_names_duckduckgo() {
    let source = DuckDuckGo;
    assert_eq!(source.id(), "duckduckgo");
    assert_eq!(source.label(), "Web (DuckDuckGo)");
    assert_eq!(source.host(), "duckduckgo.com");
    assert!(source.description().starts_with("Good for "));
    for words in ["unofficial", "may stop working", "goes to DuckDuckGo"] {
        assert!(source.description().contains(words), "{words}");
    }
    assert_eq!(source.min_interval(), Duration::from_millis(5000));
}

#[test]
fn the_trait_parse_reads_the_html_page_and_refuses_a_page_it_cannot_read() {
    assert_eq!(
        DuckDuckGo.parse(HTML_SAMPLE, 10).map(|hits| hits.len()),
        Ok(3)
    );
    assert_eq!(
        DuckDuckGo.parse("<html><body><p>Changed</p></body></html>", 10),
        Err(READ_FAILED.into())
    );
    assert_eq!(
        DuckDuckGo.parse("<html>No results.</html>", 10),
        Ok(Vec::new())
    );
}

#[tokio::test]
async fn a_stored_answer_is_served_with_its_limit_and_no_request() {
    let query = "  DDG   Stored  Answer ";
    let key = duckduckgo_guard::cache_key(query);
    duckduckgo_guard::store_answer(
        key,
        &[
            hit("One", "https://example.org/1", ""),
            hit("Two", "https://example.org/2", ""),
        ],
    )
    .expect("store");
    let client = crate::commands::tools::web::client::web_client().expect("client");
    let hits = answer(&client, "ddg stored answer", 1)
        .await
        .expect("cached answer");
    assert_eq!(hits, [hit("One", "https://example.org/1", "")]);
}

/// Runs one real query on DuckDuckGo and prints the results. Not run by default: it sends a
/// request to the site. Run with `cargo test duckduckgo -- --ignored --nocapture`.
#[tokio::test]
#[ignore = "live: sends one real search to DuckDuckGo"]
async fn live_query_prints_the_results() {
    let client = crate::commands::tools::web::client::web_client().expect("client");
    let hits = answer(&client, "rust programming language", 5)
        .await
        .expect("a live search");
    for (number, hit) in hits.iter().enumerate() {
        println!(
            "{}. {}\n   {}\n   {}",
            number + 1,
            hit.title,
            hit.url,
            hit.snippet
        );
    }
    assert!(!hits.is_empty(), "no results");
}
