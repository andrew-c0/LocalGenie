use std::env;
use std::fs;
use std::path::PathBuf;
use std::process::Stdio;
use std::time::Duration;
use tokio::process::Command;
use tokio::time::timeout;

use super::constants::{CLI_CONFIG_SET_TIMEOUT_SECS, CLI_PROBE_TIMEOUT_SECS};
use super::process::hide_console_tokio;

mod runtime_files;

use runtime_files::{read_runtime_fallbacks, RuntimeFallbacks};

#[derive(Debug, Clone, serde::Serialize, serde::Deserialize)]
pub struct ConfigEntry {
    pub key: String,
    pub value: String,
}

// GenieX is supported only on Windows on ARM64 for this project.
pub(super) fn platform_supported() -> bool {
    cfg!(all(target_os = "windows", target_arch = "aarch64"))
}

/// Standard error for unsupported platforms.
pub(super) fn platform_unsupported_err() -> String {
    "GenieX CLI is only supported on Windows on ARM64 (aarch64).".to_string()
}

fn find_local_geniex_binary() -> Option<PathBuf> {
    if cfg!(target_os = "windows") {
        if let Some(appdata) = env::var_os("APPDATA") {
            let root = PathBuf::from(appdata).join("geniex-cli");
            if root.exists() {
                let candidates = [
                    root.join("geniex.exe"),
                    root.join("bin").join("geniex.exe"),
                    root.join("GenieX").join("geniex.exe"),
                ];
                for c in &candidates {
                    if c.exists() {
                        return Some(c.to_path_buf());
                    }
                }
                // Shallow scan of the install root only; no recursive walk.
                if let Ok(entries) = fs::read_dir(&root) {
                    for e in entries.flatten() {
                        let p = e.path();
                        let is_geniex = p
                            .file_name()
                            .and_then(|n| n.to_str())
                            .is_some_and(|s| s.eq_ignore_ascii_case("geniex.exe"));
                        if p.is_file() && is_geniex {
                            return Some(p);
                        }
                    }
                }
            }
        }
    }
    None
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
    let exe = resolve_geniex_executable();
    let mut cmd = Command::new(&exe);
    cmd.args(["version"])
        .stdout(Stdio::piped())
        .stderr(Stdio::null());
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
    let mut command = Command::new(resolve_geniex_executable());
    command.args(args);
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

#[tauri::command]
pub async fn config_set(key: String, value: Option<String>) -> Result<(), String> {
    if !platform_supported() {
        return Err(platform_unsupported_err());
    }
    let val = value.unwrap_or_default();
    run_config(
        &["config", "set", &key, &val],
        CLI_CONFIG_SET_TIMEOUT_SECS,
        "geniex config set",
    )
    .await
    .map(|_| ())
}

#[tauri::command]
pub async fn config_list() -> Result<Vec<ConfigEntry>, String> {
    if !platform_supported() {
        return Err(platform_unsupported_err());
    }
    let stdout = run_config(
        &["config", "list"],
        CLI_PROBE_TIMEOUT_SECS,
        "geniex config list",
    )
    .await?;
    Ok(stdout
        .lines()
        .filter(|line| !line.trim().is_empty())
        .map(|line| {
            let trimmed = line.trim();
            let (key, value) = match trimmed.find(':') {
                Some(pos) => (trimmed[..pos].trim(), trimmed[pos + 1..].trim()),
                None => {
                    let first_ws = trimmed.find(char::is_whitespace).unwrap_or(trimmed.len());
                    (&trimmed[..first_ws], trimmed[first_ws..].trim())
                }
            };
            ConfigEntry {
                key: key.to_string(),
                value: value.to_string(),
            }
        })
        .collect())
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
