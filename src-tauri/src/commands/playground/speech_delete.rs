//! Deletes a speech model's folder, its archive and its partial download. The shared lexicon of
//! Piper, Matcha and Kitten goes too, unless another downloaded speech model still reads it. Every
//! path is checked to be inside the models folder before anything is removed, and the walk runs on
//! a blocking thread.

use std::path::{Path, PathBuf};

use super::model_delete::{partial_path, ModelDeletion};
use super::paths;
use super::speech_catalog::{self, Companion, SpeechRecipe};

/// Delete the files of `recipe` under `models_root` and return the bytes freed. Nothing is removed
/// when any path is outside `models_root`.
/// Deletes the model's files. `others` is every speech model, curated and Hub, so a shared lexicon
/// another downloaded model reads is kept.
pub(super) async fn delete_speech_model_files(
    models_root: &Path,
    recipe: &SpeechRecipe,
    others: Vec<SpeechRecipe>,
) -> Result<ModelDeletion, String> {
    let root: PathBuf = models_root.to_path_buf();
    let recipe = recipe.clone();
    tokio::task::spawn_blocking(move || delete_files(&root, &recipe, &others))
        .await
        .map_err(|e| format!("Deleting the model stopped: {e}"))?
}

fn delete_files(
    models_root: &Path,
    recipe: &SpeechRecipe,
    others: &[SpeechRecipe],
) -> Result<ModelDeletion, String> {
    let archive = speech_catalog::download_target(models_root, recipe);
    let partial = partial_path(&archive);
    let folder = speech_catalog::model_dir(models_root, recipe);

    let mut freed_bytes = 0;
    for file in [archive, partial] {
        freed_bytes += remove_file_if_present(&file, models_root)?;
    }
    if folder.exists() {
        let inside = paths::contained_path(&folder, models_root)?;
        freed_bytes += tree_bytes(&inside);
        std::fs::remove_dir_all(&inside)
            .map_err(|e| format!("Failed to delete {}: {e}", folder.display()))?;
    }
    let unneeded_lexicon = recipe
        .shared_lexicon()
        .filter(|lexicon| !lexicon_needed_by_others(recipe, *lexicon, models_root, others));
    if let Some(lexicon) = unneeded_lexicon {
        let file = speech_catalog::shared_file_path(models_root, lexicon);
        for path in [partial_path(&file), file] {
            freed_bytes += remove_file_if_present(&path, models_root)?;
        }
    }
    Ok(ModelDeletion { freed_bytes })
}

/// True when another downloaded speech model reads the same shared lexicon, which must then be kept.
fn lexicon_needed_by_others(
    recipe: &SpeechRecipe,
    lexicon: Companion,
    models_root: &Path,
    others: &[SpeechRecipe],
) -> bool {
    others.iter().any(|other| {
        other.id != recipe.id
            && other.shared_lexicon() == Some(lexicon)
            && speech_catalog::is_downloaded(other, models_root)
    })
}

/// Remove `file` when it is there, after checking it is inside `models_root`. Returns the bytes
/// removed, 0 when there was no file.
fn remove_file_if_present(file: &Path, models_root: &Path) -> Result<u64, String> {
    if !file.is_file() {
        return Ok(0);
    }
    let inside = paths::contained_path(file, models_root)?;
    let bytes = std::fs::metadata(&inside)
        .map_err(|e| format!("Cannot read {}: {e}", file.display()))?
        .len();
    std::fs::remove_file(&inside)
        .map_err(|e| format!("Failed to delete {}: {e}", file.display()))?;
    Ok(bytes)
}

/// The bytes of every file under `path`. Files that cannot be read count as 0.
fn tree_bytes(path: &Path) -> u64 {
    let Ok(entries) = std::fs::read_dir(path) else {
        return 0;
    };
    entries
        .flatten()
        .map(|entry| {
            let entry_path = entry.path();
            if entry_path.is_dir() {
                tree_bytes(&entry_path)
            } else {
                entry.metadata().map(|meta| meta.len()).unwrap_or(0)
            }
        })
        .sum()
}

#[cfg(test)]
mod tests {
    use super::super::speech_hub;
    use super::super::test_support::Scratch;
    use super::*;

    /// Every curated speech model, the list a delete checks the shared lexicon against.
    fn curated() -> Vec<SpeechRecipe> {
        speech_catalog::all_recipes().cloned().collect()
    }

    /// Write every entry of `recipe` with the same ten bytes, as a finished unpack would.
    fn write_model(recipe: &SpeechRecipe, models_root: &Path) {
        let folder = speech_catalog::model_dir(models_root, recipe);
        std::fs::create_dir_all(&folder).expect("folder");
        for entry in recipe.engine.entries() {
            std::fs::write(folder.join(entry), b"0123456789").expect("entry");
        }
    }

