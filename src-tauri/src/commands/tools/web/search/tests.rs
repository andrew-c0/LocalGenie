use super::pacing::reserve_slot;
use super::*;
use crate::commands::tools::limits::CONTENT_MAX_CHARS;
use crate::commands::tools::web::client::web_client;
use std::str::FromStr;
use std::time::{Duration, Instant};

fn enabled(ids: &[&str]) -> Vec<String> {
    ids.iter().map(|id| (*id).to_string()).collect()
}

fn hit(title: &str, snippet: &str) -> SearchHit {
    SearchHit {
        title: title.into(),
        url: format!("https://example.test/{}", title.replace(' ', "_")),
        snippet: snippet.into(),
    }
}

fn ok(label: &'static str, hits: Vec<SearchHit>) -> Outcome {
    Outcome {
        label,
        result: Ok(hits),
    }
}

#[test]
fn the_sources_have_the_ids_and_order_the_settings_expect() {
    assert_eq!(
        source_ids(),
        [
            "wikipedia",
            "hackernews",
            "stackoverflow",
            "npm",
            "crates",
            "duckduckgo"
        ]
    );
    let infos = source_infos();
    assert_eq!(infos.len(), 6);
    assert_eq!(infos[0].label, "Wikipedia");
    assert_eq!(infos[0].host, "en.wikipedia.org");
    for info in &infos {
        assert!(
            info.description.starts_with("Good for "),
            "{}",
            info.description
        );
    }
}

#[test]
fn source_info_serializes_with_camel_case_keys() {
    let json = serde_json::to_value(&source_infos()[0]).expect("serialize");
    assert_eq!(json["id"], "wikipedia");
    assert_eq!(json["label"], "Wikipedia");
    assert_eq!(json["host"], "en.wikipedia.org");
    assert!(json["description"].is_string());
}

#[test]
fn no_enabled_source_is_refused_with_the_settings_message() {
    assert_eq!(plan(None, &[]).err().as_deref(), Some(NONE_TURNED_ON));
    assert_eq!(
        plan(Some("npm"), &enabled(&["not-a-source"]))
            .err()
            .as_deref(),
        Some(NONE_TURNED_ON)
    );
}

#[test]
fn without_a_source_all_enabled_sources_are_planned_in_list_order() {
    let planned = plan(None, &enabled(&["npm", "wikipedia", "bogus"])).expect("plan");
    let ids: Vec<&str> = planned.iter().map(|source| source.id()).collect();
    assert_eq!(ids, ["wikipedia", "npm"]);
}

#[test]
fn a_named_source_must_be_enabled_and_the_refusal_names_the_enabled_ones() {
    let planned = plan(Some("npm"), &enabled(&["wikipedia", "npm"])).expect("plan");
    assert_eq!(planned.len(), 1);
    assert_eq!(planned[0].id(), "npm");

    let refusal = plan(Some("npm"), &enabled(&["wikipedia"]))
        .err()
        .expect("disabled");
    assert_eq!(
        refusal,
        "The source 'npm' is not turned on. Turned on: wikipedia."
    );
}

#[test]
fn an_unknown_source_is_refused_with_the_known_ones() {
    let refusal = plan(Some("bing"), &enabled(&["wikipedia"]))
        .err()
        .expect("unknown");
    assert_eq!(
        refusal,
        "Unknown search source 'bing'. The sources are: wikipedia, hackernews, stackoverflow, npm, crates, duckduckgo."
    );
}

#[test]
fn the_first_request_of_a_source_does_not_wait() {
    let now = Instant::now();
    let gap = Duration::from_millis(1100);
    let (wait, next) = reserve_slot(None, now, gap);
    assert!(wait.is_zero());
    assert_eq!(next, now + gap);
}

#[test]
fn a_request_within_the_gap_waits_for_the_rest_of_it() {
    let now = Instant::now();
    let gap = Duration::from_millis(1100);
    let busy_until = now + Duration::from_millis(500);
    let (wait, next) = reserve_slot(Some(busy_until), now, gap);
    assert_eq!(wait, Duration::from_millis(500));
    assert_eq!(next, busy_until + gap);
}

#[test]
fn a_gap_that_has_passed_costs_no_wait() {
    let now = Instant::now();
    let gap = Duration::from_millis(1100);
    let long_ago = now.checked_sub(Duration::from_secs(5)).unwrap_or(now);
    let (wait, next) = reserve_slot(Some(long_ago), now, gap);
    assert!(wait.is_zero());
    assert_eq!(next, now + gap);
}

