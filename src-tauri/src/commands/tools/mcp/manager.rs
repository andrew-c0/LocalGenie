//! The MCP servers that are running. Each server the app starts or tries to start has one entry:
//! its settings, its status and, while it runs, its session. Every status change is emitted as
//! `mcp-server-status`. The state lock is a std mutex that is never held across an await: a
//! connection is made outside it and its result is written back under it.

mod registry;

use std::sync::{Mutex, MutexGuard};
use std::time::Duration;

use rmcp::model::{CallToolRequestParams, CallToolResult, JsonObject};
use rmcp::service::Peer;
use rmcp::RoleClient;
use tauri::{AppHandle, Emitter};
use tokio::time::timeout;

use super::config::{McpServerConfig, McpServerInfo, McpServerStatus};
use super::connect::{connect_session, list_tools, McpTool, Session};
use super::stderr::StderrTail;
use crate::commands::tools::limits::MCP_CALL_TIMEOUT_SECS;
use crate::commands::tools::TIMED_OUT;
use registry::{collect_running_tools, info_now, is_lost_connection, mark_lost_connections, ManagerState, RunningSession, ServerEntry, StartStep, lost_text, running_session_of, info_of};

/// The event that carries an `McpServerInfo` on every status change.
pub const STATUS_EVENT: &str = "mcp-server-status";

/// One tool of a running server, with the name the model sees.
#[derive(Clone)]
pub struct RunningTool {
    pub exposed_name: String,
    pub server_id: String,
    pub server_name: String,
    /// The name the server knows the tool by.
    pub tool_name: String,
    pub description: Option<String>,
    pub input_schema: JsonObject,
    pub peer: Peer<RoleClient>,
    pub stderr: StderrTail,
}

/// Receives every status change. The app sends it to the window; tests record it. Keeping the Tauri
/// handle out of the struct keeps the runtime out of the test binary.
type StatusNotifier = Box<dyn Fn(&McpServerInfo) + Send + Sync>;

/// Managed Tauri state: the running MCP servers.
#[derive(Default)]
pub struct McpManager {
    notify: Option<StatusNotifier>,
    state: Mutex<ManagerState>,
}

impl McpManager {
    /// A manager that emits each status change to the window as `mcp-server-status`.
    pub fn new(app: AppHandle) -> Self {
        Self::with_notifier(move |info| {
            let _ = app.emit(STATUS_EVENT, info);
        })
    }

    /// A manager that passes each status change to `notify`.
    pub fn with_notifier(notify: impl Fn(&McpServerInfo) + Send + Sync + 'static) -> Self {
        Self {
            notify: Some(Box::new(notify)),
            state: Mutex::default(),
        }
    }

    /// The status of a saved server, with the settings given. A server the manager has never run is
    /// stopped.
    pub fn info(&self, config: &McpServerConfig) -> Result<McpServerInfo, String> {
        let state = self.lock()?;
        Ok(info_now(&state, config))
    }

    /// Give a saved server its new settings without changing how it runs. A running server shows
    /// the new name at once.
    pub fn update_settings(&self, config: &McpServerConfig) -> Result<McpServerInfo, String> {
        let mut state = self.lock()?;
        if let Some(entry) = state.entries.get_mut(&config.id) {
            entry.config = config.clone();
        }
        Ok(info_now(&state, config))
    }

    /// Whether a server is starting or running.
    pub fn is_active(&self, id: &str) -> Result<bool, String> {
        let state = self.lock()?;
        Ok(state.entries.get(id).is_some_and(|entry| {
            matches!(
                entry.status,
                McpServerStatus::Starting | McpServerStatus::Running
            )
        }))
    }

    /// Start a server. A server that is already running lists its tools again.
    pub async fn start(&self, config: McpServerConfig) -> Result<McpServerInfo, String> {
        match self.claim_start(&config)? {
            StartStep::Connect(generation) => self.connect(&config, generation).await,
            StartStep::Busy(info) => Ok(info),
            StartStep::Refresh(session) => self.relist(&config, session).await,
        }
    }

    /// List the tools of a running server again and emit its status. A server that is not running
    /// is an error. A listing that fails marks the server failed, as a start does.
    pub async fn refresh(&self, id: &str) -> Result<McpServerInfo, String> {
        let (config, session) = self.running_session(id)?;
        self.relist(&config, session).await
    }

    /// Stop a server and close its process. A connection still being made is discarded.
    pub async fn stop(&self, config: &McpServerConfig) -> Result<McpServerInfo, String> {
        let (info, session) = self.settle_stop(config)?;
        if let Some(session) = session {
            session.shutdown().await;
        }
        Ok(info)
    }

