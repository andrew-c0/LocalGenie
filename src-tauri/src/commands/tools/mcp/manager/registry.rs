//! The entries of the running servers: each server's settings, status, error and session, and the helpers
//! that read them (the info a status event carries, the tools of the running servers, the lost connections).

use super::RunningTool;
use crate::commands::tools::mcp::config::{McpServerConfig, McpServerInfo, McpServerStatus};
use crate::commands::tools::mcp::connect::Session;
use crate::commands::tools::mcp::naming::NameAllocator;
use crate::commands::tools::mcp::stderr::StderrTail;
use rmcp::service::{Peer, ServiceError};
use rmcp::RoleClient;
use std::collections::HashMap;

#[derive(Default)]
pub(super) struct ManagerState {
    pub(super) entries: HashMap<String, ServerEntry>,
    /// Counts up on every start and stop. A connection that ends with an older number is stale.
    pub(super) next_generation: u64,
}

pub(super) struct ServerEntry {
    pub(super) config: McpServerConfig,
    pub(super) generation: u64,
    pub(super) status: McpServerStatus,
    pub(super) error: Option<String>,
    pub(super) session: Option<Session>,
}

impl ServerEntry {
    pub(super) fn new(config: McpServerConfig) -> Self {
        Self {
            config,
            generation: 0,
            status: McpServerStatus::Stopped,
            error: None,
            session: None,
        }
    }
}

/// The open session of a running server, for listing its tools again.
pub(super) struct RunningSession {
    pub(super) generation: u64,
    pub(super) peer: Peer<RoleClient>,
    pub(super) stderr: StderrTail,
}

/// What a start has to do, decided under the lock.
pub(super) enum StartStep {
    /// Nothing runs: connect, as the attempt with this generation.
    Connect(u64),
    /// A connection is already being made: report it.
    Busy(McpServerInfo),
    /// Running: list the tools again on this session.
    Refresh(RunningSession),
}

/// The open session of an entry that is running, for a listing.
pub(super) fn running_session_of(entry: &ServerEntry) -> Option<RunningSession> {
    if entry.status != McpServerStatus::Running {
        return None;
    }
    entry.session.as_ref().map(|session| RunningSession {
        generation: entry.generation,
        peer: session.peer(),
        stderr: session.stderr().clone(),
    })
}

pub(super) fn info_of(entry: &ServerEntry) -> McpServerInfo {
    status_info(entry.config.clone(), entry)
}

/// The info of a server with the settings given and the status of `entry`.
fn status_info(config: McpServerConfig, entry: &ServerEntry) -> McpServerInfo {
    McpServerInfo {
        config,
        status: entry.status,
        error: entry.error.clone(),
        tool_count: entry
            .session
            .as_ref()
            .map_or(0, |session| session.tools().len()),
    }
}

pub(super) fn info_now(state: &ManagerState, config: &McpServerConfig) -> McpServerInfo {
    match state.entries.get(&config.id) {
        Some(entry) => status_info(config.clone(), entry),
        None => McpServerInfo::stopped(config.clone()),
    }
}

/// Fail every running server whose connection has closed, and drop its session.
pub(super) fn mark_lost_connections(
    entries: &mut HashMap<String, ServerEntry>,
) -> Vec<McpServerInfo> {
    let mut infos = Vec::new();
    for entry in entries.values_mut() {
        let lost = entry.status == McpServerStatus::Running
            && entry.session.as_ref().is_some_and(Session::is_closed);
        if !lost {
            continue;
        }
        let Some(session) = entry.session.take() else {
            continue;
        };
        session.kill_sync();
        entry.status = McpServerStatus::Failed;
        entry.error = Some(session.stderr().with_output(&lost_text(&entry.config.name)));
        infos.push(info_of(entry));
    }
    infos
}

/// The tools of the running servers, with their exposed names. Servers are taken in slug order. A
/// slug is fixed when the server is saved, so the names of the tools do not move while the servers
/// keep running. `only_named` keeps the tool with that exposed name; the other tools are never
/// cloned.
pub(super) fn collect_running_tools(
    entries: &HashMap<String, ServerEntry>,
    only_named: Option<&str>,
) -> Vec<RunningTool> {
    let mut running: Vec<(&ServerEntry, &Session)> = entries
        .values()
        .filter(|entry| entry.status == McpServerStatus::Running)
        .filter_map(|entry| entry.session.as_ref().map(|session| (entry, session)))
        .collect();
    running.sort_by(|(left, _), (right, _)| {
        left.config
            .slug
            .cmp(&right.config.slug)
            .then_with(|| left.config.id.cmp(&right.config.id))
    });

    let mut names = NameAllocator::default();
    let mut tools = Vec::new();
    for (entry, session) in running {
        for tool in session.tools() {
            // The name allocator is stateful, so every tool is named even when it is filtered out.
            let exposed_name = names.tool_name(&entry.config.slug, &tool.name);
            if only_named.is_some_and(|wanted| wanted != exposed_name) {
                continue;
            }
            tools.push(RunningTool {
                exposed_name,
                server_id: entry.config.id.clone(),
                server_name: entry.config.name.clone(),
                tool_name: tool.name.clone(),
                description: tool.description.clone(),
                input_schema: tool.input_schema.clone(),
                peer: session.peer(),
                stderr: session.stderr().clone(),
            });
        }
    }
    tools
}

pub(super) fn is_lost_connection(error: &ServiceError) -> bool {
    matches!(
        error,
        ServiceError::TransportClosed | ServiceError::TransportSend(_)
    )
}

pub(super) fn lost_text(server_name: &str) -> String {
    format!("The MCP server '{server_name}' stopped answering. Start it again in Settings > Tools.")
}
