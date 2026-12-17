use super::{
    execute_tool, list_specs, tool_result, ToolAttachment, ToolOutput, ToolResult,
    SEARCH_HISTORY_IN_APP,
};
use crate::commands::tools::limits::RENDER_TIMEOUT_SECS;
use crate::commands::tools::mcp::McpManager;
use crate::commands::tools::paths::display_path;
use crate::commands::tools::test_support::TempTree;
use crate::commands::tools::web::FetchOptions;
use std::time::Duration;

/// A PNG header with padding, enough for `read_image` to accept the file.
const PNG_BYTES: &[u8] = &[0x89, b'P', b'N', b'G', 0x0D, 0x0A, 0x1A, 0x0A, 0, 0, 0, 0];

// Tests run without an app, so the web_fetch renderer is off.
async fn execute(name: &str, arguments: &str, allowed: Vec<String>) -> ToolResult {
    execute_tool(
        &McpManager::default(),
        name.into(),
        arguments.into(),
        allowed,
        None,
        None,
        FetchOptions::default(),
    )
    .await
    .expect("execute_tool returns Ok for tool-level problems")
}

async fn execute_with_sources(arguments: &str, enabled: &[&str]) -> ToolResult {
    let sources = enabled.iter().map(|id| (*id).to_string()).collect();
    execute_tool(
        &McpManager::default(),
        "web_search".into(),
        arguments.into(),
        vec![],
        Some(sources),
        None,
        FetchOptions::default(),
    )
    .await
    .expect("execute_tool returns Ok for tool-level problems")
}

#[tokio::test]
async fn result_max_chars_sets_the_size_of_a_file_result_and_is_clamped() {
    let tree = TempTree::new("exec-budget");
    let file = tree.file("long.txt", "a".repeat(40_000).as_bytes());
    let arguments = serde_json::json!({ "path": file }).to_string();
    let allowed = vec![tree.path().to_string_lossy().into_owned()];
    let manager = McpManager::default();
    let cases = [
        (
            Some(1200),
            "\n[truncated: showing characters 1-1040 of 40000; call again with start=1040 to read on]",
        ),
        (
            Some(10),
            "\n[truncated: showing characters 1-840 of 40000; call again with start=840 to read on]",
        ),
        (
            None,
            "\n[truncated: showing characters 1-7840 of 40000; call again with start=7840 to read on]",
        ),
    ];
    for (budget, note) in cases {
        let result = execute_tool(
            &manager,
            "read_text_file".into(),
            arguments.clone(),
            allowed.clone(),
            None,
            budget,
            FetchOptions::default(),
        )
        .await
        .expect("execute_tool returns Ok");
        assert!(result.truncated, "{budget:?}");
        assert!(
            result.content.ends_with(note),
            "{budget:?}: {}",
            result.content
        );
    }
}

#[test]
fn tool_list_returns_the_file_tools_then_the_web_tools_then_system_info() {
    let specs = list_specs(&McpManager::default()).expect("list");
    let names: Vec<&str> = specs.iter().map(|spec| spec.name.as_str()).collect();
    assert_eq!(
        names,
        [
            "list_directory",
            "read_text_file",
            "read_image",
            "write_text_file",
            "web_fetch",
            "web_search",
            "system_info",
            "search_history"
        ]
    );
}

