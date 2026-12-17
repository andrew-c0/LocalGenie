use super::super::config::{McpServerConfig, McpTransport};
use super::*;
use rmcp::service::ServiceError;
use std::collections::BTreeMap;
use std::sync::Arc;

fn config(id: &str) -> McpServerConfig {
    McpServerConfig {
        id: id.into(),
        name: "Docs".into(),
        transport: McpTransport::Stdio,
        command: Some("npx".into()),
        args: Vec::new(),
        env: BTreeMap::new(),
        cwd: None,
        url: None,
        headers: BTreeMap::new(),
        enabled: false,
        slug: "docs".into(),
    }
}

#[test]
fn a_server_the_manager_never_ran_is_stopped() {
    let manager = McpManager::default();
    let info = manager.info(&config("a")).expect("info");
    assert_eq!(info.status, McpServerStatus::Stopped);
    assert_eq!(info.tool_count, 0);
    assert!(info.error.is_none());
    assert!(!manager.is_active("a").expect("active"));
}

#[test]
fn nothing_is_running_in_a_new_manager() {
    let manager = McpManager::default();
    assert!(manager.running_tools().expect("tools").is_empty());
}

#[test]
fn finding_a_tool_when_nothing_runs_is_none() {
    let manager = McpManager::default();
    let found = manager
        .find_running_tool("mcp__docs__search")
        .expect("lookup");
    assert!(found.is_none());
}

#[tokio::test]
async fn stopping_a_server_that_never_ran_reports_it_stopped() {
    let manager = McpManager::default();
    let info = manager.stop(&config("a")).await.expect("stop");
    assert_eq!(info.status, McpServerStatus::Stopped);
}

#[tokio::test]
async fn a_call_to_a_tool_that_is_not_running_says_so() {
    let manager = McpManager::default();
    let error = manager
        .call_tool("mcp__docs__search", None)
        .await
        .expect_err("not running");
    assert_eq!(
        error,
        "The tool 'mcp__docs__search' is not running: its MCP server is stopped or failed."
    );
}

#[tokio::test]
async fn refreshing_a_server_that_is_not_running_is_an_error() {
    let manager = McpManager::default();
    let error = manager.refresh("a").await.expect_err("not running");
    assert_eq!(
        error,
        "This MCP server is not running. Start it before you refresh its tools."
    );
}

#[test]
fn a_failed_start_keeps_the_error_and_no_tools() {
    let manager = McpManager::default();
    let cfg = config("a");
    let StartStep::Connect(generation) = manager.claim_start(&cfg).expect("claim") else {
        panic!("expected a connect step");
    };
    let (info, stale) = manager
        .settle_connect(&cfg, generation, Err("The server did not start.".into()))
        .expect("settle");
    assert!(stale.is_none());
    assert_eq!(info.status, McpServerStatus::Failed);
    assert_eq!(info.error.as_deref(), Some("The server did not start."));
    assert_eq!(info.tool_count, 0);
}

#[test]
fn a_second_start_while_connecting_reports_busy() {
    let manager = McpManager::default();
    let cfg = config("a");
    assert!(matches!(
        manager.claim_start(&cfg).expect("first"),
        StartStep::Connect(_)
    ));
    let second = manager.claim_start(&cfg).expect("second");
    let StartStep::Busy(info) = second else {
        panic!("expected busy");
    };
    assert_eq!(info.status, McpServerStatus::Starting);
}

#[test]
fn a_stop_during_a_connect_makes_that_connect_stale() {
    let manager = McpManager::default();
    let cfg = config("a");
    let StartStep::Connect(generation) = manager.claim_start(&cfg).expect("claim") else {
        panic!("expected a connect step");
    };
    manager.settle_stop(&cfg).expect("stop");
    let (info, _) = manager
        .settle_connect(&cfg, generation, Err("late".into()))
        .expect("settle");
    assert_eq!(info.status, McpServerStatus::Stopped);
    assert!(info.error.is_none());
}

#[test]
fn the_info_carries_the_settings_it_is_given() {
    let manager = McpManager::default();
    let cfg = config("a");
    manager.settle_stop(&cfg).expect("stop");
    let renamed = McpServerConfig {
        name: "Renamed".into(),
        ..cfg
    };
    let info = manager.info(&renamed).expect("info");
    assert_eq!(info.config.name, "Renamed");
    assert_eq!(info.status, McpServerStatus::Stopped);
}

#[test]
fn updating_settings_keeps_the_status_and_shows_the_new_name() {
    let manager = McpManager::default();
    let cfg = config("a");
    let StartStep::Connect(_) = manager.claim_start(&cfg).expect("claim") else {
        panic!("expected a connect step");
    };
    let renamed = McpServerConfig {
        name: "Renamed".into(),
        ..cfg
    };
    let info = manager.update_settings(&renamed).expect("update");
    assert_eq!(info.status, McpServerStatus::Starting);
    assert_eq!(info.config.name, "Renamed");
}

#[test]
fn every_status_change_is_passed_to_the_notifier() {
    let seen = Arc::new(Mutex::new(Vec::new()));
    let sink = Arc::clone(&seen);
    let manager = McpManager::with_notifier(move |info| {
        if let Ok(mut statuses) = sink.lock() {
            statuses.push(info.status);
        }
    });
    let cfg = config("a");
    let StartStep::Connect(generation) = manager.claim_start(&cfg).expect("claim") else {
        panic!("expected a connect step");
    };
    manager
        .settle_connect(&cfg, generation, Err("nope".into()))
        .expect("settle");
    manager.settle_stop(&cfg).expect("stop");
    let statuses = seen.lock().expect("lock").clone();
    assert_eq!(
        statuses,
        [
            McpServerStatus::Starting,
            McpServerStatus::Failed,
            McpServerStatus::Stopped
        ]
    );
}

#[test]
fn the_lost_connection_text_names_the_server_and_the_fix() {
    assert_eq!(
        lost_text("Docs"),
        "The MCP server 'Docs' stopped answering. Start it again in Settings > Tools."
    );
}

#[test]
fn only_closed_transports_count_as_a_lost_connection() {
    assert!(is_lost_connection(&ServiceError::TransportClosed));
    assert!(!is_lost_connection(&ServiceError::UnexpectedResponse));
}
