//! The files a model download may leave behind when it is discarded: the `.part` file it was writing
//! and the files it finished. A download plans its files before it runs (`DownloadRegistry::plan`),
//! and only a planned file is ever removed. A file that was already on disk at planning time is kept,
//! so a shared file another model uses is never removed. Folders are removed only when they are empty,
//! and never the root itself, so another model's files in a shared folder stay.

use std::path::{Path, PathBuf};

use super::download::validate_file_name;

/// One file a download may write. `root` is the download area the file must stay inside (the
/// Downloads folder or the Playground models folder). `removable` is false when the file was already
/// on disk at planning time: then only its `.part` file, which this download owns, is removed.
#[derive(Debug, Clone, PartialEq, Eq)]
pub(super) struct Planned {
    pub root: PathBuf,
    pub target: PathBuf,
    pub removable: bool,
}

impl Planned {
    /// Plan `target` under `root`. None unless `target` is a bare file name inside a folder under
    /// `root`: a file directly in `root`, or `root` itself, is never planned.
    pub(super) fn new(root: &Path, target: &Path) -> Option<Self> {
        let name = target.file_name()?.to_str()?;
        let folder = target.parent()?;
        let inside = folder.starts_with(root) && folder != root;
        if !inside || validate_file_name(name).is_err() {
            return None;
        }
        Some(Self {
            root: root.to_path_buf(),
            target: target.to_path_buf(),
            removable: !target.exists(),
        })
    }
}

/// The `.part` file a transfer writes while it runs: the target's name with `.part` added.
pub(super) fn partial_of(target: &Path) -> PathBuf {
    let mut name = target.as_os_str().to_os_string();
    name.push(".part");
    PathBuf::from(name)
}

/// Remove the partial file of each planned file, the finished file when it was planned as removable,
/// and then each folder from the file's folder up to the root that is left empty. Errors are ignored:
/// a file that is already gone, or a folder that still holds something, is not a failure.
pub(super) fn remove_planned(plans: &[Planned]) {
    for plan in plans {
        let _ = std::fs::remove_file(partial_of(&plan.target));
        if plan.removable {
            let _ = std::fs::remove_file(&plan.target);
        }
        remove_empty_folders(plan.target.parent(), &plan.root);
    }
}

/// Remove `folder`, then its parents, while each is empty and lies strictly under `root`. Stops at the
/// first folder that is not empty, so it never reaches `root` or anything above it.
fn remove_empty_folders(folder: Option<&Path>, root: &Path) {
    let mut current = folder;
    while let Some(dir) = current {
        if dir == root || !dir.starts_with(root) || std::fs::remove_dir(dir).is_err() {
            break;
        }
        current = dir.parent();
    }
}
