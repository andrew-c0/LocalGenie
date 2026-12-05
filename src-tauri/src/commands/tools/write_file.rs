//! `write_text_file`: create or replace a file inside an allowed folder with the given text, written
//! as UTF-8 to any file name. The text goes to a temporary file next to the target, which is then
//! renamed over it, so a failure never leaves a half-written file.
use super::limits::WRITE_MAX_BYTES;
use super::paths::{display_path, resolve_for_write};
use super::{parse_arguments, ToolOutput, PATH_REQUIRED};
use std::fs::OpenOptions;
use std::io::{ErrorKind, Read, Write};
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicUsize, Ordering};

const NO_FOLDER: &str = "No folders are allowed for writing";
const CONTENT_REQUIRED: &str = "The argument 'content' is required and must be a string";
const FOLDER_TARGET: &str = "This path is a folder. Give the full path of a file to write.";
const NOT_A_FILE: &str = "This path is not a regular file, so it cannot be replaced";
const NO_FILE_NAME: &str = "The path has no file name. Give the full path of a file to write.";
const COLON_NAME: &str = "The file name may not contain ':'.";
/// Read buffer used to count the characters of a file that is about to be replaced.
const COUNT_BUFFER_BYTES: usize = 64 * 1024;
/// Gives each temporary file of this process a name of its own.
static NEXT_TEMP: AtomicUsize = AtomicUsize::new(0);

/// `write_text_file`: write `content` to the file named by `path`, creating missing folders
/// inside the allowed folders first. Nothing is written when a check fails.
pub(super) fn write_call(
    arguments: &str,
    allowed_folders: &[String],
) -> Result<ToolOutput, String> {
    if allowed_folders.is_empty() {
        return Err(NO_FOLDER.into());
    }
    let args = parse_arguments(arguments)?;
    let path = match args.get("path") {
        Some(serde_json::Value::String(path)) => path.as_str(),
        _ => return Err(PATH_REQUIRED.into()),
    };
    let content = match args.get("content") {
        Some(serde_json::Value::String(content)) => content.as_str(),
        _ => return Err(CONTENT_REQUIRED.into()),
    };

    let target = resolve_for_write(path, allowed_folders)?;
    refuse_file_name(&target)?;
    if content.len() > WRITE_MAX_BYTES {
        return Err(format!(
            "The content is too large to write: {} bytes. The limit is {WRITE_MAX_BYTES} bytes. Nothing was written.",
            content.len()
        ));
    }
    let previous = existing_characters(&target)?;
    if let Some(parent) = target.parent() {
        std::fs::create_dir_all(parent)
            .map_err(|error| format!("Could not create the folder: {error}"))?;
    }
    write_atomically(&target, content.as_bytes())?;
    Ok(ToolOutput {
        content: outcome_text(&target, content.chars().count(), previous),
        truncated: false,
        attachment: None,
    })
}

/// Refuse a target with no file name, or a name with ':' in it, which Windows reads as a stream.
fn refuse_file_name(target: &Path) -> Result<(), String> {
    let Some(name) = target.file_name() else {
        return Err(NO_FILE_NAME.into());
    };
    if name.to_string_lossy().contains(':') {
        return Err(COLON_NAME.into());
    }
    Ok(())
}

/// The characters of the file that is about to be replaced: `None` when there is no file yet.
/// A folder or a file that is not a regular file is refused.
fn existing_characters(target: &Path) -> Result<Option<usize>, String> {
    match std::fs::metadata(target) {
        Err(error) if error.kind() == ErrorKind::NotFound => Ok(None),
        Err(error) => Err(format!("Could not read the file: {error}")),
        Ok(metadata) if metadata.is_dir() => Err(FOLDER_TARGET.into()),
        Ok(metadata) if !metadata.is_file() => Err(NOT_A_FILE.into()),
        Ok(_) => count_characters(target).map(Some),
    }
}

