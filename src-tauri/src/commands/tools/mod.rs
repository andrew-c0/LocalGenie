//! Native tools a chat model can call. `tool_list` gives the specs; `tool_execute` runs one call
//! from the model. Problems with a call (bad arguments, a path outside the allowed folders, an
//! unknown tool, a site that cannot be reached) come back as a readable `ok: false` result, not as
//! an error.

mod file_tools;
mod limits;
pub mod mcp;
pub mod open_written;
mod output;
mod paths;
mod spec;
mod system_info;
#[cfg(test)]
mod test_support;
mod web;
mod write_file;

use limits::{
    MCP_CALL_TIMEOUT_SECS, TOOL_TIMEOUT_SECS, WEB_FETCH_TIMEOUT_SECS, WEB_SEARCH_TIMEOUT_SECS,
};
use mcp::McpManager;
use sea_orm::DatabaseConnection;
use serde::{Deserialize, Serialize};
use spec::{
    ToolSpec, LIST_DIRECTORY, READ_IMAGE, READ_TEXT_FILE, SEARCH_HISTORY, SYSTEM_INFO, WEB_FETCH,
    WEB_SEARCH, WRITE_TEXT_FILE,
};
use std::path::PathBuf;
use std::time::{Duration, Instant};
use tauri::State;
use web::search::SearchSourceInfo;

// Drops the stored page versions of a scheduled `web_fetch` watch, when its schedule is deleted.
pub(crate) use web::watch_store::delete_scope as delete_watch_scope;
// The chipset the GenieX CLI reports, read once and kept; benchmark runs record it too.
pub(crate) use system_info::chipset;

const TIMED_OUT: &str = "The tool timed out";
const PATH_REQUIRED: &str = "The argument 'path' is required and must be a string";
/// The answer to a call of `search_history` that reaches the native runner. The app answers that tool itself,
/// from the Dispatch history, so nothing is searched here.
const SEARCH_HISTORY_IN_APP: &str =
    "search_history runs in the app, not in the native tool runner, so nothing was searched.";

/// What a tool produced when it succeeded. A failure is an `Err` message the model can read.
#[derive(Debug, PartialEq, Eq)]
struct ToolOutput {
    content: String,
    truncated: bool,
    attachment: Option<ToolAttachment>,
}

/// A file the model should look at, such as an image. The frontend reads it from `path`.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ToolAttachment {
    /// Canonical path of the file, without the Windows `\\?\` prefix.
    pub path: String,
    pub name: String,
    pub mime: String,
}

/// The result of one tool call, as the frontend stores it and the model reads it.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ToolResult {
    pub ok: bool,
    pub content: String,
    pub truncated: bool,
    pub duration_ms: u64,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub attachment: Option<ToolAttachment>,
}

/// The tools the model may be offered: the native tools, then the tools of the running MCP servers.
#[tauri::command]
pub async fn tool_list(mcp: State<'_, McpManager>) -> Result<Vec<ToolSpec>, String> {
    list_specs(&mcp)
}

fn list_specs(manager: &McpManager) -> Result<Vec<ToolSpec>, String> {
    let mut specs = spec::registry();
    specs.extend(mcp::tool_specs(manager)?);
    Ok(specs)
}

/// The public sources `web_search` can use, for the settings screen. No network call.
#[tauri::command]
pub async fn web_search_sources() -> Result<Vec<SearchSourceInfo>, String> {
    Ok(web::search::source_infos())
}

/// The optional settings of `tool_execute`. A field left out (or null) takes the default noted on it.
#[derive(Debug, Default, Deserialize)]
#[serde(default, rename_all = "camelCase")]
pub struct ToolExecuteOptions {
    /// Source ids the user turned on for `web_search` (null or empty when none).
    pub enabled_search_sources: Option<Vec<String>>,
    /// Most characters of text one result carries, clamped to 1000 to 40000 (null is 8000). Applies to
    /// file, web and MCP results.
    pub result_max_chars: Option<usize>,
    /// Turns `web_fetch` page rendering on or off for the call (null is on).
    pub render_pages: Option<bool>,
    /// Lets `web_fetch` read a page its site's robots.txt disallows (null is false: robots.txt is honoured).
    pub ignore_robots: Option<bool>,
    /// A schedule id. With `watch_run`, makes `web_fetch` compare the page with its text in the previous run.
    pub watch_scope: Option<String>,
    /// An id shared by every call of one scheduled run, and different on the next run.
    pub watch_run: Option<String>,
}

