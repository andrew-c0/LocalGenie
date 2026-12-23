use std::env;
use std::fs;
use std::path::{Path, PathBuf};
use std::process::Stdio;
use std::time::Duration;
use tokio::process::Command;
use tokio::time::timeout;

use super::constants::CLI_PROBE_TIMEOUT_SECS;
use super::process::hide_console_tokio;

mod runtime_files;

use runtime_files::{read_runtime_fallbacks, RuntimeFallbacks};

// GenieX is supported only on Windows on ARM64 for this project.
pub(super) fn platform_supported() -> bool {
    cfg!(all(target_os = "windows", target_arch = "aarch64"))
}

/// Standard error for unsupported platforms.
pub(super) fn platform_unsupported_err() -> String {
    "GenieX CLI is only supported on Windows on ARM64 (aarch64).".to_string()
}

/// Folder under `%APPDATA%` that older GenieX CLI installs use.
const OLD_CLI_FOLDER: &str = "geniex-cli";
/// Folder under `%LOCALAPPDATA%` that the GenieX Inno Setup installer uses (GenieX v0.14.0 on).
const INNO_CLI_FOLDER: &str = "GenieX CLI";

/// The GenieX binary in the local install folders, checked in order: `%APPDATA%\geniex-cli` (older
/// installs), then `%LOCALAPPDATA%\GenieX CLI`. Each folder uses the same candidate shapes. The two
/// environment roots are parameters, so this runs on any folder and tests can use temp folders.
pub(crate) fn find_local_binary_in(
    appdata: Option<&Path>,
    local_appdata: Option<&Path>,
) -> Option<PathBuf> {
    let roots = [
        appdata.map(|dir| dir.join(OLD_CLI_FOLDER)),
        local_appdata.map(|dir| dir.join(INNO_CLI_FOLDER)),
    ];
    roots
        .into_iter()
        .flatten()
        .find_map(|root| binary_in_install_root(&root))
}

/// The GenieX binary inside one install folder: the known shapes first, then a shallow scan.
fn binary_in_install_root(root: &Path) -> Option<PathBuf> {
    let candidates = [
        root.join("geniex.exe"),
        root.join("bin").join("geniex.exe"),
        root.join("GenieX").join("geniex.exe"),
    ];
    if let Some(found) = candidates.into_iter().find(|c| c.exists()) {
        return Some(found);
    }
    // Shallow scan of the install root only; no recursive walk.
    fs::read_dir(root)
        .ok()?
        .flatten()
        .map(|entry| entry.path())
        .find(|p| p.is_file() && is_geniex_file(p))
}

/// True when the path's file name is `geniex.exe`, in any letter case.
fn is_geniex_file(path: &Path) -> bool {
    path.file_name()
        .and_then(|n| n.to_str())
        .is_some_and(|s| s.eq_ignore_ascii_case("geniex.exe"))
}

/// A non-empty environment variable as a folder path.
fn env_folder(name: &str) -> Option<PathBuf> {
    env::var_os(name)
        .filter(|value| !value.is_empty())
        .map(PathBuf::from)
}

fn find_local_geniex_binary() -> Option<PathBuf> {
    if !cfg!(target_os = "windows") {
        return None;
    }
    let appdata = env_folder("APPDATA");
    let local_appdata = env_folder("LOCALAPPDATA");
    find_local_binary_in(appdata.as_deref(), local_appdata.as_deref())
}

/// Search PATH for geniex.exe on Windows or geniex elsewhere.
fn find_in_path() -> Option<PathBuf> {
    if let Some(paths) = env::var_os("PATH") {
        for p in env::split_paths(&paths) {
            let candidate = if cfg!(windows) {
                p.join("geniex.exe")
            } else {
                p.join("geniex")
            };
            if candidate.exists() {
                return Some(candidate);
            }
        }
    }
    None
}

/// Determine an executable path to try. Prefer local install root, then PATH,
/// then a default name which will likely fail fast.
pub(super) fn resolve_geniex_executable() -> PathBuf {
    if let Some(bin) = find_local_geniex_binary() {
        return bin;
    }
    if let Some(bin) = find_in_path() {
        return bin;
    }
    if cfg!(windows) {
        PathBuf::from("geniex.exe")
    } else {
        PathBuf::from("geniex")
    }
}

/// Error for any command that needs the GenieX CLI while it is not installed. The text starts with
/// "GenieX CLI is not installed" so the frontend can tell this case apart from a failed run.
pub(super) const CLI_NOT_INSTALLED: &str =
    "GenieX CLI is not installed. Install it from Settings > Runtimes.";

/// True when the resolved GenieX binary is an absolute path to an existing file. The bare fallback
/// name means nothing was found. Checks the file only; no process is started.
pub(super) fn cli_installed() -> bool {
    let binary = resolve_geniex_executable();
    binary.is_absolute() && binary.is_file()
}

