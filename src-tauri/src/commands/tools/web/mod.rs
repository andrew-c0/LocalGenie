//! The web tools. `web_fetch` reads one page, text file or PDF; `web_search` asks the public sources. This
//! module checks the arguments; the work is in `fetch` (pages) and `search` (sources), over the shared
//! client of `client` and the robots.txt cache of `robots`.
mod charset;
mod client;
mod feeds;
mod fetch;
mod find;
mod html_text;
mod links;
mod markdown;
mod outline;
mod page_cache;
mod page_data;
mod pdf;
mod render;
mod robots;
pub(super) mod search;
mod watch;
pub(super) mod watch_store;

pub(super) use robots::RobotsPolicy;

use super::limits::{
    FIND_MAX_CHARS, QUERY_MAX_CHARS, SEARCH_LIMIT_DEFAULT, SEARCH_LIMIT_MAX, SEARCH_LIMIT_MIN,
    WATCH_ID_MAX_CHARS,
};
use super::{parse_arguments, start_argument, ToolOutput};
use sea_orm::DatabaseConnection;
use serde_json::Value;
use std::fmt;
use tauri::AppHandle;

/// How one `web_fetch` call runs beyond its arguments: `renderer` is the app whose hidden webview
/// may render a page that needs JavaScript (`None` reads the static HTML only), `robots` says
/// whether the site's robots.txt is honoured, and `watch` is the scheduled run the call belongs to,
/// if any. The default renders nothing, honours robots.txt and watches nothing.
#[derive(Debug, Clone, Copy, Default)]
pub(super) struct FetchOptions<'a> {
    pub(super) renderer: Option<&'a AppHandle>,
    pub(super) robots: RobotsPolicy,
    pub(super) watch: Option<WatchRun<'a>>,
}

/// One run of a scheduled Dispatch watch, which a `web_fetch` call belongs to: the schedule (`scope`),
/// the run (`run`, the same for every call within one run) and the database that keeps the page
/// versions from one run to the next.
#[derive(Clone, Copy)]
pub(super) struct WatchRun<'a> {
    pub(super) db: &'a DatabaseConnection,
    pub(super) scope: &'a str,
    pub(super) run: &'a str,
}

impl<'a> WatchRun<'a> {
    /// The watch of a call that names both a schedule and a run, or `None` (see `watch_ids`).
    pub(super) fn new(
        db: &'a DatabaseConnection,
        scope: Option<&'a str>,
        run: Option<&'a str>,
    ) -> Option<Self> {
        let (scope, run) = watch_ids(scope, run)?;
        Some(Self { db, scope, run })
    }
}

/// The schedule and run ids of a watch, trimmed. Without both, or with a blank or over-long id, the
/// call watches nothing and `None` is returned.
pub(super) fn watch_ids<'a>(
    scope: Option<&'a str>,
    run: Option<&'a str>,
) -> Option<(&'a str, &'a str)> {
    Some((usable_id(scope?)?, usable_id(run?)?))
}

impl fmt::Debug for WatchRun<'_> {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        f.debug_struct("WatchRun")
            .field("scope", &self.scope)
            .field("run", &self.run)
            .finish_non_exhaustive()
    }
}

/// A schedule or run id with its white space trimmed, or `None` when it is blank or too long.
fn usable_id(id: &str) -> Option<&str> {
    let trimmed = id.trim();
    (!trimmed.is_empty() && trimmed.chars().count() <= WATCH_ID_MAX_CHARS).then_some(trimmed)
}

/// `web_fetch`: the page at the `url` argument, from the `start` character, or the passages that
/// match the `find` argument, in windows of `max_chars` characters, read under `options`.
pub(super) async fn fetch_tool(
    arguments: &str,
    max_chars: usize,
    options: FetchOptions<'_>,
) -> Result<ToolOutput, String> {
    let args = parse_arguments(arguments)?;
    let url = string_argument(&args, "url")?;
    let start = start_argument(&args)?;
    let find = find_argument(&args)?;
    let read = fetch::PageRead {
        start,
        find: find.as_deref(),
    };
    let client = client::web_client()?;
    fetch::fetch_page(
        &url,
        read,
        max_chars,
        &client,
        &robots::ROBOTS_CACHE,
        options,
    )
    .await
}

/// The `find` argument of `web_fetch`: the text to look for. Blank counts as not given, and a longer
/// text is cut to `FIND_MAX_CHARS` characters.
fn find_argument(args: &Value) -> Result<Option<String>, String> {
    let find = optional_string_argument(args, "find")?;
    Ok(find.map(|text| text.chars().take(FIND_MAX_CHARS).collect()))
}