/// Run one tool call. `arguments` is the raw JSON string the model sent. `allowed_folders` are the
/// folders the user allowed for file tools. `options` holds the rest (see `ToolExecuteOptions`).
/// `app` runs the hidden webview that renders a JavaScript page for `web_fetch`. `watch_scope` and
/// `watch_run` are both needed for the watch; without them the call is unchanged. Each call runs under
/// its own time limit.
#[tauri::command]
pub async fn tool_execute(
    mcp: State<'_, McpManager>,
    db: State<'_, DatabaseConnection>,
    app: tauri::AppHandle,
    name: String,
    arguments: String,
    allowed_folders: Vec<String>,
    options: ToolExecuteOptions,
) -> Result<ToolResult, String> {
    let fetch = web::FetchOptions {
        renderer: options.render_pages.unwrap_or(true).then_some(&app),
        robots: web::RobotsPolicy::from_ignore_flag(options.ignore_robots),
        watch: web::WatchRun::new(
            &db,
            options.watch_scope.as_deref(),
            options.watch_run.as_deref(),
        ),
    };
    execute_tool(
        &mcp,
        name,
        arguments,
        allowed_folders,
        options.enabled_search_sources,
        options.result_max_chars,
        fetch,
    )
    .await
}

/// Run one call under its time limit. `fetch` sets how `web_fetch` runs: its renderer and whether
/// robots.txt is honoured.
async fn execute_tool(
    manager: &McpManager,
    name: String,
    arguments: String,
    allowed_folders: Vec<String>,
    enabled_search_sources: Option<Vec<String>>,
    result_max_chars: Option<usize>,
    fetch: web::FetchOptions<'_>,
) -> Result<ToolResult, String> {
    let started = Instant::now();
    let limit = Duration::from_secs(timeout_secs(&name));
    let timed_out = timed_out_message(&name);
    let enabled = enabled_search_sources.unwrap_or_default();
    let budget = output::result_budget(result_max_chars);
    let call = run_call(
        manager,
        &name,
        &arguments,
        &allowed_folders,
        &enabled,
        budget,
        fetch,
    );
    let outcome = match tokio::time::timeout(limit, call).await {
        Err(_elapsed) => Err(timed_out),
        Ok(result) => result,
    };
    Ok(tool_result(outcome, started.elapsed()))
}

/// Turn a tool outcome into the result the model and the UI read.
fn tool_result(outcome: Result<ToolOutput, String>, elapsed: Duration) -> ToolResult {
    let duration_ms = u64::try_from(elapsed.as_millis()).unwrap_or(u64::MAX);
    match outcome {
        Ok(output) => ToolResult {
            ok: true,
            content: output.content,
            truncated: output.truncated,
            duration_ms,
            attachment: output.attachment,
        },
        Err(message) => ToolResult {
            ok: false,
            content: message,
            truncated: false,
            duration_ms,
            attachment: None,
        },
    }
}

/// Route one call to its tool. `max_chars` is the result budget of the call; `fetch` applies to
/// `web_fetch` only.
async fn run_call(
    manager: &McpManager,
    name: &str,
    arguments: &str,
    allowed_folders: &[String],
    enabled_sources: &[String],
    max_chars: usize,
    fetch: web::FetchOptions<'_>,
) -> Result<ToolOutput, String> {
    match name {
        LIST_DIRECTORY | READ_TEXT_FILE | READ_IMAGE | WRITE_TEXT_FILE => {
            run_file_call(name, arguments, allowed_folders, max_chars).await
        }
        SYSTEM_INFO => system_info::run().await,
        SEARCH_HISTORY => Err(SEARCH_HISTORY_IN_APP.to_owned()),
        WEB_FETCH => web::fetch_tool(arguments, max_chars, fetch).await,
        WEB_SEARCH => web::search_tool(arguments, enabled_sources, max_chars).await,
        other if mcp::is_mcp_name(other) => {
            mcp::call_tool_output(manager, other, arguments, max_chars).await
        }
        other => Err(unknown_tool(other)),
    }
}

/// Run a file tool on a blocking thread: its path checks and reads touch the disk.
async fn run_file_call(
    name: &str,
    arguments: &str,
    allowed_folders: &[String],
    max_chars: usize,
) -> Result<ToolOutput, String> {
    let (name, arguments, allowed) = (
        name.to_string(),
        arguments.to_string(),
        allowed_folders.to_vec(),
    );
    tokio::task::spawn_blocking(move || file_call(&name, &arguments, &allowed, max_chars))
        .await
        .map_err(|error| format!("The tool could not run: {error}"))?
}

