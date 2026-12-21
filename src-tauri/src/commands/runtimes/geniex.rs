//! The GenieX CLI, an installer runtime. Its latest release ships a Windows ARM64 setup program: the
//! program is downloaded and checked, run silently, and `geniex version` is polled until it reports
//! the release. Removal runs the setup's Inno Setup uninstaller silently. The registry, progress
//! events and cancel flag are the ones the archive runtimes use (`mod.rs`).

mod install;
mod setup_files;
mod uninstall;
pub(super) use install::install;
pub(crate) use setup_files::{
    setup_leftover_paths, sweep_setup_files, sweep_stale_setup_files, SetupLeftovers,
};
pub(crate) use uninstall::uninstall_cli;
pub(super) use uninstall::uninstall;

use crate::commands::cli::{get_installed_version_timeout, platform_supported, platform_unsupported_err};
use crate::commands::constants::CLI_PROBE_TIMEOUT_SECS;
use crate::commands::runtimes::release::{release_api_url, Release, ReleaseCache};
use crate::commands::runtimes::spec::GENIEX;

/// The installed GenieX CLI version, or None when it is missing or the platform is unsupported.
pub(crate) async fn installed_version() -> Option<String> {
    if !platform_supported() {
        return None;
    }
    get_installed_version_timeout(CLI_PROBE_TIMEOUT_SECS).await
}

/// The latest stable GenieX release, from the release cache when it is fresh.
pub(super) async fn latest_release(cache: &ReleaseCache) -> Result<Release, String> {
    cache
        .get_or_fetch(&release_api_url(GENIEX.repo, None), GENIEX.repo)
        .await
}

/// Installing and removing run only on Windows ARM64, the platform the GenieX CLI ships for.
fn ensure_platform_supported() -> Result<(), String> {
    if platform_supported() {
        Ok(())
    } else {
        Err(platform_unsupported_err())
    }
}

#[cfg(test)]
mod tests;