/// The characters of a file, read in chunks so a large file is never held in memory. A character
/// is a byte that is not a UTF-8 continuation byte, so this is exact for UTF-8 text.
fn count_characters(path: &Path) -> Result<usize, String> {
    let mut file =
        std::fs::File::open(path).map_err(|error| format!("Could not read the file: {error}"))?;
    let mut buffer = vec![0u8; COUNT_BUFFER_BYTES];
    let mut count = 0;
    loop {
        let read = file
            .read(&mut buffer)
            .map_err(|error| format!("Could not read the file: {error}"))?;
        if read == 0 {
            return Ok(count);
        }
        count += buffer[..read]
            .iter()
            .filter(|byte| (**byte & 0xC0) != 0x80)
            .count();
    }
}

/// Write `bytes` to a temporary file beside `target`, then rename it over `target`. The temporary
/// file is removed when either step fails.
fn write_atomically(target: &Path, bytes: &[u8]) -> Result<(), String> {
    let temp = temp_path(target);
    let result = write_temp(&temp, bytes).and_then(|()| {
        std::fs::rename(&temp, target).map_err(|error| format!("Could not save the file: {error}"))
    });
    if result.is_err() {
        let _ = std::fs::remove_file(&temp);
    }
    result
}

/// A new temporary file name in the folder of `target`, unique to this process.
fn temp_path(target: &Path) -> PathBuf {
    let counter = NEXT_TEMP.fetch_add(1, Ordering::Relaxed);
    target.with_file_name(format!(
        ".localgenie-write-{}-{counter}.tmp",
        std::process::id()
    ))
}

/// Create the temporary file with `bytes` in it and flush them to disk.
fn write_temp(temp: &Path, bytes: &[u8]) -> Result<(), String> {
    let save_error = |error: std::io::Error| format!("Could not save the file: {error}");
    let mut file = OpenOptions::new()
        .write(true)
        .create_new(true)
        .open(temp)
        .map_err(save_error)?;
    file.write_all(bytes)
        .and_then(|()| file.sync_all())
        .map_err(save_error)
}

/// The result text: `Created` for a new file, `Replaced` with the old character count otherwise.
fn outcome_text(target: &Path, written: usize, previous: Option<usize>) -> String {
    let shown = display_path(target);
    match previous {
        None => format!("Created {shown} ({written} characters)."),
        Some(was) => format!("Replaced {shown} ({written} characters, was {was} characters)."),
    }
}

#[cfg(test)]
mod tests {
    use super::write_call;
    use crate::commands::tools::limits::WRITE_MAX_BYTES;
    use crate::commands::tools::paths::display_path;
    use crate::commands::tools::test_support::{set_hidden, TempTree};
    use std::path::{Path, PathBuf};

    fn text_of(path: &Path) -> String {
        path.to_string_lossy().into_owned()
    }

    fn arguments(path: &Path, content: &str) -> String {
        serde_json::json!({ "path": path, "content": content }).to_string()
    }

    /// The canonical path of `name` inside the tree's root, as the result text shows it.
    fn shown_in(tree: &TempTree, name: &str) -> String {
        let root = std::fs::canonicalize(tree.path()).expect("canonical root");
        display_path(&root.join(name))
    }

    /// Write one call with the tree's root as the only allowed folder.
    fn write(tree: &TempTree, path: &Path, content: &str) -> Result<String, String> {
        let allowed = [text_of(tree.path())];
        write_call(&arguments(path, content), &allowed).map(|output| output.content)
    }

    /// Names of the entries directly in `folder`, sorted.
    fn names_in(folder: &Path) -> Vec<String> {
        let mut names: Vec<String> = std::fs::read_dir(folder)
            .expect("read folder")
            .map(|entry| {
                entry
                    .expect("entry")
                    .file_name()
                    .to_string_lossy()
                    .into_owned()
            })
            .collect();
        names.sort();
        names
    }