#[test]
fn endpoints_encode_spaces_ampersands_and_unicode() {
    let url = endpoint(
        "https://example.test/api",
        &[("q", "a & b/ü c"), ("n", "5")],
    )
    .expect("url");
    let pairs: Vec<(String, String)> = url
        .query_pairs()
        .map(|(key, value)| (key.into_owned(), value.into_owned()))
        .collect();
    assert_eq!(
        pairs,
        [
            ("q".to_string(), "a & b/ü c".to_string()),
            ("n".to_string(), "5".to_string())
        ]
    );
    assert!(!url.as_str().contains(' '));
    assert!(url.as_str().contains("a+%26+b%2F%C3%BC+c"));
}

#[test]
fn path_segments_encode_spaces_and_question_marks() {
    let url = path_url("https://example.test/wiki/", &["Tom & Jerry?"]).expect("url");
    assert_eq!(url.as_str(), "https://example.test/wiki/Tom%20&%20Jerry%3F");
    let unicode = path_url("https://example.test/wiki/", &["Zürich"]).expect("url");
    assert_eq!(unicode.as_str(), "https://example.test/wiki/Z%C3%BCrich");
}

#[test]
fn scoped_package_names_keep_their_slash_between_segments() {
    let url = path_url("https://www.npmjs.com/package/", &["@scope", "tool"]).expect("url");
    assert_eq!(url.as_str(), "https://www.npmjs.com/package/@scope/tool");
}

#[test]
fn describe_joins_the_text_and_the_version() {
    assert_eq!(
        describe(Some(" A tool. "), "1.2.0"),
        "A tool. (version 1.2.0)"
    );
    assert_eq!(describe(None, "1.2.0"), "version 1.2.0");
    assert_eq!(describe(Some("Only text"), ""), "Only text");
    assert_eq!(describe(None, ""), "");
}

#[test]
fn merged_output_groups_by_source_and_numbers_across_groups() {
    let outcomes = [
        ok("Wikipedia", vec![hit("Rust", "A language.")]),
        ok("npm", vec![hit("left-pad", ""), hit("chalk", "Colors.")]),
    ];
    let output = merged_output(&outcomes, CONTENT_MAX_CHARS).expect("merged");
    assert_eq!(
        output.content,
        "Wikipedia\n1. Rust\n   https://example.test/Rust\n   A language.\n\nnpm\n2. left-pad\n   https://example.test/left-pad\n3. chalk\n   https://example.test/chalk\n   Colors."
    );
    assert!(!output.truncated);
}

#[test]
fn a_source_with_nothing_or_a_failure_is_one_line() {
    let outcomes = [
        ok("Wikipedia", vec![]),
        Outcome {
            label: "Hacker News",
            result: Err(WebError::Failed("HTTP 503".into())),
        },
        ok("npm", vec![hit("chalk", "")]),
    ];
    let output = merged_output(&outcomes, CONTENT_MAX_CHARS).expect("merged");
    let lines: Vec<&str> = output.content.lines().collect();
    assert_eq!(lines[0], "Wikipedia: no results.");
    assert_eq!(lines[2], "Hacker News: the search failed (HTTP 503).");
    assert_eq!(lines[4], "npm");
    assert_eq!(lines[5], "1. chalk");
}

#[test]
fn a_source_that_could_not_be_reached_is_one_line_when_others_answered() {
    let outcomes = [
        ok("npm", vec![hit("chalk", "")]),
        Outcome {
            label: "crates.io",
            result: Err(WebError::Unreachable("the request took too long".into())),
        },
    ];
    let output = merged_output(&outcomes, CONTENT_MAX_CHARS).expect("merged");
    assert!(output
        .content
        .ends_with("crates.io: could not reach the site (the request took too long)."));
}

#[test]
fn nothing_answering_and_the_last_source_unreachable_is_the_offline_failure() {
    let outcomes = [Outcome {
        label: "Wikipedia",
        result: Err(WebError::Unreachable("the request took too long".into())),
    }];
    let refusal = merged_output(&outcomes, CONTENT_MAX_CHARS).expect_err("offline");
    assert_eq!(
        refusal,
        "Could not reach the web: Wikipedia did not answer (the request took too long)."
    );
}

#[test]
fn failures_without_an_unreachable_source_are_still_a_result() {
    let outcomes = [Outcome {
        label: "npm",
        result: Err(WebError::Failed("HTTP 500".into())),
    }];
    let output = merged_output(&outcomes, CONTENT_MAX_CHARS).expect("merged");
    assert_eq!(output.content, "npm: the search failed (HTTP 500).");
}

