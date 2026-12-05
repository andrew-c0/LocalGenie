//! `tool_open_written_file` and `tool_reveal_written_file`: let the UI open or reveal a file that the
//! `write_text_file` tool wrote. `tool_check_input_file` checks a file a tool reads as input (for
//! example audio for `transcribe_audio`) with the same check and returns its path. All take the path
//! from the webview, so the path is checked here: it must be absolute, an existing regular file, and
//! inside a folder the user allowed in Settings > Tools. The allowed folders are read from the saved
//! preference, not from the webview.
use super::paths::{display_path, resolve_allowed};
use crate::commands::attachments::reveal_in_explorer;
use crate::commands::database::read_preference;
use sea_orm::DatabaseConnection;
use std::path::{Path, PathBuf};

/// The preference that holds the allowed folders, as JSON text. Written by `src/utils/toolAccess.ts`.
const TOOL_ALLOWED_FOLDERS_KEY: &str = "tool_allowed_folders";
/// Extensions that run as a program or script when opened: programs, scripts, installers and
/// shortcuts. Matched without case.
const RUNNABLE_EXTENSIONS: [&str; 27] = [
    "exe",
    "dll",
    "bat",
    "cmd",
    "ps1",
    "psm1",
    "vbs",
    "vbe",
    "js",
    "jse",
    "wsf",
    "wsh",
    "hta",
    "msi",
    "msp",
    "lnk",
    "url",
    "scr",
    "com",
    "pif",
    "cpl",
    "msc",
    "reg",
    "jar",
    "appref-ms",
    "application",
    "inf",
];
const NOT_ABSOLUTE: &str = "The path must be the full path of the file.";
const RUNS_AS_PROGRAM: &str =
    "This file runs as a program, so LocalGenie won't open it. Use Show in folder instead.";

/// Open a file that the write tool wrote, with its default app. Refuses a program or script.
#[tauri::command]
pub async fn tool_open_written_file(
    db: tauri::State<'_, DatabaseConnection>,
    path: String,
) -> Result<(), String> {
    let allowed = allowed_folders(&db).await?;
    let file = open_target(&path, &allowed)?;
    open_in_app(&file)
}

/// Show a file that the write tool wrote selected in its Explorer folder. Any allowed file is shown,
/// including a program.
#[tauri::command]
pub async fn tool_reveal_written_file(
    db: tauri::State<'_, DatabaseConnection>,
    path: String,
) -> Result<(), String> {
    let allowed = allowed_folders(&db).await?;
    let file = written_file(&path, &allowed)?;
    reveal_in_explorer(&file)
}

/// Check a file a tool wants to read as input (for example the audio for `transcribe_audio`): the same
/// check as the open and reveal commands. Returns the file's full path, without the `\\?\` prefix.
#[tauri::command]
pub async fn tool_check_input_file(
    db: tauri::State<'_, DatabaseConnection>,
    path: String,
) -> Result<String, String> {
    let allowed = allowed_folders(&db).await?;
    checked_input_path(&path, &allowed)
}

/// The shared check of `tool_check_input_file`, without the database: the checked file's path as text.
fn checked_input_path(path: &str, allowed: &[String]) -> Result<String, String> {
    let file = written_file(path, allowed)?;
    Ok(display_path(&file))
}

/// The folders the user allowed in Settings > Tools, from the saved preference. Empty when none is
/// saved or the saved value is not readable, so nothing is allowed.
async fn allowed_folders(db: &DatabaseConnection) -> Result<Vec<String>, String> {
    let raw = read_preference(db, TOOL_ALLOWED_FOLDERS_KEY).await?;
    Ok(parse_allowed_folders(raw.as_deref()))
}

/// The allowed folders in the saved preference. Only absolute folder strings are kept. The frontend
/// stores the list as JSON text and `setPreference` encodes that text as JSON again, so the row is
/// a JSON string holding the JSON array; a bare array is accepted too.
fn parse_allowed_folders(raw: Option<&str>) -> Vec<String> {
    let Some(raw) = raw else {
        return Vec::new();
    };
    let value = match serde_json::from_str::<serde_json::Value>(raw) {
        Ok(serde_json::Value::String(inner)) => serde_json::from_str(&inner),
        other => other,
    };
    let Ok(serde_json::Value::Array(items)) = value else {
        return Vec::new();
    };
    items
        .into_iter()
        .filter_map(|item| match item {
            serde_json::Value::String(folder) if Path::new(&folder).is_absolute() => Some(folder),
            _ => None,
        })
        .collect()
}