#[tokio::test]
async fn search_history_reaching_the_runner_is_a_readable_failure() {
    let result = execute("search_history", r#"{"query": "Iasi"}"#, vec![]).await;
    assert!(!result.ok);
    assert_eq!(result.content, SEARCH_HISTORY_IN_APP);
    assert!(result.attachment.is_none());
}

#[tokio::test]
async fn system_info_runs_without_allowed_folders_and_ignores_arguments() {
    for arguments in ["", "{}", r#"{"verbose": true}"#] {
        let result = execute("system_info", arguments, vec![]).await;
        assert!(result.ok, "{arguments}: {}", result.content);
        assert!(!result.truncated);
        for label in ["Date: ", "Time: ", "Operating system: ", "Memory: "] {
            assert!(
                result.content.contains(label),
                "{label}: {}",
                result.content
            );
        }
        assert!(!result.content.contains("No folders are allowed"));
    }
}

#[tokio::test]
async fn an_mcp_tool_that_is_not_running_is_a_readable_failure() {
    let result = execute("mcp__docs__search", "{}", vec![]).await;
    assert!(!result.ok);
    assert_eq!(
        result.content,
        "The tool 'mcp__docs__search' is not running: its MCP server is stopped or failed."
    );
}

#[tokio::test]
async fn web_search_sources_lists_the_six_sources_in_camel_case() {
    let sources = super::web_search_sources().await.expect("sources");
    let ids: Vec<&str> = sources.iter().map(|source| source.id.as_str()).collect();
    assert_eq!(
        ids,
        [
            "wikipedia",
            "hackernews",
            "stackoverflow",
            "npm",
            "crates",
            "duckduckgo"
        ]
    );
    let json = serde_json::to_value(&sources[1]).expect("serialize");
    assert_eq!(json["label"], "Hacker News");
    assert_eq!(json["host"], "hn.algolia.com");
    assert!(json["description"].is_string());
}

#[tokio::test]
async fn invalid_json_arguments_are_a_readable_failure() {
    let result = execute("read_text_file", "{not json", vec![]).await;
    assert!(!result.ok);
    assert!(result
        .content
        .starts_with("The arguments are not valid JSON"));
}

#[tokio::test]
async fn non_string_path_is_a_readable_failure() {
    let tree = TempTree::new("exec-args");
    let allowed = vec![tree.path().to_string_lossy().into_owned()];

    let numeric = execute("list_directory", "{\"path\": 3}", allowed.clone()).await;
    assert!(!numeric.ok);
    assert!(numeric.content.contains("'path' is required"));

    let null = execute("read_image", "{\"path\": null}", allowed).await;
    assert!(!null.ok);
    assert!(null.content.contains("'path' is required"));
}

#[tokio::test]
async fn read_text_file_reads_from_the_start_argument() {
    let tree = TempTree::new("exec-start");
    let file = tree.file("digits.txt", b"0123456789");
    let allowed = vec![tree.path().to_string_lossy().into_owned()];
    let read_from =
        |start: serde_json::Value| serde_json::json!({ "path": file, "start": start }).to_string();

    let rest = execute("read_text_file", &read_from(4.into()), allowed.clone()).await;
    assert!(rest.ok);
    assert_eq!(rest.content, "456789");
    assert!(!rest.truncated);

    for bad in [serde_json::json!(-1), serde_json::json!(1.5), "3".into()] {
        let refused = execute("read_text_file", &read_from(bad.clone()), allowed.clone()).await;
        assert!(!refused.ok, "{bad}");
        assert_eq!(
            refused.content, "The argument 'start' must be a whole number, 0 or more.",
            "{bad}"
        );
    }

    let past = execute("read_text_file", &read_from(10.into()), allowed).await;
    assert!(!past.ok);
    assert_eq!(
        past.content,
        "start is past the end of the file, which has 10 characters."
    );
}

#[tokio::test]
async fn read_tools_without_a_path_say_it_is_required() {
    let tree = TempTree::new("exec-missing");
    let allowed = vec![tree.path().to_string_lossy().into_owned()];
    for name in ["read_text_file", "read_image"] {
        let result = execute(name, "{}", allowed.clone()).await;
        assert!(!result.ok, "{name}");
        assert!(result.content.contains("'path' is required"), "{name}");
    }
}

#[tokio::test]
async fn list_without_a_path_shows_the_allowed_folders() {
    let tree = TempTree::new("exec-list-allowed");
    let root = tree.folder("docs");
    let allowed = vec![root.to_string_lossy().into_owned()];
    let canonical = std::fs::canonicalize(&root).expect("canonical");
    let expected = format!("folder  {}", display_path(&canonical));

    for arguments in ["{}", "", "{\"path\": \"\"}"] {
        let result = execute("list_directory", arguments, allowed.clone()).await;
        assert!(result.ok, "{arguments}: {}", result.content);
        assert_eq!(
            result.content,
            format!("These are the folders you may read.\n{expected}")
        );
        assert!(!result.truncated);
    }
}

#[tokio::test]
async fn list_without_a_path_and_no_allowed_folder_is_a_readable_failure() {
    let result = execute("list_directory", "{}", vec![]).await;
    assert!(!result.ok);
    assert_eq!(result.content, "No folders are allowed for file tools");
}

#[tokio::test]
async fn empty_arguments_list_the_allowed_folders_when_none_is_missing() {
    let result = execute("list_directory", "   ", vec![]).await;
    assert!(!result.ok);
    assert_eq!(result.content, "No folders are allowed for file tools");
}

#[tokio::test]
async fn unknown_tool_is_a_readable_failure_that_names_the_tools() {
    let result = execute("delete_everything", "{}", vec![]).await;
    assert!(!result.ok);
    assert_eq!(
        result.content,
        "Unknown tool 'delete_everything'. The tools are list_directory, read_text_file, read_image, write_text_file, web_fetch, web_search and system_info."
    );
}

#[tokio::test]
async fn write_text_file_is_routed_to_the_writer_inside_the_allowed_folder() {
    let tree = TempTree::new("exec-write");
    let target = tree.path().join("made.md");
    let arguments = serde_json::json!({ "path": target, "content": "# Hi" }).to_string();
    let result = execute(
        "write_text_file",
        &arguments,
        vec![tree.path().to_string_lossy().into_owned()],
    )
    .await;
    assert!(result.ok, "{}", result.content);
    assert!(result.content.starts_with("Created "), "{}", result.content);
    assert!(result.attachment.is_none());
    assert_eq!(std::fs::read_to_string(&target).expect("read"), "# Hi");
}

#[tokio::test]
async fn read_image_returns_the_image_as_an_attachment() {
    let tree = TempTree::new("exec-image");
    let file = tree.file("photo.png", PNG_BYTES);
    let canonical = std::fs::canonicalize(&file).expect("canonical");
    let arguments = serde_json::json!({ "path": canonical }).to_string();
    let result = execute(
        "read_image",
        &arguments,
        vec![tree.path().to_string_lossy().into_owned()],
    )
    .await;
    assert!(result.ok, "{}", result.content);
    assert_eq!(
        result.content,
        "Image photo.png, image/png, 12 B. It is attached below."
    );
    assert_eq!(
        result.attachment,
        Some(ToolAttachment {
            path: display_path(&canonical),
            name: "photo.png".into(),
            mime: "image/png".into(),
        })
    );
}

#[tokio::test]
async fn read_image_outside_the_allowed_folders_names_them() {
    let tree = TempTree::new("exec-image-outside");
    let root = tree.folder("root");
    let file = tree.file("other/photo.png", PNG_BYTES);
    let allowed = root.to_string_lossy().into_owned();
    let arguments = serde_json::json!({ "path": file }).to_string();
    let result = execute("read_image", &arguments, vec![allowed.clone()]).await;
    assert!(!result.ok);
    assert_eq!(
        result.content,
        format!("The path is outside the folders the user allowed. Allowed folders: {allowed}")
    );
    assert!(result.attachment.is_none());
}

#[tokio::test]
async fn empty_allow_list_is_a_readable_failure() {
    let tree = TempTree::new("exec-empty");
    let file = tree.file("notes.txt", b"hi");
    let arguments = serde_json::json!({ "path": file }).to_string();
    let result = execute("read_text_file", &arguments, vec![]).await;
    assert!(!result.ok);
    assert_eq!(result.content, "No folders are allowed for file tools");
}

#[tokio::test]
async fn path_outside_the_allowed_folders_is_a_readable_failure() {
    let tree = TempTree::new("exec-outside");
    let root = tree.folder("root");
    let file = tree.file("other/secret.txt", b"nope");
    let arguments = serde_json::json!({ "path": file }).to_string();
    let result = execute(
        "read_text_file",
        &arguments,
        vec![root.to_string_lossy().into_owned()],
    )
    .await;
    assert!(!result.ok);
    assert!(result.content.contains("outside the folders"));
}

#[tokio::test]
async fn a_valid_call_returns_the_listing() {
    let tree = TempTree::new("exec-ok");
    tree.file("notes.txt", b"hi");
    let arguments = serde_json::json!({ "path": tree.path() }).to_string();
    let result = execute(
        "list_directory",
        &arguments,
        vec![tree.path().to_string_lossy().into_owned()],
    )
    .await;
    assert!(result.ok, "{}", result.content);
    assert_eq!(
        result.content,
        "Contains 0 folders and 1 file.\nfile  notes.txt  2 B"
    );
    assert!(!result.truncated);
}

#[tokio::test]
async fn web_fetch_refuses_a_private_address_without_a_request() {
    let result = execute("web_fetch", r#"{"url":"http://127.0.0.1:9/"}"#, vec![]).await;
    assert!(!result.ok);
    assert_eq!(result.content, "This address is not a public web address.");
}

#[tokio::test]
async fn web_fetch_without_a_url_is_a_readable_failure() {
    let result = execute("web_fetch", "{}", vec![]).await;
    assert!(!result.ok);
    assert!(result.content.contains("'url' is required"));
}

#[tokio::test]
async fn web_search_with_no_enabled_source_says_so() {
    let result = execute_with_sources(r#"{"query":"rust"}"#, &[]).await;
    assert!(!result.ok);
    assert_eq!(
        result.content,
        "No search source is turned on in Settings > Tools."
    );
}

#[tokio::test]
async fn web_search_names_the_enabled_sources_when_a_disabled_one_is_asked_for() {
    let result = execute_with_sources(
        r#"{"query":"rust","source":"npm"}"#,
        &["wikipedia", "hackernews"],
    )
    .await;
    assert!(!result.ok);
    assert_eq!(
        result.content,
        "The source 'npm' is not turned on. Turned on: wikipedia, hackernews."
    );
}

#[test]
fn web_tools_time_out_as_an_unreachable_site() {
    assert!(super::timed_out_message("web_fetch").starts_with("Could not reach the web:"));
    assert!(super::timed_out_message("web_search").starts_with("Could not reach the web:"));
    assert_eq!(super::timed_out_message("list_directory"), super::TIMED_OUT);
    assert_eq!(super::timeout_secs("web_search"), 60);
    // The read and the render both fit in the web_fetch limit, so a slow read cannot eat the render time.
    assert_eq!(super::timeout_secs("web_fetch"), 45 + RENDER_TIMEOUT_SECS);
    assert_eq!(super::timeout_secs("read_text_file"), 10);
    assert_eq!(super::timeout_secs("mcp__docs__search"), 60);
    assert_eq!(
        super::timed_out_message("mcp__docs__search"),
        super::TIMED_OUT
    );
}

#[test]
fn tool_result_serializes_with_camel_case_keys() {
    let result = tool_result(
        Ok(ToolOutput {
            content: "text".into(),
            truncated: true,
            attachment: None,
        }),
        Duration::from_millis(42),
    );
    let json = serde_json::to_value(&result).expect("serialize");
    assert_eq!(
        json,
        serde_json::json!({
            "ok": true,
            "content": "text",
            "truncated": true,
            "durationMs": 42
        })
    );
}

#[test]
fn tool_result_with_an_attachment_serializes_it_in_camel_case() {
    let attachment = ToolAttachment {
        path: "C:\\pics\\a.png".into(),
        name: "a.png".into(),
        mime: "image/png".into(),
    };
    let result = tool_result(
        Ok(ToolOutput {
            content: "Image a.png".into(),
            truncated: false,
            attachment: Some(attachment),
        }),
        Duration::from_millis(1),
    );
    let json = serde_json::to_value(&result).expect("serialize");
    assert_eq!(
        json["attachment"],
        serde_json::json!({ "path": "C:\\pics\\a.png", "name": "a.png", "mime": "image/png" })
    );
}

#[test]
fn failed_outcome_has_no_attachment() {
    let result = tool_result(Err("nope".into()), Duration::from_millis(1));
    let json = serde_json::to_value(&result).expect("serialize");
    assert!(json.get("attachment").is_none());
}

#[test]
fn failed_outcome_is_ok_false_with_the_message() {
    let result = tool_result(Err(super::TIMED_OUT.into()), Duration::from_millis(10_000));
    assert!(!result.ok);
    assert_eq!(result.content, "The tool timed out");
    assert!(!result.truncated);
    assert_eq!(result.duration_ms, 10_000);
}