    /// Forget a server that was removed. Stop it first.
    pub fn forget(&self, id: &str) -> Result<(), String> {
        self.lock()?.entries.remove(id);
        Ok(())
    }

    /// The tools of the running servers, with the names the model sees. A server whose connection
    /// has closed is marked failed on the way.
    pub fn running_tools(&self) -> Result<Vec<RunningTool>, String> {
        let state = self.lock_marking_lost()?;
        Ok(collect_running_tools(&state.entries, None))
    }

    /// The running tool with this exposed name, or `None` when no running server has it. Clones
    /// only that tool, not every tool of every server.
    pub fn find_running_tool(&self, exposed_name: &str) -> Result<Option<RunningTool>, String> {
        let state = self.lock_marking_lost()?;
        Ok(collect_running_tools(&state.entries, Some(exposed_name)).pop())
    }

    /// Call one running tool. A call that outlives its limit, or a connection that has closed, is
    /// an error with a readable text.
    pub async fn call_tool(
        &self,
        exposed_name: &str,
        arguments: Option<JsonObject>,
    ) -> Result<CallToolResult, String> {
        let tool = self.find_running_tool(exposed_name)?.ok_or_else(|| {
            format!(
                "The tool '{exposed_name}' is not running: its MCP server is stopped or failed."
            )
        })?;
        let mut params = CallToolRequestParams::new(tool.tool_name.clone());
        params.arguments = arguments;
        let call = tool.peer.call_tool(params);
        match timeout(Duration::from_secs(MCP_CALL_TIMEOUT_SECS), call).await {
            Err(_elapsed) => Err(TIMED_OUT.to_string()),
            Ok(Ok(result)) => Ok(result),
            Ok(Err(error)) if is_lost_connection(&error) => {
                let message = tool.stderr.with_output(&lost_text(&tool.server_name));
                self.mark_failed(&tool.server_id, message.clone());
                Err(message)
            }
            Ok(Err(error)) => Err(tool
                .stderr
                .with_output(&format!("The tool failed: {error}"))),
        }
    }

    /// Kill the process of every running server. Window-destroy handlers call this: it runs off
    /// the async runtime, so the sessions are left for the process to end.
    pub fn kill_all_sync(&self) {
        let Ok(state) = self.state.lock() else {
            return;
        };
        for entry in state.entries.values() {
            if let Some(session) = &entry.session {
                session.kill_sync();
            }
        }
    }

    async fn connect(
        &self,
        config: &McpServerConfig,
        generation: u64,
    ) -> Result<McpServerInfo, String> {
        let outcome = connect_session(config).await;
        let (info, stale) = self.settle_connect(config, generation, outcome)?;
        if let Some(session) = stale {
            session.shutdown().await;
        }
        Ok(info)
    }

    /// List the tools on an open session, then store them or fail the server.
    async fn relist(
        &self,
        config: &McpServerConfig,
        session: RunningSession,
    ) -> Result<McpServerInfo, String> {
        let listed = list_tools(&session.peer)
            .await
            .map_err(|error| session.stderr.with_output(&error));
        let (info, dead) = self.settle_refresh(config, session.generation, listed)?;
        if let Some(dead) = dead {
            dead.shutdown().await;
        }
        Ok(info)
    }

    /// Decide what a start does, and mark the server as starting when it connects.
    fn claim_start(&self, config: &McpServerConfig) -> Result<StartStep, String> {
        let mut guard = self.lock()?;
        let state = &mut *guard;
        let entry = state
            .entries
            .entry(config.id.clone())
            .or_insert_with(|| ServerEntry::new(config.clone()));
        entry.config = config.clone();
        if entry.status == McpServerStatus::Starting {
            return Ok(StartStep::Busy(info_of(entry)));
        }
        if let Some(running) = running_session_of(entry) {
            return Ok(StartStep::Refresh(running));
        }
        state.next_generation += 1;
        entry.generation = state.next_generation;
        entry.status = McpServerStatus::Starting;
        entry.error = None;
        let info = info_of(entry);
        self.publish(&info);
        Ok(StartStep::Connect(entry.generation))
    }

    /// The config and open session of a running server, or the reason it cannot be listed.
    fn running_session(&self, id: &str) -> Result<(McpServerConfig, RunningSession), String> {
        let state = self.lock()?;
        state
            .entries
            .get(id)
            .and_then(|entry| {
                running_session_of(entry).map(|session| (entry.config.clone(), session))
            })
            .ok_or_else(|| {
                "This MCP server is not running. Start it before you refresh its tools.".to_string()
            })
    }