/// `web_search`: the query on the enabled sources, or on the one `source` names. The list is
/// capped at `max_chars`.
pub(super) async fn search_tool(
    arguments: &str,
    enabled: &[String],
    max_chars: usize,
) -> Result<ToolOutput, String> {
    let args = parse_arguments(arguments)?;
    let query = query_argument(&args)?;
    let limit = limit_argument(&args)?;
    let source = optional_string_argument(&args, "source")?;
    let sources = search::plan(source.as_deref(), enabled)?;
    let client = client::web_client()?;
    let outcomes = search::search_all(&sources, |source| source.ask(&client, &query, limit)).await;
    search::merged_output(&outcomes, max_chars)
}

/// The text of a `web_search` call that ran out of time: an unreachable site, in the shared offline form.
pub(super) fn timeout_text() -> String {
    client::WebError::Unreachable(client::TOOK_TOO_LONG.into()).message()
}

/// The text of a `web_fetch` call that ran out of time: the same slow-site text a page request gives.
pub(super) fn fetch_timeout_text() -> String {
    fetch::SLOW_SITE_TEXT.to_owned()
}

/// The `url` or `query` argument: required, a string.
fn string_argument(args: &Value, name: &str) -> Result<String, String> {
    args.get(name)
        .and_then(Value::as_str)
        .map(str::to_owned)
        .ok_or_else(|| format!("The argument '{name}' is required and must be a string"))
}

/// An optional string argument. Null and blank count as not given.
fn optional_string_argument(args: &Value, name: &str) -> Result<Option<String>, String> {
    match args.get(name) {
        None | Some(Value::Null) => Ok(None),
        Some(value) => value
            .as_str()
            .map(|text| Some(text.trim().to_string()).filter(|text| !text.is_empty()))
            .ok_or_else(|| format!("The argument '{name}' must be a string")),
    }
}

/// The `query` argument of `web_search`: trimmed, not empty, not too long.
fn query_argument(args: &Value) -> Result<String, String> {
    let query = string_argument(args, "query")?;
    let trimmed = query.trim();
    if trimmed.is_empty() {
        return Err("The argument 'query' is empty.".into());
    }
    if trimmed.chars().count() > QUERY_MAX_CHARS {
        return Err(format!(
            "The argument 'query' is too long. The limit is {QUERY_MAX_CHARS} characters."
        ));
    }
    Ok(trimmed.to_string())
}

