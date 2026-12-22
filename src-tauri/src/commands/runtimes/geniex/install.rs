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
use std::process::{ExitStatus, Stdio};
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
    wait_for_version(&release, cancel, &mut setup_process, &log).await?;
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

/// The `/LOG` argument for the setup program, as one piece of command line. Inno Setup reads the
/// quotes around the path itself, so they are written here as they are.
pub(super) fn installer_log_argument(log: &Path) -> String {
    format!("/LOG=\"{}\"", log.display())
}

/// Add the `/LOG` piece to a setup command. A normal argument would have its quotes escaped (`\"`),
/// which Inno Setup does not read, so on Windows the piece is passed as the raw command line.
#[cfg(windows)]
fn push_log_argument(command: &mut Command, log_argument: &str) {
    use std::os::windows::process::CommandExt;
    command.as_std_mut().raw_arg(log_argument);
}

/// Outside Windows the setup program does not run; the piece is passed as a normal argument.
#[cfg(not(windows))]
fn push_log_argument(command: &mut Command, log_argument: &str) {
    command.arg(log_argument);
}

/// Start the setup program silently, logging to `log`. It is not waited for here: the version poll
/// ends the install, and a cancel leaves the setup running. Dropping the returned handle does not stop
/// it. A log from an earlier run is removed first, so the log is this run's only.
fn launch_installer(setup: &Path, log: &Path) -> Result<Child, String> {
    // A log that cannot be removed is overwritten by the setup program; nothing else depends on it.
    let _ = std::fs::remove_file(log);
    let mut command = silent_command(setup, SILENT_SETUP_ARGS);
    push_log_argument(&mut command, &installer_log_argument(log));
    command
        .spawn()
        .map_err(|e| format!("Failed to launch installer: {e}"))
}

/// Poll the installed version until it matches `release`. The setup program keeps running if the
/// user cancels here; only the wait stops. A setup that exits with a non-zero code ends the wait at
/// once. A zero exit is not a failure: Inno Setup may relaunch itself elevated and exit, so polling
/// goes on. A timeout names the setup log and whether the setup program was still running.
async fn wait_for_version(
    release: &Release,
    cancel: &AtomicBool,
    setup: &mut Child,
    log: &Path,
) -> Result<(), String> {
    let mut exit: Option<ExitStatus> = None;
    for _ in 0..UPDATE_POLL_ATTEMPTS {
        tokio::time::sleep(Duration::from_secs(UPDATE_POLL_INTERVAL_SECS)).await;
        if cancel.load(Ordering::SeqCst) {
            return Err("The GenieX CLI install was cancelled".to_string());
        }
        if installed_version().await.as_deref() == Some(release.tag.as_str()) {
            return Ok(());
        }
        if exit.is_none() {
            exit = setup
                .try_wait()
                .map_err(|e| format!("Failed to check the installer: {e}"))?;
            if let Some(status) = exit.filter(|status| !status.success()) {
                return Err(setup_exited_message(
                    status.code(),
                    log,
                    log.exists(),
                    &release.page_url,
                ));
            }
        }
    }
    let setup_state = match exit {
        Some(status) => format!("had already exited with {}", exit_code_text(status.code())),
        None => "was still running".to_string(),
    };
    Err(install_timeout_message(
        &setup_state,
        log,
        log.exists(),
        &release.page_url,
    ))
}

/// Text for a setup exit code: decimal and hex, so a Windows status such as `0xC0000005` is readable.
pub(super) fn exit_code_text(code: Option<i32>) -> String {
    match code {
        Some(code) => format!("exit code {code} (0x{:08X})", code as u32),
        None => "no exit code".to_string(),
    }
}

/// Whether the setup log was written, in words for an error message.
fn log_presence_text(exists: bool) -> &'static str {
    if exists {
        "the log file exists"
    } else {
        "the log file does not exist"
    }
}

/// The error when the setup program exited with a non-zero code before the version matched.
pub(super) fn setup_exited_message(
    code: Option<i32>,
    log: &Path,
    log_exists: bool,
    page_url: &str,
) -> String {
    format!(
        "The GenieX CLI setup stopped with {} before the install finished. Setup log: {} ({}). Please run the installer manually from {page_url}",
        exit_code_text(code),
        log.display(),
        log_presence_text(log_exists)
    )
}

/// The error when the version did not match within the poll. `setup_state` says whether the setup
/// program had exited (and with which code) or was still running.
pub(super) fn install_timeout_message(
    setup_state: &str,
    log: &Path,
    log_exists: bool,
    page_url: &str,
) -> String {
    format!(
        "The install did not complete within 5 minutes. The GenieX CLI setup {setup_state}. Setup log: {} ({}). Please run the installer manually from {page_url}",
        log.display(),
        log_presence_text(log_exists)
    )
}

/// Give the setup program a short time to exit after the version matches. A setup still running
/// after that is left alone; its file is then not deleted.
async fn wait_for_setup_exit(setup: &mut Child) {
    let _ = timeout(Duration::from_secs(SETUP_EXIT_WAIT_SECS), setup.wait()).await;
}