/// Run one file tool. Blocking file work: call from a blocking thread.
fn file_call(
    name: &str,
    arguments: &str,
    allowed_folders: &[String],
    max_chars: usize,
) -> Result<ToolOutput, String> {
    match name {
        LIST_DIRECTORY => list_call(arguments, allowed_folders, max_chars),
        READ_TEXT_FILE => read_text_call(arguments, allowed_folders, max_chars),
        READ_IMAGE => file_tools::read_image(&target_path(arguments, allowed_folders)?),
        WRITE_TEXT_FILE => write_file::write_call(arguments, allowed_folders),
        other => Err(unknown_tool(other)),
    }
}

/// `read_text_file`: the file named by `path`, from the character `start`.
fn read_text_call(
    arguments: &str,
    allowed_folders: &[String],
    max_chars: usize,
) -> Result<ToolOutput, String> {
    let path = target_path(arguments, allowed_folders)?;
    let start = start_argument(&parse_arguments(arguments)?)?;
    file_tools::read_text_file(&path, start, max_chars)
}

/// `list_directory`: the folder named by `path`, or the allowed folders when no path is given.
fn list_call(
    arguments: &str,
    allowed_folders: &[String],
    max_chars: usize,
) -> Result<ToolOutput, String> {
    match path_argument(arguments)?.filter(|path| !path.is_empty()) {
        Some(path) => {
            file_tools::list_directory(&paths::resolve_allowed(&path, allowed_folders)?, max_chars)
        }
        None => {
            let folders = paths::usable_folders(allowed_folders)?;
            Ok(file_tools::list_allowed_folders(&folders, max_chars))
        }
    }
}

fn unknown_tool(name: &str) -> String {
    format!(
        "Unknown tool '{name}'. The tools are {LIST_DIRECTORY}, {READ_TEXT_FILE}, {READ_IMAGE}, {WRITE_TEXT_FILE}, {WEB_FETCH}, {WEB_SEARCH} and {SYSTEM_INFO}."
    )
}

/// The time limit of a call: the web tools need longer than the file tools.
fn timeout_secs(name: &str) -> u64 {
    match name {
        WEB_FETCH => WEB_FETCH_TIMEOUT_SECS,
        WEB_SEARCH => WEB_SEARCH_TIMEOUT_SECS,
        other if mcp::is_mcp_name(other) => MCP_CALL_TIMEOUT_SECS,
        _ => TOOL_TIMEOUT_SECS,
    }
}

/// The text of a call that ran out of time. A web call that is still waiting is reported as an
/// unreachable site, so the frontend shows it as offline rather than as a tool bug.
fn timed_out_message(name: &str) -> String {
    match name {
        WEB_FETCH => web::fetch_timeout_text(),
        WEB_SEARCH => web::timeout_text(),
        _ => TIMED_OUT.into(),
    }
}

/// The `path` argument of a call, resolved inside the allowed folders.
fn target_path(arguments: &str, allowed_folders: &[String]) -> Result<PathBuf, String> {
    let path = path_argument(arguments)?.ok_or_else(|| PATH_REQUIRED.to_string())?;
    paths::resolve_allowed(&path, allowed_folders)
}

/// The `start` argument of the tools that read in windows: a character offset, 0 when not given.
fn start_argument(args: &serde_json::Value) -> Result<usize, String> {
    match args.get("start") {
        None | Some(serde_json::Value::Null) => Ok(0),
        Some(value) => value
            .as_u64()
            .and_then(|number| usize::try_from(number).ok())
            .ok_or_else(|| "The argument 'start' must be a whole number, 0 or more.".into()),
    }
}

/// The `path` argument as text: `None` when it is left out. A non-string value is an error.
fn path_argument(arguments: &str) -> Result<Option<String>, String> {
    let args = parse_arguments(arguments)?;
    match args.get("path") {
        None => Ok(None),
        Some(serde_json::Value::String(path)) => Ok(Some(path.clone())),
        Some(_) => Err(PATH_REQUIRED.to_string()),
    }
}

/// Parse the model's arguments. Empty arguments count as an empty object.
fn parse_arguments(arguments: &str) -> Result<serde_json::Value, String> {
    if arguments.trim().is_empty() {
        return Ok(serde_json::json!({}));
    }
    serde_json::from_str(arguments).map_err(|e| format!("The arguments are not valid JSON: {e}"))
}

#[cfg(test)]
mod tests;