/// The `limit` argument of `web_search`: a whole number from 1 to 10, 5 when not given.
fn limit_argument(args: &Value) -> Result<usize, String> {
    match args.get("limit") {
        None | Some(Value::Null) => Ok(SEARCH_LIMIT_DEFAULT),
        Some(value) => value
            .as_u64()
            .and_then(|number| usize::try_from(number).ok())
            .filter(|limit| (SEARCH_LIMIT_MIN..=SEARCH_LIMIT_MAX).contains(limit))
            .ok_or_else(|| {
                format!(
                    "The argument 'limit' must be a whole number from {SEARCH_LIMIT_MIN} to {SEARCH_LIMIT_MAX}."
                )
            }),
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::commands::tools::limits::CONTENT_MAX_CHARS;
    use serde_json::json;

    #[test]
    fn start_defaults_to_zero_and_must_be_a_whole_number() {
        assert_eq!(start_argument(&json!({})), Ok(0));
        assert_eq!(start_argument(&json!({ "start": null })), Ok(0));
        assert_eq!(start_argument(&json!({ "start": 7000 })), Ok(7000));
        for bad in [
            json!({ "start": -1 }),
            json!({ "start": "3" }),
            json!({ "start": 1.5 }),
        ] {
            let refusal = start_argument(&bad).expect_err("bad start");
            assert_eq!(
                refusal,
                "The argument 'start' must be a whole number, 0 or more."
            );
        }
    }

    #[test]
    fn url_and_query_are_required_strings() {
        let missing = string_argument(&json!({}), "url").expect_err("missing");
        assert_eq!(
            missing,
            "The argument 'url' is required and must be a string"
        );
        assert!(string_argument(&json!({ "url": 3 }), "url").is_err());
        assert_eq!(
            string_argument(&json!({ "url": "https://a.example" }), "url").as_deref(),
            Ok("https://a.example")
        );
    }

    #[test]
    fn query_is_trimmed_and_checked_for_length() {
        assert_eq!(
            query_argument(&json!({ "query": "  rust  " })),
            Ok("rust".into())
        );
        assert_eq!(
            query_argument(&json!({ "query": "   " })).expect_err("blank"),
            "The argument 'query' is empty."
        );
        let long = "q".repeat(QUERY_MAX_CHARS + 1);
        assert!(query_argument(&json!({ "query": long }))
            .expect_err("long")
            .starts_with("The argument 'query' is too long"));
        let at_limit = "q".repeat(QUERY_MAX_CHARS);
        assert!(query_argument(&json!({ "query": at_limit })).is_ok());
    }

    #[test]
    fn limit_is_a_whole_number_from_one_to_ten_with_a_default_of_five() {
        assert_eq!(limit_argument(&json!({})), Ok(5));
        assert_eq!(limit_argument(&json!({ "limit": 1 })), Ok(1));
        assert_eq!(limit_argument(&json!({ "limit": 10 })), Ok(10));
        for bad in [
            json!({ "limit": 0 }),
            json!({ "limit": 11 }),
            json!({ "limit": "4" }),
        ] {
            let refusal = limit_argument(&bad).expect_err("bad limit");
            assert_eq!(
                refusal,
                "The argument 'limit' must be a whole number from 1 to 10."
            );
        }
    }

    #[test]
    fn a_blank_source_is_the_same_as_none_and_a_non_string_is_refused() {
        assert_eq!(optional_string_argument(&json!({}), "source"), Ok(None));
        assert_eq!(
            optional_string_argument(&json!({ "source": " " }), "source"),
            Ok(None)
        );
        assert_eq!(
            optional_string_argument(&json!({ "source": " npm " }), "source"),
            Ok(Some("npm".into()))
        );
        assert_eq!(
            optional_string_argument(&json!({ "source": 4 }), "source"),
            Err("The argument 'source' must be a string".into())
        );
    }

    #[test]
    fn a_blank_find_is_absent_and_a_long_one_is_cut() {
        assert_eq!(find_argument(&json!({})), Ok(None));
        assert_eq!(find_argument(&json!({ "find": "  " })), Ok(None));
        assert_eq!(
            find_argument(&json!({ "find": " preț " })),
            Ok(Some("preț".into()))
        );
        let long = "f".repeat(FIND_MAX_CHARS + 30);
        let cut = find_argument(&json!({ "find": long }))
            .expect("long")
            .expect("some");
        assert_eq!(cut.chars().count(), FIND_MAX_CHARS);
        assert_eq!(
            find_argument(&json!({ "find": 3 })),
            Err("The argument 'find' must be a string".into())
        );
    }

    #[test]
    fn a_watch_needs_a_schedule_and_a_run_that_are_not_blank_or_too_long() {
        assert_eq!(
            watch_ids(Some(" sched-1 "), Some("run-7")),
            Some(("sched-1", "run-7"))
        );
        assert_eq!(watch_ids(None, Some("run-7")), None);
        assert_eq!(watch_ids(Some("sched-1"), None), None);
        assert_eq!(watch_ids(Some("  "), Some("run-7")), None);
        assert_eq!(watch_ids(Some("sched-1"), Some("")), None);
        let long = "x".repeat(WATCH_ID_MAX_CHARS + 1);
        assert_eq!(watch_ids(Some(&long), Some("run-7")), None);
        let at_limit = "x".repeat(WATCH_ID_MAX_CHARS);
        assert!(watch_ids(Some(&at_limit), Some("run-7")).is_some());
    }

    #[tokio::test]
    async fn fetch_tool_checks_its_arguments_before_any_request() {
        let missing = fetch_tool("{}", CONTENT_MAX_CHARS, FetchOptions::default())
            .await
            .expect_err("missing url");
        assert!(missing.contains("'url' is required"));
        let negative = fetch_tool(
            r#"{"url":"https://example.com","start":-4}"#,
            CONTENT_MAX_CHARS,
            FetchOptions::default(),
        )
        .await
        .expect_err("negative start");
        assert!(negative.contains("'start'"));
        let refused = fetch_tool(
            r#"{"url":"http://169.254.169.254/"}"#,
            CONTENT_MAX_CHARS,
            FetchOptions::default(),
        )
        .await
        .expect_err("metadata address");
        assert_eq!(refused, client::NON_PUBLIC_ADDRESS);
    }

    #[tokio::test]
    async fn search_tool_refuses_when_no_source_is_on_or_the_named_one_is_off() {
        let none = search_tool(r#"{"query":"rust"}"#, &[], CONTENT_MAX_CHARS)
            .await
            .expect_err("none on");
        assert_eq!(none, "No search source is turned on in Settings > Tools.");

        let off = search_tool(
            r#"{"query":"rust","source":"npm"}"#,
            &["wikipedia".into()],
            CONTENT_MAX_CHARS,
        )
        .await
        .expect_err("npm off");
        assert_eq!(
            off,
            "The source 'npm' is not turned on. Turned on: wikipedia."
        );

        let bad_limit = search_tool(
            r#"{"query":"rust","limit":50}"#,
            &["npm".into()],
            CONTENT_MAX_CHARS,
        )
        .await
        .expect_err("limit");
        assert!(bad_limit.contains("'limit'"));
    }
}
