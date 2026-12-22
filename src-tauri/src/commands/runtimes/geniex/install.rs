//! Installing the GenieX CLI: the release's Windows ARM64 setup program is downloaded and checked, run
//! silently, and the install is verified by the version the CLI reports.

use super::installed_version;
use super::setup_files::remove_setup_files;
use super::{ensure_platform_supported, latest_release};
use crate::commands::constants::{UPDATE_POLL_ATTEMPTS, UPDATE_POLL_INTERVAL_SECS};
use crate::commands::process::hide_console_tokio;
use crate::commands::runtimes::install::{
    download_asset, stage_report, verify_download, InstallStage, Reporter,
};
use crate::commands::runtimes::release::{Release, ReleaseAsset, ReleaseCache};
use crate::commands::runtimes::spec::GENIEX;
use std::path::{Path, PathBuf};
use std::process::Stdio;
use std::sync::atomic::{AtomicBool, Ordering};
use std::time::Duration;
use tokio::process::{Child, Command};
use tokio::time::timeout;

/// `message` of the `installing` stage: the setup runs silently, then the version poll ends.
const INSTALLING_MESSAGE: &str = "Installing the GenieX CLI. Waiting for the version to change…";

/// Flags for the Inno Setup setup program and its uninstaller: no windows, no message boxes, no
/// reboot.
pub(super) const SILENT_SETUP_ARGS: &[&str] = &["/VERYSILENT", "/SUPPRESSMSGBOXES", "/NORESTART"];

/// Name of the Inno Setup log of an install, in the data folder beside the setup program. A failed
/// install is diagnosed from it (the install and data folders the setup used are written there).
pub(super) const INSTALL_LOG_FILE_NAME: &str = "geniex-cli-install.log";

/// How long to wait for the setup program to exit once the version matches, in seconds. Windows
/// will not delete a running program, so the setup file is removed only after it has exited.
const SETUP_EXIT_WAIT_SECS: u64 = 60;

/// Download the latest setup program into `data_dir`, check it, run it silently and wait until
/// `geniex version` reports that release. Returns the version. The setup file is deleted once the
/// install is verified; a failed or cancelled install keeps it (a partial download resumes on retry). `report`
/// gets each stage; the caller reports `done` or `error`.
pub(in crate::commands::runtimes) async fn install(
    client: &reqwest::Client,
    cancel: &AtomicBool,
    cache: &ReleaseCache,
    data_dir: &Path,
    report: Reporter<'_>,
) -> Result<String, String> {
    ensure_platform_supported()?;
    stage_report(
        report,
        &GENIEX,
        InstallStage::Checking,
        "Looking up the release",
    );
    let release = latest_release(cache).await?;
    let installer = find_arm64_installer(&release.assets)
        .ok_or_else(|| "No Windows ARM64 CLI installer found in the latest release.".to_string())?;

    let setup = download_asset(client, cancel, data_dir, &GENIEX, installer, report).await?;
    verify_download(report, &GENIEX, &setup, installer.sha256.as_deref()).await?;

    stage_report(
        report,
        &GENIEX,
        InstallStage::Installing,
        INSTALLING_MESSAGE,
    );
    let log = install_log_path(data_dir);
    let mut setup_process = launch_installer(&setup, &log)?;
    wait_for_version(&release, cancel, &log).await?;
    wait_for_setup_exit(&mut setup_process).await;
    remove_setup_files(data_dir, &setup).await;
    Ok(release.tag)
}

/// The Windows arm64 CLI installer asset of a release.
pub(super) fn find_arm64_installer(assets: &[ReleaseAsset]) -> Option<&ReleaseAsset> {
    // e.g. "geniex-cli-setup-windows-arm64-v0.5.0.exe"
    assets.iter().find(|asset| {
        asset.name.contains("cli-setup")
            && asset.name.contains("windows-arm64")
            && asset.name.ends_with(".exe")
    })
}

/// A command for a setup program: `args` are passed, no stdin is read, and on Windows no console
/// window opens.
pub(super) fn silent_command(program: &Path, args: &[&str]) -> Command {
    let mut command = Command::new(program);
    command.args(args).stdin(Stdio::null());
    hide_console_tokio(&mut command);
    command
}

/// The Inno Setup log of an install, in `data_dir`.
pub(super) fn install_log_path(data_dir: &Path) -> PathBuf {
    data_dir.join(INSTALL_LOG_FILE_NAME)
}

/// The silent flags plus `/LOG` for the setup program. The path is quoted for Inno Setup; Rust escapes
/// the quotes when it builds the command line.
pub(super) fn installer_args(log: &Path) -> Vec<String> {
    SILENT_SETUP_ARGS
        .iter()
        .map(|arg| arg.to_string())
        .chain(std::iter::once(format!("/LOG=\"{}\"", log.display())))
        .collect()
}

/// Start the setup program silently, logging to `log`. It is not waited for here: the version poll
/// ends the install, and a cancel leaves the setup running. Dropping the returned handle does not stop
/// it. A log from an earlier run is removed first, so the log is this run's only.
fn launch_installer(setup: &Path, log: &Path) -> Result<Child, String> {
    // A log that cannot be removed is overwritten by the setup program; nothing else depends on it.
    let _ = std::fs::remove_file(log);
    let args = installer_args(log);
    let arg_refs: Vec<&str> = args.iter().map(String::as_str).collect();
    silent_command(setup, &arg_refs)
        .spawn()
        .map_err(|e| format!("Failed to launch installer: {e}"))
}

/// Poll the installed version until it matches `release`. The setup program keeps running if the
/// user cancels here; only the wait stops. A timeout names the setup log, which shows where the setup
/// program put the CLI and why it did not finish.
async fn wait_for_version(
    release: &Release,
    cancel: &AtomicBool,
    log: &Path,
) -> Result<(), String> {
    for _ in 0..UPDATE_POLL_ATTEMPTS {
        tokio::time::sleep(Duration::from_secs(UPDATE_POLL_INTERVAL_SECS)).await;
        if cancel.load(Ordering::SeqCst) {
            return Err("The GenieX CLI install was cancelled".to_string());
        }
        if installed_version().await.as_deref() == Some(release.tag.as_str()) {
            return Ok(());
        }
    }
    Err(format!(
        "The install did not complete within 5 minutes. Setup log: {}. Please run the installer manually from {}",
        log.display(),
        release.page_url
    ))
}

/// Give the setup program a short time to exit after the version matches. A setup still running
/// after that is left alone; its file is then not deleted.
async fn wait_for_setup_exit(setup: &mut Child) {
    let _ = timeout(Duration::from_secs(SETUP_EXIT_WAIT_SECS), setup.wait()).await;
}