    #[test]
    fn create_writes_a_new_file_and_reports_its_characters() {
        let tree = TempTree::new("write-create");
        let target = tree.path().join("notes.txt");
        let text = write(&tree, &target, "héllo").expect("created");
        assert_eq!(
            text,
            format!("Created {} (5 characters).", shown_in(&tree, "notes.txt"))
        );
        assert_eq!(std::fs::read(&target).expect("read"), "héllo".as_bytes());
        assert_eq!(
            names_in(tree.path()),
            ["notes.txt"],
            "no temporary file is left"
        );
    }

    #[test]
    fn replace_overwrites_an_existing_file_and_reports_both_counts() {
        let tree = TempTree::new("write-replace");
        let target = tree.file("notes.txt", "ééé".as_bytes());
        let text = write(&tree, &target, "new").expect("replaced");
        assert_eq!(
            text,
            format!(
                "Replaced {} (3 characters, was 3 characters).",
                shown_in(&tree, "notes.txt")
            )
        );
        assert_eq!(std::fs::read(&target).expect("read"), b"new");
        assert_eq!(
            names_in(tree.path()),
            ["notes.txt"],
            "no temporary file is left"
        );
    }

    #[test]
    fn a_missing_subfolder_inside_the_allowed_folder_is_created() {
        let tree = TempTree::new("write-subfolder");
        let target = tree.path().join("a").join("b").join("c.md");
        let text = write(&tree, &target, "# Title").expect("created");
        assert!(text.starts_with("Created "), "{text}");
        assert_eq!(std::fs::read_to_string(&target).expect("read"), "# Title");
    }

    #[test]
    fn a_file_outside_the_allowed_folder_is_refused() {
        let tree = TempTree::new("write-outside");
        let root = tree.folder("root");
        let secret = tree.file("other/secret.txt", b"nope");
        let allowed = [text_of(&root)];
        let error = write_call(&arguments(&secret, "changed"), &allowed).unwrap_err();
        assert_eq!(
            error,
            format!(
                "The path is outside the folders the user allowed. Allowed folders: {}",
                text_of(&root)
            )
        );
        assert_eq!(std::fs::read(&secret).expect("read"), b"nope");
    }

    #[test]
    fn a_dot_dot_escape_is_refused_and_writes_nothing() {
        let tree = TempTree::new("write-dotdot");
        let root = tree.folder("root");
        tree.folder("other");
        let escape = root.join("..").join("other").join("new.txt");
        let allowed = [text_of(&root)];
        let error = write_call(&arguments(&escape, "x"), &allowed).unwrap_err();
        assert!(error.contains("'..'"), "{error}");
        assert!(!tree.path().join("other").join("new.txt").exists());
    }

    #[test]
    fn a_symlinked_folder_that_leaves_the_allowed_folder_is_refused() {
        let tree = TempTree::new("write-symlink");
        let root = tree.folder("root");
        let outside = tree.folder("other");
        let link = root.join("link");
        if !try_symlink_folder(&outside, &link) {
            return;
        }
        let allowed = [text_of(&root)];
        let error = write_call(&arguments(&link.join("new.txt"), "x"), &allowed).unwrap_err();
        assert!(error.starts_with("The path is outside"), "{error}");
        assert!(!outside.join("new.txt").exists());
    }

    #[cfg(windows)]
    #[test]
    fn a_hidden_component_is_refused_and_writes_nothing() {
        let tree = TempTree::new("write-hidden");
        let hidden = tree.folder("hidden");
        if !set_hidden(&hidden) {
            return;
        }
        let target = hidden.join("notes.txt");
        let error = write(&tree, &target, "x").unwrap_err();
        assert!(error.contains("hidden or system"), "{error}");
        assert!(!target.exists());
    }

    #[test]
    fn an_existing_directory_is_refused() {
        let tree = TempTree::new("write-dir");
        let folder = tree.folder("sub");
        let error = write(&tree, &folder, "x").unwrap_err();
        assert!(error.contains("is a folder"), "{error}");
        assert!(folder.is_dir());
    }

