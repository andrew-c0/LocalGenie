//! Speech model files: which are on disk, where each model and its shared files go, and how a
//! pattern entry resolves to a file.

use std::path::{Path, PathBuf};

use std::borrow::Cow;

use super::engine::Companion;
use super::recipe::{Delivery, SpeechRecipe};
use super::release::REPO_DIR;

/// Fails with a request to download the model first, when it is not on disk.
pub(crate) fn require_downloaded(recipe: &SpeechRecipe, models_root: &Path) -> Result<(), String> {
    if is_downloaded(recipe, models_root) {
        Ok(())
    } else {
        Err(format!(
            "{} is not downloaded yet. Download it first.",
            recipe.name
        ))
    }
}

/// True when every file the engine reads is on disk: the model folder's entries, the companion file
/// and the shared lexicon.
pub(crate) fn is_downloaded(recipe: &SpeechRecipe, models_root: &Path) -> bool {
    folder_entries_on_disk(recipe, models_root)
        && recipe
            .shared_lexicon()
            .is_none_or(|lexicon| shared_file_path(models_root, lexicon).exists())
}

/// True when every entry in the model folder is on disk, the companion file included. A pattern
/// entry (a Hub model's) is on disk when a file matches it.
pub(crate) fn folder_entries_on_disk(recipe: &SpeechRecipe, models_root: &Path) -> bool {
    let folder = model_dir(models_root, recipe);
    recipe
        .engine
        .entries()
        .into_iter()
        .all(|entry| find_entry(&folder, entry).is_some())
}

/// The file or folder an entry names in `folder`, or None when none is there. An exact name is found
/// by its name. A pattern (it has a `*`) is matched against the file names in the folder: an int8
/// file is preferred, then the first by name.
pub(crate) fn find_entry(folder: &Path, entry: &str) -> Option<String> {
    if !entry.contains('*') {
        return folder.join(entry).exists().then(|| entry.to_string());
    }
    let mut matches: Vec<String> = std::fs::read_dir(folder)
        .ok()?
        .flatten()
        .filter(|item| item.path().is_file())
        .map(|item| item.file_name().to_string_lossy().into_owned())
        .filter(|name| glob_match(entry, name))
        .collect();
    matches.sort();
    let preferred = matches
        .iter()
        .position(|name| name.contains("int8"))
        .unwrap_or(0);
    matches.into_iter().nth(preferred)
}

/// True when `name` matches `pattern`, where each `*` stands for any run of characters, none
/// included. A pattern without `*` must equal the name.
pub(crate) fn glob_match(pattern: &str, name: &str) -> bool {
    let parts: Vec<&str> = pattern.split('*').collect();
    if parts.len() == 1 {
        return pattern == name;
    }
    let first = parts[0];
    let last = parts[parts.len() - 1];
    let Some(mut body) = name
        .strip_prefix(first)
        .and_then(|tail| tail.strip_suffix(last))
    else {
        return false;
    };
    for middle in &parts[1..parts.len() - 1] {
        match body.find(*middle) {
            Some(at) => body = &body[at + middle.len()..],
            None => return false,
        }
    }
    true
}

/// The file an engine entry resolves to in `folder`. An exact name is kept as it is: a curated model's
/// files are checked before a job runs, and a download checks its own. A pattern becomes the file it
/// matches, and fails with the role of the missing file, so a run says which file the model lacks.
pub(crate) fn resolve_file(
    folder: &Path,
    role: &str,
    entry: &str,
) -> Result<Cow<'static, str>, String> {
    if !entry.contains('*') {
        return Ok(Cow::Owned(entry.to_string()));
    }
    find_entry(folder, entry)
        .map(Cow::Owned)
        .ok_or_else(|| format!("The model has no {role} file ({entry})."))
}

/// Where a file shared by several models is kept: `<repo folder>/<file name>`.
pub(crate) fn shared_file_path(models_root: &Path, shared: Companion) -> PathBuf {
    repo_dir(models_root).join(shared.file_name)
}

/// The entries of the model folder that are not on disk, as they are named in the recipe. A download
/// reports them when an archive did not unpack the files the model needs.
pub(crate) fn missing_entries(recipe: &SpeechRecipe, models_root: &Path) -> Vec<String> {
    let folder = model_dir(models_root, recipe);
    recipe
        .engine
        .entries()
        .into_iter()
        .filter(|entry| find_entry(&folder, entry).is_none())
        .map(str::to_string)
        .collect()
}

/// True when the files of the model's main release asset are on disk: every entry except the
/// companion file's. A model without a companion has only these, so this equals `is_downloaded`.
pub(crate) fn main_files_on_disk(recipe: &SpeechRecipe, models_root: &Path) -> bool {
    let folder = model_dir(models_root, recipe);
    let companion_file = recipe.companion().map(|companion| companion.file_name);
    recipe
        .engine
        .entries()
        .into_iter()
        .filter(|entry| Some(*entry) != companion_file)
        .all(|entry| find_entry(&folder, entry).is_some())
}

/// The folder the archives and the unpacked models are kept in: `<models root>/k2-fsa--sherpa-onnx`.
pub(crate) fn repo_dir(models_root: &Path) -> PathBuf {
    models_root.join(REPO_DIR)
}

/// The folder one model unpacks to: `<repo folder>/<model folder name>`.
pub(crate) fn model_dir(models_root: &Path, recipe: &SpeechRecipe) -> PathBuf {
    repo_dir(models_root).join(recipe.folder_name())
}

/// Where the download is saved while it is fetched: the archive in the repo folder, or the single
/// file in the model's folder.
pub(crate) fn download_target(models_root: &Path, recipe: &SpeechRecipe) -> PathBuf {
    match &recipe.delivery {
        Delivery::Archive { archive_name } => repo_dir(models_root).join(archive_name.as_ref()),
        Delivery::SingleFile { file_name } => {
            model_dir(models_root, recipe).join(file_name.as_ref())
        }
    }
}