/// The shared check of both commands: `path` is absolute, an existing regular file, and inside one
/// of the `allowed` folders. Returns the canonical path of the file.
fn written_file(path: &str, allowed: &[String]) -> Result<PathBuf, String> {
    let given = Path::new(path);
    if !given.is_absolute() {
        return Err(NOT_ABSOLUTE.into());
    }
    if !given.is_file() {
        return Err(format!("{path} is no longer at this path"));
    }
    resolve_allowed(path, allowed)
}

/// The file to open: the shared check, then a refusal of a runnable file. The name is checked after
/// resolving, so a link to a program is refused too.
fn open_target(path: &str, allowed: &[String]) -> Result<PathBuf, String> {
    let file = written_file(path, allowed)?;
    if is_runnable(&file) {
        return Err(RUNS_AS_PROGRAM.into());
    }
    Ok(file)
}

/// Whether the file name ends in a runnable extension. Windows drops trailing dots and spaces, so
/// "run.exe." is the same file as "run.exe".
fn is_runnable(file: &Path) -> bool {
    let Some(name) = file.file_name() else {
        return false;
    };
    let name = name.to_string_lossy();
    let name = name.trim_end_matches(['.', ' ']).to_ascii_lowercase();
    name.rsplit_once('.')
        .is_some_and(|(_, extension)| RUNNABLE_EXTENSIONS.contains(&extension))
}

/// Open the file with its default app through Explorer. The path is given without the Windows
/// `\\?\` prefix. Explorer is only started, not waited for.
#[cfg(target_os = "windows")]
fn open_in_app(file: &Path) -> Result<(), String> {
    std::process::Command::new("explorer")
        .arg(display_path(file))
        .spawn()
        .map(|_| ())
        .map_err(|e| format!("could not start Explorer: {e}"))
}

#[cfg(not(target_os = "windows"))]
fn open_in_app(_file: &Path) -> Result<(), String> {
    Err("Opening a file is only supported on Windows.".to_string())
}

#[cfg(test)]
mod tests {
    use super::{
        checked_input_path, is_runnable, open_target, parse_allowed_folders, written_file,
        RUNS_AS_PROGRAM,
    };
    use crate::commands::tools::test_support::TempTree;
    use std::path::Path;

    fn text_of(path: &Path) -> String {
        path.to_string_lossy().into_owned()
    }

    #[test]
    fn a_relative_path_is_refused() {
        let tree = TempTree::new("open-relative");
        let allowed = [text_of(tree.path())];
        let error = written_file("notes.txt", &allowed).unwrap_err();
        assert_eq!(error, "The path must be the full path of the file.");
    }

    #[test]
    fn a_file_outside_the_allowed_folders_is_refused() {
        let tree = TempTree::new("open-outside");
        let root = tree.folder("root");
        let file = tree.file("other/secret.txt", b"nope");
        let allowed = [text_of(&root)];
        let error = written_file(&text_of(&file), &allowed).unwrap_err();
        assert!(
            error.starts_with("The path is outside the folders the user allowed."),
            "{error}"
        );
    }

    #[test]
    fn a_missing_file_is_refused_as_no_longer_at_this_path() {
        let tree = TempTree::new("open-missing");
        let root = tree.folder("root");
        let target = text_of(&root.join("absent.txt"));
        let allowed = [text_of(&root)];
        let error = written_file(&target, &allowed).unwrap_err();
        assert_eq!(error, format!("{target} is no longer at this path"));
    }

    #[test]
    fn a_folder_is_refused_as_no_longer_a_file() {
        let tree = TempTree::new("open-folder");
        let root = tree.folder("root");
        let allowed = [text_of(&root)];
        let target = text_of(&root);
        let error = written_file(&target, &allowed).unwrap_err();
        assert_eq!(error, format!("{target} is no longer at this path"));
    }