    #[test]
    fn content_over_the_size_limit_is_refused_and_nothing_is_written() {
        let tree = TempTree::new("write-size");
        let target = tree.path().join("big.txt");
        let content = "a".repeat(WRITE_MAX_BYTES + 1);
        let error = write(&tree, &target, &content).unwrap_err();
        assert_eq!(
            error,
            format!(
                "The content is too large to write: {} bytes. The limit is {WRITE_MAX_BYTES} bytes. Nothing was written.",
                WRITE_MAX_BYTES + 1
            )
        );
        assert!(!target.exists());
        assert_eq!(names_in(tree.path()), Vec::<String>::new());
    }

    #[test]
    fn content_at_the_size_limit_is_written() {
        let tree = TempTree::new("write-size-edge");
        let target = tree.path().join("edge.txt");
        let content = "a".repeat(WRITE_MAX_BYTES);
        let text = write(&tree, &target, &content).expect("written");
        assert!(text.starts_with("Created "), "{text}");
        assert_eq!(
            std::fs::metadata(&target).expect("metadata").len(),
            WRITE_MAX_BYTES as u64
        );
    }

    #[test]
    fn any_file_name_is_written_as_utf8_text() {
        let tree = TempTree::new("write-any-name");
        for name in [
            "run.exe",
            "LIB.DLL",
            "setup.msi",
            "notes",
            ".env",
            "data.bin",
        ] {
            let target = tree.path().join(name);
            let text = write(&tree, &target, "héllo").expect(name);
            assert!(text.starts_with("Created "), "{name}: {text}");
            assert_eq!(std::fs::read(&target).expect("read"), "héllo".as_bytes());
        }
    }

    #[test]
    fn a_target_without_a_file_name_is_refused() {
        let error = super::refuse_file_name(Path::new("/")).unwrap_err();
        assert_eq!(
            error,
            "The path has no file name. Give the full path of a file to write."
        );
    }

    #[test]
    fn a_file_name_with_a_colon_is_refused() {
        let tree = TempTree::new("write-colon");
        let target = tree.path().join("notes.exe:stream.txt");
        let error = write(&tree, &target, "x").unwrap_err();
        assert_eq!(error, "The file name may not contain ':'.");
        assert_eq!(names_in(tree.path()), Vec::<String>::new());
    }

    #[test]
    fn a_relative_path_is_refused() {
        let tree = TempTree::new("write-relative");
        let allowed = [text_of(tree.path())];
        let error = write_call(r#"{"path":"notes.txt","content":"x"}"#, &allowed).unwrap_err();
        assert_eq!(
            error,
            "The path must be a full path inside the allowed folders."
        );
    }

    #[test]
    fn no_allowed_folder_is_a_readable_failure() {
        let error = write_call(r#"{"path":"C:\\notes.txt","content":"x"}"#, &[]).unwrap_err();
        assert_eq!(error, "No folders are allowed for writing");
    }

    #[test]
    fn missing_arguments_are_readable_failures() {
        let tree = TempTree::new("write-args");
        let allowed = [text_of(tree.path())];
        let no_content = write_call(r#"{"path":"C:\\x.txt"}"#, &allowed).unwrap_err();
        assert_eq!(
            no_content,
            "The argument 'content' is required and must be a string"
        );
        let no_path = write_call(r#"{"content":"x"}"#, &allowed).unwrap_err();
        assert!(no_path.contains("'path' is required"), "{no_path}");
    }

    /// Try to create a folder symlink. Returns false when the platform refuses, so the test can skip.
    fn try_symlink_folder(target: &Path, link: &Path) -> bool {
        #[cfg(windows)]
        let made = std::os::windows::fs::symlink_dir(target, link).is_ok();
        #[cfg(not(windows))]
        let made = std::os::unix::fs::symlink(target, link).is_ok();
        made
    }

    #[test]
    fn the_shown_path_has_no_verbatim_prefix() {
        let tree = TempTree::new("write-shown");
        let target = tree.path().join("shown.txt");
        let text = write(&tree, &target, "x").expect("created");
        assert!(!text.contains(r"\\?\"), "{text}");
        assert!(PathBuf::from(&shown_in(&tree, "shown.txt")).ends_with("shown.txt"));
    }
}