#[test]
fn long_snippets_are_cut_to_the_snippet_limit() {
    let long = "é".repeat(SNIPPET_MAX_CHARS + 50);
    let outcomes = [ok("npm", vec![hit("pkg", &long)])];
    let output = merged_output(&outcomes, CONTENT_MAX_CHARS).expect("merged");
    let snippet = output.content.lines().last().expect("snippet line");
    assert_eq!(snippet.trim_start().chars().count(), SNIPPET_MAX_CHARS);
    assert!(snippet.trim_start().ends_with("..."));
}

#[test]
fn a_long_merged_list_is_capped_with_the_usual_note() {
    let hits: Vec<SearchHit> = (0..15)
        .map(|index| hit(&format!("title {index}"), &"s".repeat(SNIPPET_MAX_CHARS)))
        .collect();
    let outcomes = [ok("npm", hits.clone()), ok("crates.io", hits)];
    let output = merged_output(&outcomes, CONTENT_MAX_CHARS).expect("merged");
    assert!(output.truncated);
    assert!(output.content.contains("[truncated: showing 8000 of"));
}

#[test]
fn a_source_called_with_an_empty_answer_loop_stops_at_an_unreachable_site() {
    let sources = all();
    let mut asked = 0;
    let runtime = tokio::runtime::Builder::new_current_thread()
        .build()
        .expect("runtime");
    let outcomes = runtime.block_on(search_all(&sources, |_source| {
        asked += 1;
        std::future::ready(Err(WebError::Unreachable("no route".into())))
    }));
    assert_eq!(asked, 1);
    assert_eq!(outcomes.len(), 1);
}

#[test]
fn a_source_with_no_hits_does_not_stop_the_others() {
    let sources = all();
    let mut asked = 0;
    let runtime = tokio::runtime::Builder::new_current_thread()
        .build()
        .expect("runtime");
    let outcomes = runtime.block_on(search_all(&sources[..3], |source| {
        asked += 1;
        if source.id() == "wikipedia" {
            std::future::ready(Ok(Vec::new()))
        } else {
            std::future::ready(Err(WebError::Unreachable("no route".into())))
        }
    }));
    assert_eq!(asked, 3);
    assert_eq!(outcomes.len(), 3);
}

/// A source whose request goes somewhere other than its own host.
struct Elsewhere {
    url: &'static str,
}

impl SearchSource for Elsewhere {
    fn id(&self) -> &'static str {
        "elsewhere"
    }
    fn label(&self) -> &'static str {
        "Elsewhere"
    }
    fn host(&self) -> &'static str {
        "example.test"
    }
    fn description(&self) -> &'static str {
        "Good for tests."
    }
    fn build_request(&self, _query: &str, _limit: usize) -> Result<Url, String> {
        Url::from_str(self.url).map_err(|error| error.to_string())
    }
    fn parse(&self, _body: &str, _limit: usize) -> Result<Vec<SearchHit>, String> {
        Ok(Vec::new())
    }
}

#[tokio::test]
async fn a_request_to_another_host_or_scheme_is_refused_before_it_is_sent() {
    let client = web_client().expect("client");
    for url in [
        "https://evil.example.org/search",
        "http://example.test/search",
    ] {
        let source = Elsewhere { url };
        let refusal = query_source(&client, &source, "rust", 3)
            .await
            .expect_err("refused");
        assert!(
            matches!(
                &refusal,
                WebError::Failed(message) if message.contains("fixed addresses")
            ),
            "{url}: {refusal:?}"
        );
    }
}

#[tokio::test]
async fn a_source_that_cannot_build_its_address_is_a_failure() {
    struct Broken;
    impl SearchSource for Broken {
        fn id(&self) -> &'static str {
            "broken"
        }
        fn label(&self) -> &'static str {
            "Broken"
        }
        fn host(&self) -> &'static str {
            "example.test"
        }
        fn description(&self) -> &'static str {
            "Good for nothing."
        }
        fn build_request(&self, _query: &str, _limit: usize) -> Result<Url, String> {
            Err("no address".into())
        }
        fn parse(&self, _body: &str, _limit: usize) -> Result<Vec<SearchHit>, String> {
            Ok(Vec::new())
        }
    }
    let client = web_client().expect("client");
    let refusal = query_source(&client, &Broken, "rust", 3)
        .await
        .expect_err("broken");
    assert_eq!(refusal, WebError::Failed("no address".into()));
}
