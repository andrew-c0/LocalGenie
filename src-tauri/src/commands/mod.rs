pub mod aihub;
pub mod attachments;
pub mod background;
pub mod benchmark_files;
pub mod benchmark_prompts;
pub mod benchmark_runner;
pub mod benchmark_runs;
pub mod benchmark_suites;
pub mod capabilities;
pub mod capability_scan;
pub mod chat;
pub mod chat_helpers;
pub mod cli;
pub mod compaction;
pub mod constants;
pub mod data_root;
pub mod database;
pub mod dispatch;
pub mod dispatch_history;
pub mod dispatch_memories;
pub mod dispatch_schedules;
pub mod dispatch_skills;
pub mod distribution;
pub mod download;
pub mod download_leftovers;
pub mod files;
pub mod http_client;
pub mod import;
pub mod logs;
pub mod model_ram;
pub mod models;
pub mod playground;
pub mod port_owners;
pub mod power;
pub mod process;
pub mod ram_store;
pub mod runtimes;
pub mod server;
pub mod sse;
pub mod startup_task;
pub mod storage;
pub mod store_data;
pub mod system;
pub mod system_usage;
pub mod tool_grants;
pub mod tool_server;
pub mod tools;
pub mod uninstall_cleanup;

use std::sync::atomic::AtomicBool;
use std::sync::Mutex;

/// Shared application state managed by Tauri.
pub struct AppState {
    /// Handle to the running `geniex serve` child process.
    pub server_process: Mutex<Option<u32>>,
    /// Handle to the tool server (a second `geniex serve` for tool jobs, on its own port), when this app started one.
    pub tool_server_process: Mutex<Option<u32>>,
    /// Port the tracked tool server listens on. Set together with `tool_server_process`.
    pub tool_server_port: Mutex<Option<u16>>,
    /// Shared HTTP client for talking to the GenieX server.
    /// `reqwest::Client` manages a connection pool internally — reusing it
    /// avoids allocating a new pool and TCP connections per request.
    pub http_client: reqwest::Client,
    /// Recent `geniex serve` output for the Logs page.
    pub server_logs: Mutex<logs::LogBuffer>,
    /// Close hides the window to the tray instead of quitting. Loaded from the preference at setup.
    pub keep_running_in_tray: AtomicBool,
}

impl Default for AppState {
    fn default() -> Self {
        Self {
            server_process: Mutex::new(None),
            tool_server_process: Mutex::new(None),
            tool_server_port: Mutex::new(None),
            server_logs: Mutex::new(logs::LogBuffer::default()),
            keep_running_in_tray: AtomicBool::new(false),
            // No total timeout here: chat streams run until the model finishes.
            // Non-streaming calls set `HTTP_TIMEOUT_SECS` per request.
            http_client: reqwest::Client::builder()
                .connect_timeout(std::time::Duration::from_secs(
                    constants::HTTP_CONNECT_TIMEOUT_SECS,
                ))
                .build()
                .unwrap_or_else(|_| reqwest::Client::new()),
        }
    }
}