    #[test]
    fn a_plain_file_inside_the_allowed_folder_is_accepted() {
        let tree = TempTree::new("open-plain");
        let root = tree.folder("root");
        let file = tree.file("root/notes.txt", b"hi");
        let allowed = [text_of(&root)];
        let resolved = written_file(&text_of(&file), &allowed).expect("inside");
        assert!(resolved.ends_with("notes.txt"));
        assert!(open_target(&text_of(&file), &allowed).is_ok());
    }

    #[test]
    fn a_checked_input_path_has_no_verbatim_prefix() {
        let tree = TempTree::new("open-input");
        let root = tree.folder("root");
        let file = tree.file("root/clip.wav", b"RIFF");
        let shown = checked_input_path(&text_of(&file), &[text_of(&root)]).expect("inside");
        assert!(!shown.starts_with(r"\\?\"), "{shown}");
        assert!(Path::new(&shown).ends_with("clip.wav"));
        assert!(checked_input_path("clip.wav", &[text_of(&root)]).is_err());
    }

    #[test]
    fn a_runnable_file_is_allowed_for_reveal_but_not_for_open() {
        let tree = TempTree::new("open-runnable");
        let root = tree.folder("root");
        let file = tree.file("root/run.exe", b"MZ");
        let allowed = [text_of(&root)];
        assert!(written_file(&text_of(&file), &allowed).is_ok());
        let error = open_target(&text_of(&file), &allowed).unwrap_err();
        assert_eq!(error, RUNS_AS_PROGRAM);
        assert_eq!(
            error,
            "This file runs as a program, so LocalGenie won't open it. Use Show in folder instead."
        );
    }

    #[test]
    fn runnable_extensions_are_refused_in_any_case_and_with_trailing_dots_or_spaces() {
        for name in [
            "a.exe",
            "B.DLL",
            "c.Bat",
            "d.cmd",
            "e.ps1",
            "f.vbs",
            "g.js",
            "h.msi",
            "i.lnk",
            "j.scr",
            "k.com",
            "trick.exe.",
            "trick.js ",
            "trick.exe. .",
            ".js",
        ] {
            assert!(is_runnable(Path::new(name)), "{name}");
        }
    }

    #[test]
    fn other_extensions_are_not_runnable() {
        for name in [
            "notes.txt",
            "data.json",
            "exe",
            "archive.exe.zip",
            "plain",
            "x.ex",
        ] {
            assert!(!is_runnable(Path::new(name)), "{name}");
        }
    }

    #[cfg(windows)]
    #[test]
    fn a_link_to_a_runnable_file_is_refused_for_open() {
        let tree = TempTree::new("open-link");
        let root = tree.folder("root");
        let program = tree.file("root/tool.exe", b"MZ");
        let link = root.join("notes.txt");
        if std::os::windows::fs::symlink_file(&program, &link).is_err() {
            return;
        }
        let allowed = [text_of(&root)];
        let error = open_target(&text_of(&link), &allowed).unwrap_err();
        assert_eq!(error, RUNS_AS_PROGRAM);
    }

    #[test]
    fn allowed_folders_keep_only_absolute_strings() {
        assert!(parse_allowed_folders(None).is_empty());
        assert!(parse_allowed_folders(Some("not json")).is_empty());
        assert!(parse_allowed_folders(Some(r#"{"a":1}"#)).is_empty());
        let raw = r#"["C:\\Work", 3, "relative/dir", null, "D:\\Notes"]"#;
        assert_eq!(parse_allowed_folders(Some(raw)), ["C:\\Work", "D:\\Notes"]);
    }

    #[test]
    fn allowed_folders_read_the_list_as_the_frontend_saves_it() {
        // setPreference(key, JSON.stringify(list)) stores the JSON text as a JSON string.
        let list = serde_json::to_string(&["C:\\Work", "D:\\Notes"]).unwrap();
        let stored = serde_json::to_string(&list).unwrap();
        assert_eq!(
            parse_allowed_folders(Some(&stored)),
            ["C:\\Work", "D:\\Notes"]
        );
        assert!(parse_allowed_folders(Some(r#""not json""#)).is_empty());
    }
}