/// Run `geniex version` with a timeout and return parsed version string
/// (e.g. "0.3.17") on success.
pub(super) async fn get_installed_version_timeout(secs: u64) -> Option<String> {
    // Resolving stats the install root and PATH entries; keep that off the async worker.
    let exe = tokio::task::spawn_blocking(resolve_geniex_executable)
        .await
        .ok()?;
    let mut cmd = Command::new(&exe);
    cmd.args(["version"])
        .stdout(Stdio::piped())
        .stderr(Stdio::null())
        .kill_on_drop(true);
    hide_console_tokio(&mut cmd);

    match timeout(Duration::from_secs(secs), cmd.output()).await {
        Ok(Ok(output)) => {
            if !output.status.success() {
                return None;
            }
            let stdout = String::from_utf8_lossy(&output.stdout);
            let first_line = stdout.lines().next().unwrap_or("").trim();
            // Tokens like "v0.3.17" or "0.3.17" are expected; take the first numeric dotted one.
            first_line.split_whitespace().find_map(|tok| {
                let t = tok.trim_start_matches('v');
                let looks_like_version = t.contains('.')
                    && t.chars().any(|c| c.is_ascii_digit())
                    && t.chars().all(|c| c.is_ascii_digit() || c == '.');
                looks_like_version.then(|| t.to_string())
            })
        }
        _ => None,
    }
}

/// Run a `geniex config` style command with a timeout and return its stdout.
pub(super) async fn run_config(args: &[&str], secs: u64, what: &str) -> Result<String, String> {
    let exe = tokio::task::spawn_blocking(resolve_geniex_executable)
        .await
        .map_err(|e| format!("Failed to run `{what}`: {e}"))?;
    let mut command = Command::new(exe);
    command.args(args).kill_on_drop(true);
    hide_console_tokio(&mut command);
    let output = timeout(Duration::from_secs(secs), command.output()).await;
    match output {
        Ok(Ok(out)) if out.status.success() => {
            Ok(String::from_utf8_lossy(&out.stdout).trim().to_string())
        }
        Ok(Ok(out)) => Err(format!(
            "`{what}` failed: {}",
            String::from_utf8_lossy(&out.stderr)
        )),
        Ok(Err(e)) => Err(format!("Failed to run `{what}`: {e}")),
        Err(_) => Err(format!("`{what}` timed out")),
    }
}

#[tauri::command]
pub async fn config_get(key: String) -> Result<Option<String>, String> {
    if !platform_supported() {
        return Err(platform_unsupported_err());
    }
    let val = run_config(
        &["config", "get", &key],
        CLI_PROBE_TIMEOUT_SECS,
        "geniex config get",
    )
    .await?;
    Ok(if val.is_empty() { None } else { Some(val) })
}

/// Runtime versions reported by `geniex version`. Each is None when the CLI does not report it.
#[derive(Debug, Clone, Default, serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct RuntimeVersions {
    pub llama_cpp: Option<String>,
    pub qairt: Option<String>,
}

/// One runtime label as `geniex version` printed it.
#[derive(Debug, Clone, PartialEq, Eq)]
enum Reported {
    /// The label is not in the output.
    Absent,
    /// The label is there with an empty value. GenieX CLI v0.13.0 prints both labels this way.
    Blank,
    Value(String),
}

impl Reported {
    /// The version to show. A blank label takes the install-file fallback; an absent one stays None.
    fn resolve(self, fallback: Option<String>) -> Option<String> {
        match self {
            Reported::Absent => None,
            Reported::Blank => fallback,
            Reported::Value(value) => Some(value),
        }
    }
}

/// The two runtime labels that `geniex version` can report.
#[derive(Debug, PartialEq, Eq)]
struct ReportedRuntimes {
    qairt: Reported,
    llama_cpp: Reported,
}

impl ReportedRuntimes {
    fn has_blank(&self) -> bool {
        matches!(self.qairt, Reported::Blank) || matches!(self.llama_cpp, Reported::Blank)
    }
}

/// Parse `geniex version` output such as `LlamaCPP Runtime Hash:  e467e5b`.
fn parse_reported_runtimes(stdout: &str) -> ReportedRuntimes {
    let mut reported = ReportedRuntimes {
        qairt: Reported::Absent,
        llama_cpp: Reported::Absent,
    };
    for line in stdout.lines() {
        let Some((label, value)) = line.split_once(':') else {
            continue;
        };
        let value = value.trim();
        let entry = if value.is_empty() {
            Reported::Blank
        } else {
            Reported::Value(value.to_string())
        };
        match label.trim() {
            "LlamaCPP Runtime Hash" => reported.llama_cpp = entry,
            "QAIRT Runtime Version" => reported.qairt = entry,
            _ => {}
        }
    }
    reported
}

/// Reads the runtime files beside `exe`. Only an absolute path is used, so the bare fallback name
/// never reads files from the working directory.
async fn read_fallbacks_beside(exe: PathBuf) -> RuntimeFallbacks {
    let install_dir = match exe.parent() {
        Some(dir) if exe.is_absolute() => dir.to_path_buf(),
        _ => return RuntimeFallbacks::default(),
    };
    tokio::task::spawn_blocking(move || read_runtime_fallbacks(&install_dir))
        .await
        .unwrap_or_default()
}