    #[tokio::test]
    async fn deleting_a_model_frees_its_folder_archive_and_partial() {
        let scratch = Scratch::new("speech-delete");
        let root = scratch.path().join("playground-models");
        let recipe = speech_catalog::find_recipe("whisper-tiny-en").expect("recipe");
        write_model(recipe, &root);
        let archive = speech_catalog::download_target(&root, recipe);
        std::fs::write(&archive, b"0123456789").expect("archive");
        std::fs::write(partial_path(&archive), b"01234").expect("partial");
        let other = speech_catalog::find_recipe("moonshine-base-en").expect("other");
        write_model(other, &root);

        let deletion = delete_speech_model_files(&root, recipe, curated())
            .await
            .expect("delete");

        // Three model files of 10 bytes, the archive of 10 bytes, and the partial of 5 bytes.
        assert_eq!(deletion.freed_bytes, 45);
        assert!(!speech_catalog::model_dir(&root, recipe).exists());
        assert!(!archive.exists());
        assert!(!partial_path(&archive).exists());
        assert!(
            speech_catalog::is_downloaded(other, &root),
            "another speech model is kept"
        );
    }

    #[tokio::test]
    async fn the_shared_lexicon_stays_while_a_hub_model_needs_it() {
        let scratch = Scratch::new("speech-delete-hub-lexicon");
        let root = scratch.path().join("playground-models");
        let kitten = speech_catalog::find_recipe("kitten-nano-en-v0-2-fp16").expect("kitten");
        let lexicon = kitten.shared_lexicon().expect("lexicon");
        write_model(kitten, &root);
        let hub = speech_hub::recipe_for_asset("kitten-nano-en-v0_8-int8.tar.bz2", 1).expect("hub");
        let folder = speech_catalog::model_dir(&root, &hub);
        std::fs::create_dir_all(&folder).expect("hub folder");
        for file in ["model.int8.onnx", "voices.bin", "tokens.txt"] {
            std::fs::write(folder.join(file), b"0123456789").expect("hub file");
        }
        std::fs::create_dir_all(speech_catalog::repo_dir(&root)).expect("repo");
        let shared = speech_catalog::shared_file_path(&root, lexicon);
        std::fs::write(&shared, b"0123456789").expect("lexicon file");
        let mut others = curated();
        others.push(hub);

        let deletion = delete_speech_model_files(&root, kitten, others)
            .await
            .expect("delete kitten");
        assert_eq!(deletion.freed_bytes, 30, "three Kitten files, lexicon kept");
        assert!(
            shared.is_file(),
            "the hub Kitten model still reads the lexicon"
        );
    }

    #[tokio::test]
    async fn the_shared_lexicon_stays_while_another_model_needs_it() {
        let scratch = Scratch::new("speech-delete-lexicon");
        let root = scratch.path().join("playground-models");
        let kitten = speech_catalog::find_recipe("kitten-nano-en-v0-2-fp16").expect("kitten");
        let piper = speech_catalog::find_recipe("piper-glados").expect("piper");
        let lexicon = kitten.shared_lexicon().expect("lexicon");
        write_model(kitten, &root);
        write_model(piper, &root);
        std::fs::create_dir_all(speech_catalog::repo_dir(&root)).expect("repo");
        let shared = speech_catalog::shared_file_path(&root, lexicon);
        std::fs::write(&shared, b"0123456789").expect("lexicon file");

        let first = delete_speech_model_files(&root, kitten, curated())
            .await
            .expect("delete kitten");
        assert_eq!(first.freed_bytes, 30, "three Kitten files, lexicon kept");
        assert!(shared.is_file(), "Piper still reads the lexicon");

        let second = delete_speech_model_files(&root, piper, curated())
            .await
            .expect("delete piper");
        assert_eq!(second.freed_bytes, 30, "two Piper files and the lexicon");
        assert!(!shared.exists(), "no model reads the lexicon any more");
    }

    #[tokio::test]
    async fn a_model_with_nothing_on_disk_frees_nothing() {
        let scratch = Scratch::new("speech-delete-nothing");
        let recipe = speech_catalog::find_recipe("kokoro-int8-multi-v1").expect("recipe");
        let deletion = delete_speech_model_files(&scratch.path().join("models"), recipe, curated())
            .await
            .expect("delete");
        assert_eq!(deletion, ModelDeletion { freed_bytes: 0 });
    }

    #[test]
    fn tree_bytes_adds_up_nested_files() {
        let scratch = Scratch::new("speech-tree");
        let nested = scratch.path().join("dict").join("pos");
        std::fs::create_dir_all(&nested).expect("dirs");
        std::fs::write(scratch.path().join("a.txt"), b"123").expect("a");
        std::fs::write(nested.join("b.txt"), b"4567").expect("b");
        assert_eq!(tree_bytes(scratch.path()), 7);
        assert_eq!(tree_bytes(&scratch.path().join("missing")), 0);
    }
}
