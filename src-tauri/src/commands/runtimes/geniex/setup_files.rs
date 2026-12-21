//! The GenieX setup programs left in the data folder: removed after a verified install, and swept at startup
//! when they are stale or partial.

use std::fs;
use std::io;
use std::path::{Path, PathBuf};
use std::time::Duration;

/// Tries, and the pause between them, to delete the new setup program once its install is verified.
/// Windows keeps a program locked while it runs, so a setup that has just exited may need a moment.
const SETUP_REMOVE_ATTEMPTS: u32 = 5;

const SETUP_REMOVE_RETRY_DELAY: Duration = Duration::from_secs(1);

/// File name parts of the GenieX setup programs and their partial downloads.
const SETUP_FILE_PREFIX: &str = "geniex-cli-setup-";

const SETUP_EXE_SUFFIX: &str = ".exe";

const SETUP_PARTIAL_SUFFIX: &str = ".exe.part";

/// Delete the new setup program after a verified install, retrying while Windows still holds it,
/// then sweep every other setup leftover from `data_dir`. A file that stays is reported on stderr.
pub(super) async fn remove_setup_files(data_dir: &Path, setup: &Path) {
    if let Err(e) =
        remove_file_with_retries(setup, SETUP_REMOVE_ATTEMPTS, SETUP_REMOVE_RETRY_DELAY).await
    {
        eprintln!(
            "[runtimes] could not remove the GenieX setup {}: {e}",
            setup.display()
        );
    }
    let report = sweep_setup_files(data_dir, Some(setup), SetupLeftovers::WithPartials);
    report_failures(&report);
}

/// Delete `path`, trying `attempts` times with `delay` between tries. A file that is already gone
/// counts as deleted. Returns the last error when every try fails.
pub(super) async fn remove_file_with_retries(
    path: &Path,
    attempts: u32,
    delay: Duration,
) -> Result<(), String> {
    let mut last_error = String::from("no attempt was made");
    for attempt in 1..=attempts {
        match fs::remove_file(path) {
            Ok(()) => return Ok(()),
            Err(e) if e.kind() == io::ErrorKind::NotFound => return Ok(()),
            Err(e) => last_error = e.to_string(),
        }
        if attempt < attempts {
            tokio::time::sleep(delay).await;
        }
    }
    Err(last_error)
}

/// Which setup leftovers a sweep removes. A partial download is kept at startup, so a retry after a
/// restart resumes it. It is removed only after a verified install, or when uninstalling.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub(crate) enum SetupLeftovers {
    /// Finished setup programs (`geniex-cli-setup-*.exe`) only.
    Finished,
    /// Finished setup programs and their `.exe.part` partial downloads.
    WithPartials,
}

/// What a sweep did: the files it removed, and the files it could not remove with the error.
#[derive(Debug, Default, PartialEq, Eq)]
pub(crate) struct SweepReport {
    pub(crate) removed: Vec<PathBuf>,
    pub(crate) failed: Vec<(PathBuf, String)>,
}

/// True when `name` is a GenieX setup program, or, for `WithPartials`, its partial download.
fn is_setup_leftover(name: &str, leftovers: SetupLeftovers) -> bool {
    name.starts_with(SETUP_FILE_PREFIX)
        && (name.ends_with(SETUP_EXE_SUFFIX)
            || (leftovers == SetupLeftovers::WithPartials && name.ends_with(SETUP_PARTIAL_SUFFIX)))
}

/// The GenieX setup leftovers directly in `dir`, except `keep`. Subfolders, links and other names are
/// not listed; nothing is searched recursively. Nothing is deleted here.
pub(crate) fn setup_leftover_paths(
    dir: &Path,
    keep: Option<&Path>,
    leftovers: SetupLeftovers,
) -> Vec<PathBuf> {
    let Ok(entries) = fs::read_dir(dir) else {
        return Vec::new();
    };
    entries
        .flatten()
        .filter_map(|entry| {
            let path = entry.path();
            let name_matches = entry
                .file_name()
                .to_str()
                .is_some_and(|name| is_setup_leftover(name, leftovers));
            // `file_type` does not follow links, so a link named like a setup file is skipped.
            let is_plain_file = entry.file_type().is_ok_and(|kind| kind.is_file());
            let kept = keep == Some(path.as_path());
            (name_matches && is_plain_file && !kept).then_some(path)
        })
        .collect()
}

/// Delete the GenieX setup leftovers directly in `dir`, except `keep`. Best effort: a file that cannot
/// be deleted (Windows keeps a running program locked) is listed in `failed`, and the sweep goes on.
pub(crate) fn sweep_setup_files(
    dir: &Path,
    keep: Option<&Path>,
    leftovers: SetupLeftovers,
) -> SweepReport {
    let mut report = SweepReport::default();
    for path in setup_leftover_paths(dir, keep, leftovers) {
        match fs::remove_file(&path) {
            Ok(()) => report.removed.push(path),
            Err(e) => report.failed.push((path, e.to_string())),
        }
    }
    report
}

/// Startup sweep of the app data folder: finished setup programs from earlier runs are removed,
/// partial downloads are kept. Called on a background thread, so the window is not delayed.
pub(crate) fn sweep_stale_setup_files(data_dir: &Path) {
    report_failures(&sweep_setup_files(data_dir, None, SetupLeftovers::Finished));
}

/// Log each file a sweep could not remove, on stderr.
fn report_failures(report: &SweepReport) {
    for (path, error) in &report.failed {
        eprintln!("[runtimes] could not remove {}: {error}", path.display());
    }
}