/// Read the llama.cpp and QAIRT runtime versions from `geniex version`. A label the CLI leaves
/// empty is read from the installed runtime files instead.
#[tauri::command]
pub async fn get_runtime_versions() -> Result<RuntimeVersions, String> {
    if !platform_supported() {
        return Err(platform_unsupported_err());
    }
    let exe = resolve_geniex_executable();
    let mut command = Command::new(&exe);
    command.args(["version"]);
    hide_console_tokio(&mut command);
    let output = timeout(
        Duration::from_secs(CLI_PROBE_TIMEOUT_SECS),
        command.output(),
    )
    .await
    .map_err(|_| "geniex version timed out".to_string())?
    .map_err(|e| format!("Failed to run geniex version: {e}"))?;
    if !output.status.success() {
        return Err("geniex version failed".to_string());
    }
    let reported = parse_reported_runtimes(&String::from_utf8_lossy(&output.stdout));
    let fallback = if reported.has_blank() {
        read_fallbacks_beside(exe).await
    } else {
        RuntimeFallbacks::default()
    };
    Ok(RuntimeVersions {
        llama_cpp: reported.llama_cpp.resolve(fallback.llama_cpp),
        qairt: reported.qairt.resolve(fallback.qairt),
    })
}

#[cfg(test)]
mod binary_resolution_tests {
    use super::find_local_binary_in;
    use crate::commands::runtimes::test_support::Scratch;

    #[test]
    fn old_appdata_install_wins_when_both_exist() {
        let root = Scratch::new("cli-both");
        let old = root.touch("roaming/geniex-cli/geniex.exe");
        root.touch("local/GenieX CLI/geniex.exe");
        let found = find_local_binary_in(
            Some(&root.path().join("roaming")),
            Some(&root.path().join("local")),
        );
        assert_eq!(found, Some(old));
    }

    #[test]
    fn finds_the_localappdata_install_alone() {
        let root = Scratch::new("cli-new-only");
        let new = root.touch("local/GenieX CLI/geniex.exe");
        let found = find_local_binary_in(
            Some(&root.path().join("roaming")),
            Some(&root.path().join("local")),
        );
        assert_eq!(found, Some(new));
    }

    #[test]
    fn finds_the_old_appdata_install_alone() {
        let root = Scratch::new("cli-old-only");
        let old = root.touch("roaming/geniex-cli/bin/geniex.exe");
        let found = find_local_binary_in(
            Some(&root.path().join("roaming")),
            Some(&root.path().join("local")),
        );
        assert_eq!(found, Some(old));
    }

    #[test]
    fn no_install_means_none() {
        let root = Scratch::new("cli-neither");
        root.touch("roaming/other/geniex.exe");
        root.touch("local/GenieX CLI/unins000.exe");
        let found = find_local_binary_in(
            Some(&root.path().join("roaming")),
            Some(&root.path().join("local")),
        );
        assert_eq!(found, None);
    }

    #[test]
    fn missing_environment_roots_mean_none() {
        assert_eq!(find_local_binary_in(None, None), None);
    }
}

#[cfg(test)]
mod runtime_version_tests {
    use super::{parse_reported_runtimes, Reported};

    #[test]
    fn parses_llama_cpp_hash_and_qairt_version() {
        let out = "GenieX CLI Version:     v0.9.3\nQAIRT Runtime Version:  2.50\nLlamaCPP Runtime Hash:  e467e5b\n";
        let reported = parse_reported_runtimes(out);
        assert_eq!(reported.llama_cpp, Reported::Value("e467e5b".into()));
        assert_eq!(reported.qairt, Reported::Value("2.50".into()));
        assert!(!reported.has_blank());
    }

    #[test]
    fn empty_labels_are_blank_and_missing_labels_absent() {
        let out = "GenieX CLI Version:     v0.13.0\nQAIRT Runtime Version:  \nLlamaCPP Runtime Hash: \n";
        let reported = parse_reported_runtimes(out);
        assert_eq!(reported.qairt, Reported::Blank);
        assert_eq!(reported.llama_cpp, Reported::Blank);
        assert!(reported.has_blank());

        let missing = parse_reported_runtimes("GenieX CLI Version:     v0.9.3\n");
        assert_eq!(missing.qairt, Reported::Absent);
        assert_eq!(missing.llama_cpp, Reported::Absent);
    }

    #[test]
    fn only_a_blank_label_takes_the_fallback() {
        let fallback = Some("2.51.0".to_string());
        assert_eq!(Reported::Blank.resolve(fallback.clone()), fallback);
        assert_eq!(Reported::Absent.resolve(fallback.clone()), None);
        assert_eq!(
            Reported::Value("2.50".into()).resolve(fallback),
            Some("2.50".to_string())
        );
    }
}
