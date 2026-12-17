//! Removing the GenieX CLI with its Inno Setup uninstaller, run silently, and waiting until the CLI is gone.

use super::ensure_platform_supported;
use super::install::{silent_command, SILENT_SETUP_ARGS};
use super::installed_version;
use crate::commands::cli::resolve_geniex_executable;
use crate::commands::server::kill_process;
use crate::commands::AppState;
use std::path::{Path, PathBuf};
use std::time::Duration;
use tokio::time::{timeout, Instant};

/// Uninstaller that the GenieX Inno Setup installer places beside the CLI.
pub(super) const UNINSTALLER_FILE_NAME: &str = "unins000.exe";

/// Upper bound for the uninstaller process itself, in seconds.
const UNINSTALL_RUN_TIMEOUT_SECS: u64 = 120;

/// How long to wait for the CLI to disappear after the uninstaller exits, in seconds.
/// Inno Setup may re-launch itself from a temp copy and return before the removal is done.
const UNINSTALL_WAIT_SECS: u64 = 60;

/// Seconds between checks while waiting for the CLI to disappear.
const UNINSTALL_CHECK_INTERVAL_SECS: u64 = 2;

/// Remove the GenieX CLI with its Inno Setup uninstaller, run silently. The server this app started
/// is stopped first, so its files are not locked. Emits no progress.
pub(in crate::commands::runtimes) async fn uninstall(state: &AppState) -> Result<(), String> {
    ensure_platform_supported()?;
    stop_tracked_server(state).await?;
    uninstall_cli().await
}

/// Remove the GenieX CLI silently with its uninstaller, without app state. The headless cleanup
/// calls it directly. Fails when the uninstaller is missing, or when the CLI is still installed
/// after it ran.
pub(crate) async fn uninstall_cli() -> Result<(), String> {
    ensure_platform_supported()?;
    let uninstaller = find_uninstaller(&resolve_geniex_executable()).ok_or_else(|| {
        "Could not find the GenieX uninstaller. Remove it from Windows Settings > Apps.".to_string()
    })?;
    run_uninstaller(&uninstaller).await?;
    wait_for_cli_removal().await
}

/// Kill the servers this app started (the main one and the tool server). The PIDs are taken out of the state first,
/// as `stop_server` does, so the exit watchers do not report the stop as an unexpected exit.
async fn stop_tracked_server(state: &AppState) -> Result<(), String> {
    let tracked = state
        .server_process
        .lock()
        .map_err(|_| "server state is unavailable".to_string())?
        .take();
    if let Some(pid) = tracked {
        kill_process(pid).await;
    }
    crate::commands::tool_server::stop_tracked(state).await
}

/// The parent folder of `path`, unless it is empty (a bare file name has an empty parent,
/// which must not resolve against the working directory).
fn non_empty_parent(path: &Path) -> Option<&Path> {
    path.parent().filter(|p| !p.as_os_str().is_empty())
}

/// Find `unins000.exe` in the folder of the CLI binary, or in that folder's parent (the binary
/// may sit in a `bin` subfolder). The binary's own folder wins when both have one.
pub(super) fn find_uninstaller(binary: &Path) -> Option<PathBuf> {
    let dir = non_empty_parent(binary)?;
    [Some(dir), non_empty_parent(dir)]
        .into_iter()
        .flatten()
        .map(|folder| folder.join(UNINSTALLER_FILE_NAME))
        .find(|candidate| candidate.is_file())
}

/// Run the uninstaller silently. An exit with an error only counts as a failure when the CLI is
/// still installed afterwards.
async fn run_uninstaller(uninstaller: &Path) -> Result<(), String> {
    let mut command = silent_command(uninstaller, SILENT_SETUP_ARGS);
    command.kill_on_drop(true);
    let status = timeout(
        Duration::from_secs(UNINSTALL_RUN_TIMEOUT_SECS),
        command.status(),
    )
    .await
    .map_err(|_| "The uninstaller did not finish.".to_string())?
    .map_err(|e| format!("Failed to run the uninstaller: {e}"))?;

    if status.success() || installed_version().await.is_none() {
        return Ok(());
    }
    let code = status
        .code()
        .map_or_else(|| "unknown".to_string(), |c| c.to_string());
    Err(format!(
        "The uninstaller exited with code {code} and the GenieX CLI is still installed."
    ))
}

/// Poll `geniex version` until the CLI no longer answers, or the wait limit passes.
async fn wait_for_cli_removal() -> Result<(), String> {
    let deadline = Instant::now() + Duration::from_secs(UNINSTALL_WAIT_SECS);
    loop {
        if installed_version().await.is_none() {
            return Ok(());
        }
        if Instant::now() >= deadline {
            return Err("The uninstaller did not finish.".to_string());
        }
        tokio::time::sleep(Duration::from_secs(UNINSTALL_CHECK_INTERVAL_SECS)).await;
    }
}