    /// Record the outcome of a connection. Returns the info and, when the attempt was stale, the
    /// new session that must be shut down.
    fn settle_connect(
        &self,
        config: &McpServerConfig,
        generation: u64,
        outcome: Result<Session, String>,
    ) -> Result<(McpServerInfo, Option<Session>), String> {
        let mut guard = self.lock()?;
        let state = &mut *guard;
        let is_current = state
            .entries
            .get(&config.id)
            .is_some_and(|entry| entry.generation == generation);
        if !is_current {
            let info = info_now(state, config);
            return Ok((info, outcome.ok()));
        }
        let Some(entry) = state.entries.get_mut(&config.id) else {
            return Ok((McpServerInfo::stopped(config.clone()), outcome.ok()));
        };
        match outcome {
            Ok(session) => {
                entry.status = McpServerStatus::Running;
                entry.error = None;
                entry.session = Some(session);
            }
            Err(error) => {
                entry.status = McpServerStatus::Failed;
                entry.error = Some(error);
                entry.session = None;
            }
        }
        let info = info_of(entry);
        self.publish(&info);
        Ok((info, None))
    }

    /// Store a new tool list, or fail the server when the listing did not work.
    fn settle_refresh(
        &self,
        config: &McpServerConfig,
        generation: u64,
        listed: Result<Vec<McpTool>, String>,
    ) -> Result<(McpServerInfo, Option<Session>), String> {
        let mut guard = self.lock()?;
        let state = &mut *guard;
        let is_current = state.entries.get(&config.id).is_some_and(|entry| {
            entry.generation == generation && entry.status == McpServerStatus::Running
        });
        if !is_current {
            let info = info_now(state, config);
            return Ok((info, None));
        }
        let Some(entry) = state.entries.get_mut(&config.id) else {
            return Ok((McpServerInfo::stopped(config.clone()), None));
        };
        let dead = match listed {
            Ok(tools) => {
                if let Some(session) = entry.session.as_mut() {
                    session.set_tools(tools);
                }
                None
            }
            Err(error) => {
                entry.status = McpServerStatus::Failed;
                entry.error = Some(error);
                entry.session.take()
            }
        };
        let info = info_of(entry);
        self.publish(&info);
        Ok((info, dead))
    }

    /// Mark a stopped server and take its session, which the caller shuts down.
    fn settle_stop(
        &self,
        config: &McpServerConfig,
    ) -> Result<(McpServerInfo, Option<Session>), String> {
        let mut guard = self.lock()?;
        let state = &mut *guard;
        state.next_generation += 1;
        let generation = state.next_generation;
        let entry = state
            .entries
            .entry(config.id.clone())
            .or_insert_with(|| ServerEntry::new(config.clone()));
        entry.config = config.clone();
        entry.generation = generation;
        entry.status = McpServerStatus::Stopped;
        entry.error = None;
        let session = entry.session.take();
        let info = info_of(entry);
        self.publish(&info);
        Ok((info, session))
    }

    /// Mark a server failed after a call found its connection closed. The session is shut down in
    /// the background.
    fn mark_failed(&self, id: &str, message: String) {
        let Ok(mut guard) = self.state.lock() else {
            return;
        };
        let Some(entry) = guard.entries.get_mut(id) else {
            return;
        };
        entry.status = McpServerStatus::Failed;
        entry.error = Some(message);
        let session = entry.session.take();
        let info = info_of(entry);
        self.publish(&info);
        drop(guard);
        if let Some(session) = session {
            tauri::async_runtime::spawn(session.shutdown());
        }
    }

    fn publish(&self, info: &McpServerInfo) {
        if let Some(notify) = &self.notify {
            notify(info);
        }
    }

    fn lock(&self) -> Result<MutexGuard<'_, ManagerState>, String> {
        self.state
            .lock()
            .map_err(|_| "The MCP server list is unavailable. Restart the app.".to_string())
    }

    /// Lock the state after marking the servers whose connection has closed as failed, and emit
    /// those changes.
    fn lock_marking_lost(&self) -> Result<MutexGuard<'_, ManagerState>, String> {
        let mut state = self.lock()?;
        let lost = mark_lost_connections(&mut state.entries);
        for info in &lost {
            self.publish(info);
        }
        Ok(state)
    }
}

#[cfg(test)]
mod tests;
