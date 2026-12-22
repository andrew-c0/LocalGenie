//! Microsoft Store build only: "delete app data". It stops the app's running work, closes the
//! database, removes the app's own data (the same folders the direct uninstaller removes with
//! `--delete-data`, plus the GenieX setup leftovers in the data folder) and exits. The GenieX CLI,
//! the GenieX model cache and the user's folders (Downloads, Pictures, Music) are never touched. A
//! refused step leaves the data where it is.

use std::time::{Duration, Instant};

use sea_orm::DatabaseConnection;
use tauri::{AppHandle, State};

use super::background::cleanup_children;
use super::benchmark_runner::BenchmarkRunState;
use super::data_root;
use super::distribution;
use super::download::DownloadRegistry;
use super::storage::{locations, Locations};
use super::uninstall_cleanup::{plan_store_data, remove_targets};

/// How long a stopped download or benchmark run may take to end before the delete is refused.
const STOP_TIMEOUT: Duration = Duration::from_secs(10);
/// How often the stop is checked while waiting.
const POLL_INTERVAL: Duration = Duration::from_millis(100);
/// Refusal for the direct build, which deletes its data through the uninstaller.
const STORE_ONLY_MESSAGE: &str =
    "Delete app data is only available in the Microsoft Store version.";

/// Delete the app's own data, then exit. Returns `Ok(())` just before the app exits, so the frontend
/// shows nothing after a successful call. A failure before the database closes leaves the app
/// running and its data untouched. A failure while removing the files leaves the app running with a
/// closed database: the message asks for a restart.
#[tauri::command]
pub async fn store_data_delete(
    app: AppHandle,
    db: State<'_, DatabaseConnection>,
    downloads: State<'_, DownloadRegistry>,
    benchmarks: State<'_, BenchmarkRunState>,
) -> Result<(), String> {
    if !distribution::is_store() {
        return Err(STORE_ONLY_MESSAGE.to_string());
    }
    let data_dir = data_root::app_data_root(&app)
        .map_err(|e| format!("Could not find the app data folder: {e}"))?;
    let loc = locations(data_dir);

    stop_running_work(&app, &downloads, &benchmarks).await?;
    db.inner()
        .clone()
        .close()
        .await
        .map_err(|e| format!("Could not close the database, so nothing was deleted: {e}"))?;

    let failures = remove_store_data(&loc);
    if !failures.is_empty() {
        return Err(format!(
            "Some app data could not be removed. Restart LocalGenie to finish. {}",
            failures.join("; ")
        ));
    }
    app.exit(0);
    Ok(())
}

/// Stop the GenieX server, the tool server, the playground jobs and the MCP servers (the exit
/// path's kills), cancel the downloads and the benchmark run, and wait until they have ended.
async fn stop_running_work(
    app: &AppHandle,
    downloads: &DownloadRegistry,
    benchmarks: &BenchmarkRunState,
) -> Result<(), String> {
    let kill_app = app.clone();
    tauri::async_runtime::spawn_blocking(move || cleanup_children(&kill_app))
        .await
        .map_err(|e| format!("Could not stop the running processes: {e}"))?;

    downloads.cancel_all()?;
    benchmarks.cancel_active()?;
    wait_until_idle("download", || {
        !downloads.running_count().is_ok_and(|count| count == 0)
    })
    .await?;
    wait_until_idle("benchmark run", || benchmarks.is_running()).await
}

/// Poll `busy` until it is false. Fails with the name of the work after `STOP_TIMEOUT`.
async fn wait_until_idle(what: &str, mut busy: impl FnMut() -> bool) -> Result<(), String> {
    let deadline = Instant::now() + STOP_TIMEOUT;
    while busy() {
        if Instant::now() >= deadline {
            return Err(format!("A {what} is still running. Stop it and try again."));
        }
        tokio::time::sleep(POLL_INTERVAL).await;
    }
    Ok(())
}

/// Remove the Store data targets under `loc`, the GenieX setup leftovers included. Returns the failure
/// messages; empty when every target was removed or was not there. The GenieX CLI and the model cache
/// are not targets.
fn remove_store_data(loc: &Locations) -> Vec<String> {
    remove_targets(&plan_store_data(loc), loc.home.as_deref())
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::commands::runtimes::test_support::Scratch;

    /// A layout with the app data folder, the GenieX model cache and CLI folder, and a Downloads
    /// folder under the home folder.
    fn layout(root: &std::path::Path) -> Locations {
        Locations {
            data_dir: root.join("data"),
            home: Some(root.join("home")),
            geniex_models: Some(root.join("cache").join("models")),
            geniex_cli_dir: Some(root.join("cli")),
        }
    }

    #[test]
    fn store_delete_removes_the_app_data_and_keeps_the_cli_models_and_user_folders() {
        let scratch = Scratch::new("store-data");
        let root = scratch.path();
        let loc = layout(root);
        let database = scratch.touch("data/localGenie.db");
        let wal = scratch.touch("data/localGenie.db-wal");
        let runtime = scratch.touch("data/runtimes/sd/bin/sd-cli.exe");
        let log = scratch.touch("data/logs/server/2026-12-21.log");
        let benchmark = scratch.touch("data/benchmark-files/prompt.txt");
        let playground = scratch.touch("data/playground-models/image/model.gguf");
        let setup = scratch.touch("data/geniex-cli-setup-windows-arm64-v0.5.0.exe");
        let partial = scratch.touch("data/geniex-cli-setup-windows-arm64-v0.6.0.exe.part");
        let model = scratch.touch("cache/models/org/model.gguf");
        let cli = scratch.touch("cli/geniex.exe");
        let download = scratch.touch("home/Downloads/keep.gguf");

        let failures = remove_store_data(&loc);

        assert!(failures.is_empty(), "{failures:?}");
        for removed in [
            &database, &wal, &runtime, &log, &benchmark, &playground, &setup, &partial,
        ] {
            assert!(!removed.exists(), "{} should be gone", removed.display());
        }
        for kept in [&model, &cli, &download] {
            assert!(kept.exists(), "{} should stay", kept.display());
        }
        assert!(
            root.join("data").is_dir(),
            "the app data folder itself stays"
        );
    }

    #[test]
    fn a_missing_data_folder_is_not_a_failure() {
        let scratch = Scratch::new("store-data-empty");
        let loc = layout(scratch.path());
        assert!(remove_store_data(&loc).is_empty());
    }

    #[test]
    fn wait_until_idle_returns_when_the_work_ends() {
        let mut polls = 0;
        let result = tauri::async_runtime::block_on(wait_until_idle("download", || {
            polls += 1;
            polls < 3
        }));
        assert_eq!(result, Ok(()));
        assert_eq!(polls, 3);
    }
}
