//! The sherpa-onnx release assets the user added as Playground models: speech to text, text to speech
//! and audio to audio. LocalGenie remembers which assets were added, so an installed model stays listed,
//! and runnable, across restarts and offline. A remembered asset becomes a recipe here: its files are
//! found by pattern after the download is unpacked (see `resolve` on the engines), and its folder is
//! named after the asset. A curated asset is never stored; its curated recipe already lists it.

use std::borrow::Cow;

use sea_orm::sea_query::OnConflict;
use sea_orm::{DatabaseConnection, EntityTrait, QueryOrder, Set};

use super::audio_catalog::{DenoiseEngine, SeparateEngine};
use super::model_links::ModelLinks;
use super::speech_catalog::{
    self, Delivery, Engine, SpeechRecipe, SttEngine, TtsEngine, HUB_ID_PREFIX, LEXICON_EN_US,
    VOCOS_22KHZ,
};
use super::speech_hub_classify::{self, HubFamily, HubKind, ARCHIVE_ENDING, ONNX_ENDING};
use crate::commands::database::now_millis;
use crate::commands::download::validate_file_name;
use crate::entities::speech_hub_model;

/// What a Hub model says about itself on the list. It is not tested, so it says so.
pub(super) const HUB_DESCRIPTION: &str =
    "Added from the sherpa-onnx releases. Not tested in LocalGenie.";
/// The licence line of a Hub model: its licence is on the model page.
const HUB_LICENSE: &str = "See model page";
/// The one speaker a Hub text to speech model offers. Its speaker count is not read from the files.
const HUB_SPEAKERS: &[(u32, &str)] = &[(0, "Default")];
/// The longest asset name a Hub model accepts, the ending included.
const MAX_ASSET_NAME_LEN: usize = 200;
/// The endings a remembered asset may have, tried in turn when its id is resolved.
const ASSET_ENDINGS: [&str; 2] = [ARCHIVE_ENDING, ONNX_ENDING];

/// The id of the model an asset is listed under: the curated id when a curated recipe uses the asset,
/// else `hub:<asset name without its ending>`.
pub(super) fn model_id_for_asset(asset_name: &str) -> String {
    speech_catalog::all_recipes()
        .find(|recipe| recipe.asset_name() == asset_name)
        .map(|recipe| recipe.id.to_string())
        .unwrap_or_else(|| format!("{HUB_ID_PREFIX}{}", stem_of(asset_name)))
}

/// The asset name without its `.tar.bz2` or `.onnx` ending.
fn stem_of(asset_name: &str) -> &str {
    ASSET_ENDINGS
        .iter()
        .find_map(|ending| asset_name.strip_suffix(ending))
        .unwrap_or(asset_name)
}

/// Checks that `asset_name` is a plain release asset name: a `.tar.bz2` or `.onnx` file of letters,
/// digits, `-`, `_` and `.`, with a name before the ending and no leading dot. Anything that could be a
/// path is refused.
pub(super) fn validate_asset_name(asset_name: &str) -> Result<(), String> {
    let refused = || format!("{asset_name} is not a sherpa-onnx speech model asset.");
    let stem = ASSET_ENDINGS
        .iter()
        .find_map(|ending| asset_name.strip_suffix(ending))
        .ok_or_else(refused)?;
    let plain = !stem.is_empty()
        && asset_name.len() <= MAX_ASSET_NAME_LEN
        && !stem.starts_with('.')
        && stem
            .chars()
            .all(|c| c.is_ascii_alphanumeric() || matches!(c, '-' | '_' | '.'));
    if !plain {
        return Err(refused());
    }
    validate_file_name(asset_name).map_err(|_| refused())
}

/// The recipe of a Hub model built from `asset_name`, or the reason the asset cannot run. A Hub
/// model's file names are not listed here: each engine pattern is resolved after the download.
pub(super) fn recipe_for_asset(asset_name: &str, size_bytes: u64) -> Result<SpeechRecipe, String> {
    let family = speech_hub_classify::classify(asset_name)
        .map_err(|reason| format!("{asset_name} cannot run in the Playground: {reason}."))?;
    let asset = Cow::Owned(asset_name.to_string());
    let delivery = if asset_name.ends_with(ONNX_ENDING) {
        Delivery::SingleFile { file_name: asset }
    } else {
        Delivery::Archive {
            archive_name: asset,
        }
    };
    let release_tag = family.release_tag();
    let speakers = match family.kind() {
        speech_catalog::SpeechKind::Tts => HUB_SPEAKERS,
        _ => &[],
    };
    Ok(SpeechRecipe {
        id: Cow::Owned(format!("{HUB_ID_PREFIX}{}", stem_of(asset_name))),
        name: Cow::Owned(speech_hub_classify::display_name(asset_name)),
        description: HUB_DESCRIPTION,
        license: HUB_LICENSE,
        license_url: speech_catalog::release_page(release_tag),
        delivery,
        release_tag,
        size_bytes,
        languages: &[],
        engine: engine_for(family, asset_name),
        speakers,
        links: ModelLinks {
            card_repo: None,
            source_url: speech_catalog::release_page(release_tag),
            docs_url: None,
        },
    })
}

/// The engine of a family with the file patterns it reads. Each pattern is matched against the
/// unpacked folder (or, for a single file, the file's own name); an int8 file wins when several match.
fn engine_for(family: HubFamily, asset_name: &str) -> Engine {
    match family {
        HubFamily::Whisper => Engine::Stt(SttEngine::Whisper {
            encoder: Cow::Borrowed("*-encoder*.onnx"),
            decoder: Cow::Borrowed("*-decoder*.onnx"),
            tokens: Cow::Borrowed("*-tokens.txt"),
        }),
        HubFamily::Moonshine => Engine::Stt(SttEngine::Moonshine {
            encoder: Cow::Borrowed("encoder_model*"),
            merged_decoder: Cow::Borrowed("decoder_model_merged*"),
            tokens: Cow::Borrowed("*tokens.txt"),
        }),
        HubFamily::SenseVoice => Engine::Stt(SttEngine::SenseVoice {
            model: Cow::Borrowed("model*.onnx"),
            tokens: Cow::Borrowed("*tokens.txt"),
        }),
        HubFamily::NemoTransducer => Engine::Stt(SttEngine::NemoTransducer {
            encoder: Cow::Borrowed("encoder*.onnx"),
            decoder: Cow::Borrowed("decoder*.onnx"),
            joiner: Cow::Borrowed("joiner*.onnx"),
            tokens: Cow::Borrowed("*tokens.txt"),
        }),
        HubFamily::Vits => Engine::Tts(TtsEngine::Vits {
            model: Cow::Borrowed("*.onnx"),
            tokens: Cow::Borrowed("*tokens.txt"),
            lexicon: LEXICON_EN_US,
        }),
        HubFamily::Kitten => Engine::Tts(TtsEngine::Kitten {
            model: Cow::Borrowed("model*.onnx"),
            voices: Cow::Borrowed("voices*.bin"),
            tokens: Cow::Borrowed("*tokens.txt"),
            lexicon: LEXICON_EN_US,
        }),
        HubFamily::Kokoro => Engine::Tts(TtsEngine::Kokoro {
            model: Cow::Borrowed("model*.onnx"),
            voices: Cow::Borrowed("voices*.bin"),
            tokens: Cow::Borrowed("*tokens.txt"),
            lexicon: Cow::Borrowed("lexicon-us*.txt"),
            dict_dir: Cow::Borrowed("dict"),
        }),
        HubFamily::Supertonic => Engine::Tts(TtsEngine::Supertonic {
            duration_predictor: Cow::Borrowed("duration_predictor*.onnx"),
            text_encoder: Cow::Borrowed("text_encoder*.onnx"),
            vector_estimator: Cow::Borrowed("vector_estimator*.onnx"),
            vocoder: Cow::Borrowed("vocoder*.onnx"),
            tts_json: Cow::Borrowed("tts.json"),
            unicode_indexer: Cow::Borrowed("unicode_indexer*.bin"),
            voice_style: Cow::Borrowed("voice*.bin"),
            language: "en",
        }),
        HubFamily::Matcha => Engine::Tts(TtsEngine::Matcha {
            acoustic_model: Cow::Borrowed("model-steps*.onnx"),
            vocoder: VOCOS_22KHZ,
            tokens: Cow::Borrowed("*tokens.txt"),
            lexicon: LEXICON_EN_US,
        }),
        HubFamily::PocketTts => Engine::Tts(TtsEngine::PocketTts {
            lm_flow: Cow::Borrowed("lm_flow*.onnx"),
            lm_main: Cow::Borrowed("lm_main*.onnx"),
            encoder: Cow::Borrowed("encoder*.onnx"),
            decoder: Cow::Borrowed("decoder*.onnx"),
            text_conditioner: Cow::Borrowed("text_conditioner*.onnx"),
            vocab_json: Cow::Borrowed("vocab.json"),
            token_scores_json: Cow::Borrowed("token_scores.json"),
        }),
        HubFamily::Gtcrn => Engine::Denoise(DenoiseEngine::Gtcrn {
            model: Cow::Owned(asset_name.to_string()),
        }),
        HubFamily::DpdfNet => Engine::Denoise(DenoiseEngine::DpdfNet {
            model: Cow::Owned(asset_name.to_string()),
        }),
        HubFamily::Spleeter => Engine::Separate(SeparateEngine::Spleeter {
            vocals: Cow::Borrowed("vocals*.onnx"),
            accompaniment: Cow::Borrowed("accompaniment*.onnx"),
        }),
    }
}

/// Remembers `asset_name` as a model of `kind` and returns its model id. An asset already remembered is
/// left as it is. A curated asset is accepted and stores nothing. An asset that cannot run, or that is
/// not a model of `kind`, is refused.
pub(super) async fn add(
    db: &DatabaseConnection,
    asset_name: &str,
    size_bytes: u64,
    kind: HubKind,
) -> Result<String, String> {
    validate_asset_name(asset_name)?;
    let family = speech_hub_classify::classify(asset_name)
        .map_err(|reason| format!("{asset_name} cannot run in the Playground: {reason}."))?;
    if !kind.accepts(family.kind()) {
        return Err(format!(
            "{asset_name} is not a {} model, so it cannot be added here.",
            kind.noun()
        ));
    }
    let model_id = model_id_for_asset(asset_name);
    if !model_id.starts_with(HUB_ID_PREFIX) {
        return Ok(model_id);
    }
    let size_bytes =
        i64::try_from(size_bytes).map_err(|_| format!("{asset_name} is too large to add."))?;
    speech_hub_model::Entity::insert(speech_hub_model::ActiveModel {
        asset_name: Set(asset_name.to_string()),
        size_bytes: Set(size_bytes),
        added_at: Set(now_millis()),
    })
    .on_conflict(
        OnConflict::column(speech_hub_model::Column::AssetName)
            .do_nothing()
            .to_owned(),
    )
    .exec_without_returning(db)
    .await
    .map_err(|e| e.to_string())?;
    Ok(model_id)
}

/// Every speech model: the curated ones, then the remembered Hub models in the order they were added.
pub(super) async fn all_recipes(db: &DatabaseConnection) -> Result<Vec<SpeechRecipe>, String> {
    let mut recipes: Vec<SpeechRecipe> = speech_catalog::all_recipes().cloned().collect();
    for row in remembered(db).await? {
        // A row was added only for an asset that runs, so a refusal here is not expected.
        if let Ok(recipe) = recipe_for_asset(&row.asset_name, stored_size(row.size_bytes)) {
            recipes.push(recipe);
        }
    }
    Ok(recipes)
}

/// The speech model `model_id` names: a curated recipe, or a remembered Hub model. Any other id is an
/// error.
pub(super) async fn resolve(
    db: &DatabaseConnection,
    model_id: &str,
) -> Result<SpeechRecipe, String> {
    let Some(stem) = model_id.strip_prefix(HUB_ID_PREFIX) else {
        return speech_catalog::find_recipe(model_id).cloned();
    };
    let unknown = || format!("Unknown speech model: {model_id}");
    for ending in ASSET_ENDINGS {
        let asset_name = format!("{stem}{ending}");
        if validate_asset_name(&asset_name).is_err() {
            continue;
        }
        if let Some(row) = remembered_row(db, &asset_name).await? {
            return recipe_for_asset(&asset_name, stored_size(row.size_bytes));
        }
    }
    Err(unknown())
}

/// Forgets a remembered asset. Nothing happens when it is not remembered.
pub(super) async fn forget(db: &DatabaseConnection, asset_name: &str) -> Result<(), String> {
    speech_hub_model::Entity::delete_by_id(asset_name.to_string())
        .exec(db)
        .await
        .map(|_| ())
        .map_err(|e| e.to_string())
}

/// The remembered row of `asset_name`, when there is one.
async fn remembered_row(
    db: &DatabaseConnection,
    asset_name: &str,
) -> Result<Option<speech_hub_model::Model>, String> {
    speech_hub_model::Entity::find_by_id(asset_name.to_string())
        .one(db)
        .await
        .map_err(|e| e.to_string())
}

/// The remembered rows, in the order they were added.
async fn remembered(db: &DatabaseConnection) -> Result<Vec<speech_hub_model::Model>, String> {
    speech_hub_model::Entity::find()
        .order_by_asc(speech_hub_model::Column::AddedAt)
        .order_by_asc(speech_hub_model::Column::AssetName)
        .all(db)
        .await
        .map_err(|e| e.to_string())
}

/// A stored size as the recipe holds it: never negative, so 0 for a value that is.
fn stored_size(size_bytes: i64) -> u64 {
    u64::try_from(size_bytes).unwrap_or(0)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::commands::database::{init_database, test_support::TempDb};
    use crate::commands::playground::speech_args::VoiceChoice;
    use crate::commands::playground::speech_catalog::{describe, find_recipe};
    use crate::commands::playground::test_support::Scratch;
    use crate::commands::playground::{audio_args, speech_args};
    use std::path::Path;

    async fn open(name: &str) -> (TempDb, DatabaseConnection) {
        let tmp = TempDb::new(name);
        let db = init_database(&tmp.url()).await.expect("migrations apply");
        (tmp, db)
    }

    const TINY: &str = "sherpa-onnx-whisper-tiny.tar.bz2";
    const TINY_EN_CURATED: &str = "sherpa-onnx-whisper-tiny.en.tar.bz2";
    const PIPER: &str = "vits-piper-en_US-amy-low.tar.bz2";
    const GTCRN: &str = "gtcrn_simple.onnx";
    const UNKNOWN_DENOISER: &str = "dpdfnet3_custom.onnx";

    #[test]
    fn a_curated_asset_keeps_its_curated_id_and_others_get_a_hub_id() {
        assert_eq!(model_id_for_asset(TINY_EN_CURATED), "whisper-tiny-en");
        assert_eq!(model_id_for_asset(TINY), "hub:sherpa-onnx-whisper-tiny");
        assert_eq!(model_id_for_asset("gtcrn_simple.onnx"), "gtcrn-simple");
        assert_eq!(model_id_for_asset(UNKNOWN_DENOISER), "hub:dpdfnet3_custom");
    }

    #[test]
    fn a_plain_archive_or_model_file_name_is_accepted_and_a_path_or_other_name_is_refused() {
        for name in [
            TINY,
            "a.tar.bz2",
            "sherpa-onnx-nemo-parakeet-tdt-0.6b-v3-int8.tar.bz2",
            GTCRN,
            UNKNOWN_DENOISER,
        ] {
            assert!(validate_asset_name(name).is_ok(), "{name}");
        }
        for name in [
            "",
            ".tar.bz2",
            ".onnx",
            "../evil.tar.bz2",
            "../evil.onnx",
            "sub/dir.tar.bz2",
            "sub\\dir.onnx",
            ".hidden.tar.bz2",
            "a b.tar.bz2",
            "a%20b.tar.bz2",
            "a:b.tar.bz2",
            "a.zip",
            "a.tar.bz2.exe",
            "a.txt",
            "hub:a.tar.bz2",
        ] {
            assert!(validate_asset_name(name).is_err(), "{name} is accepted");
        }
        let long = format!("{}.tar.bz2", "a".repeat(MAX_ASSET_NAME_LEN));
        assert!(validate_asset_name(&long).is_err());
    }

    #[test]
    fn a_hub_recipe_has_its_folder_name_and_no_colon_in_its_path() {
        let recipe = recipe_for_asset(TINY, 42).expect("recipe");
        assert_eq!(recipe.id, "hub:sherpa-onnx-whisper-tiny");
        assert_eq!(recipe.folder_name(), "sherpa-onnx-whisper-tiny");
        assert_eq!(recipe.asset_name(), TINY);
        assert_eq!(recipe.size_bytes, 42);
        assert!(recipe.is_hub());
        assert!(!recipe.tested());
        assert_eq!(recipe.description, HUB_DESCRIPTION);
        assert_eq!(recipe.license, "See model page");
        assert_eq!(recipe.release_tag, "asr-models");
    }

    #[test]
    fn a_single_model_file_is_delivered_under_its_own_name() {
        let recipe = recipe_for_asset(UNKNOWN_DENOISER, 7).expect("recipe");
        assert_eq!(
            recipe.delivery,
            Delivery::SingleFile {
                file_name: Cow::Owned(UNKNOWN_DENOISER.to_string())
            }
        );
        assert_eq!(recipe.folder_name(), "dpdfnet3_custom");
        assert_eq!(recipe.kind(), speech_catalog::SpeechKind::Denoise);
        assert_eq!(recipe.release_tag, "speech-enhancement-models");
        assert_eq!(recipe.engine.entries(), vec![UNKNOWN_DENOISER]);
    }

    #[test]
    fn a_hub_text_to_speech_model_offers_one_default_speaker() {
        let recipe = recipe_for_asset(PIPER, 1).expect("recipe");
        assert_eq!(recipe.kind(), speech_catalog::SpeechKind::Tts);
        let voices = recipe.voices();
        assert_eq!(voices.len(), 1);
        assert_eq!(voices[0].id, 0);
        assert_eq!(voices[0].name, "Default");
        assert!(recipe.voice(0).is_some());
        assert!(recipe.voice(1).is_none());
    }

    #[test]
    fn a_hub_kitten_model_offers_one_default_speaker_too() {
        let recipe = recipe_for_asset("kitten-nano-en-v0_8-int8.tar.bz2", 1).expect("recipe");
        assert_eq!(recipe.voices().len(), 1);
        assert_eq!(recipe.voices()[0].name, "Default");
    }

    #[test]
    fn an_unsupported_asset_has_no_recipe() {
        let error =
            recipe_for_asset("sherpa-onnx-streaming-zipformer-en.tar.bz2", 1).expect_err("refused");
        assert!(
            error.contains("Streaming models are not supported"),
            "{error}"
        );
    }

    #[test]
    fn a_hub_model_is_listed_with_its_untested_fields() {
        let recipe = recipe_for_asset(TINY, 42).expect("recipe");
        let listing = describe(&recipe, Path::new("C:/models"));
        let json = serde_json::to_value(&listing).expect("json");
        assert_eq!(json["id"], "hub:sherpa-onnx-whisper-tiny");
        assert_eq!(json["tested"], false);
        assert_eq!(json["assetName"], TINY);
        assert_eq!(json["description"], HUB_DESCRIPTION);
        assert_eq!(json["license"], "See model page");
        assert_eq!(json["sizeBytes"], 42);
        assert_eq!(json["downloaded"], false);
    }

    #[test]
    fn a_curated_model_is_listed_as_tested_with_its_asset() {
        let recipe = find_recipe("whisper-tiny-en").expect("curated");
        let listing = describe(recipe, Path::new("C:/models"));
        let json = serde_json::to_value(&listing).expect("json");
        assert_eq!(json["id"], "whisper-tiny-en");
        assert_eq!(json["tested"], true);
        assert_eq!(json["assetName"], TINY_EN_CURATED);
    }

    #[test]
    fn a_family_pattern_finds_the_int8_file_and_names_a_missing_one() {
        let scratch = std::env::temp_dir().join(format!(
            "localgenie-speech-hub-resolve-{}",
            std::process::id()
        ));
        let _ = std::fs::remove_dir_all(&scratch);
        std::fs::create_dir_all(&scratch).expect("folder");
        for file in [
            "tiny-encoder.onnx",
            "tiny-encoder.int8.onnx",
            "tiny-decoder.int8.onnx",
            "tiny-tokens.txt",
        ] {
            std::fs::write(scratch.join(file), b"x").expect("file");
        }
        let Engine::Stt(engine) = recipe_for_asset(TINY, 1).expect("recipe").engine else {
            panic!("speech to text");
        };
        let resolved = engine.resolve(&scratch).expect("resolves");
        let names: Vec<&str> = resolved.file_names();
        assert_eq!(
            names,
            [
                "tiny-encoder.int8.onnx",
                "tiny-decoder.int8.onnx",
                "tiny-tokens.txt"
            ]
        );
        std::fs::remove_file(scratch.join("tiny-tokens.txt")).expect("remove");
        let error = engine.resolve(&scratch).expect_err("tokens missing");
        assert!(error.contains("tokens"), "{error}");
        let _ = std::fs::remove_dir_all(&scratch);
    }

    /// Writes `files` into the model folder of `recipe`, as a finished unpack would, and returns it.
    fn write_files(recipe: &SpeechRecipe, root: &Path, files: &[&str]) -> std::path::PathBuf {
        let folder = speech_catalog::model_dir(root, recipe);
        std::fs::create_dir_all(&folder).expect("folder");
        for file in files {
            std::fs::write(folder.join(file), b"x").expect("file");
        }
        folder
    }

    #[test]
    fn a_hub_piper_model_names_its_files_and_runs_with_the_shared_lexicon() {
        let scratch = Scratch::new("speech-hub-piper");
        let root = scratch.path().join("models");
        let recipe = recipe_for_asset(PIPER, 1).expect("recipe");
        let folder = write_files(
            &recipe,
            &root,
            &[
                "en_US-amy-low.onnx",
                "en_US-amy-low.onnx.json",
                "tokens.txt",
            ],
        );
        assert!(
            !speech_catalog::is_downloaded(&recipe, &root),
            "the shared lexicon is missing"
        );
        let shared = speech_catalog::shared_file_path(&root, LEXICON_EN_US);
        std::fs::create_dir_all(speech_catalog::repo_dir(&root)).expect("repo");
        std::fs::write(&shared, b"x").expect("lexicon");
        assert!(speech_catalog::is_downloaded(&recipe, &root));

        let Engine::Tts(engine) = recipe.engine.resolve(&folder).expect("resolves") else {
            panic!("text to speech");
        };
        let output = scratch.path().join("out.wav");
        let args = speech_args::synthesize_args(
            engine,
            &folder,
            &speech_catalog::repo_dir(&root),
            "Hello.",
            VoiceChoice::Speaker {
                voice_id: 0,
                speed: 1.0,
            },
            &output,
        )
        .expect("arguments");
        assert!(args.contains(&format!(
            "--vits-model={}",
            folder.join("en_US-amy-low.onnx").display()
        )));
        assert!(args.contains(&format!(
            "--vits-tokens={}",
            folder.join("tokens.txt").display()
        )));
        assert!(args.contains(&format!("--vits-lexicon={}", shared.display())));
        assert!(args.contains(&"--sid=0".to_string()));
    }

    #[test]
    fn a_hub_kokoro_model_needs_its_dictionary_folder_and_takes_the_int8_model() {
        let scratch = Scratch::new("speech-hub-kokoro");
        let root = scratch.path().join("models");
        let recipe = recipe_for_asset("kokoro-multi-lang-v1_0.tar.bz2", 1).expect("recipe");
        let folder = write_files(
            &recipe,
            &root,
            &[
                "model.int8.onnx",
                "model.onnx",
                "voices.bin",
                "tokens.txt",
                "lexicon-us-en.txt",
            ],
        );
        assert!(
            !speech_catalog::is_downloaded(&recipe, &root),
            "the dictionary folder is missing"
        );
        std::fs::create_dir_all(folder.join("dict")).expect("dict");
        assert!(speech_catalog::is_downloaded(&recipe, &root));

        let Engine::Tts(engine) = recipe.engine.resolve(&folder).expect("resolves") else {
            panic!("text to speech");
        };
        let TtsEngine::Kokoro { model, .. } = engine else {
            panic!("kokoro");
        };
        assert_eq!(model, "model.int8.onnx");
    }

    #[test]
    fn a_hub_separator_names_its_two_files_by_pattern() {
        let scratch = Scratch::new("speech-hub-spleeter");
        let root = scratch.path().join("models");
        let recipe = recipe_for_asset("sherpa-onnx-spleeter-2stems.tar.bz2", 1).expect("recipe");
        let folder = write_files(&recipe, &root, &["vocals.onnx", "accompaniment.onnx"]);
        assert!(speech_catalog::is_downloaded(&recipe, &root));

        let Engine::Separate(engine) = recipe.engine.resolve(&folder).expect("resolves") else {
            panic!("separation");
        };
        let args = audio_args::separate_args(
            engine,
            &folder,
            Path::new("in.wav"),
            Path::new("voice.wav"),
            Path::new("music.wav"),
        );
        assert!(args.contains(&format!(
            "--spleeter-vocals={}",
            folder.join("vocals.onnx").display()
        )));
        assert!(args.contains(&format!(
            "--spleeter-accompaniment={}",
            folder.join("accompaniment.onnx").display()
        )));
    }

    #[test]
    fn a_hub_kitten_model_offers_its_default_speaker_to_synthesis() {
        let recipe = recipe_for_asset("kitten-nano-en-v0_8-int8.tar.bz2", 1).expect("recipe");
        assert!(recipe.voice(0).is_some());
        assert!(recipe.voice(3).is_none());
    }

    #[tokio::test]
    async fn adding_an_asset_twice_stores_one_row() {
        let (_tmp, db) = open("speech-hub-add-twice").await;
        assert_eq!(
            add(&db, TINY, 42, HubKind::Stt).await.expect("add"),
            "hub:sherpa-onnx-whisper-tiny"
        );
        assert_eq!(
            add(&db, TINY, 42, HubKind::Stt).await.expect("again"),
            "hub:sherpa-onnx-whisper-tiny"
        );
        assert_eq!(remembered(&db).await.expect("rows").len(), 1);
    }

    #[tokio::test]
    async fn a_curated_asset_is_accepted_and_stores_nothing() {
        let (_tmp, db) = open("speech-hub-curated").await;
        assert_eq!(
            add(&db, TINY_EN_CURATED, 1, HubKind::Stt)
                .await
                .expect("accepted"),
            "whisper-tiny-en"
        );
        assert!(remembered(&db).await.expect("rows").is_empty());
    }

    #[tokio::test]
    async fn an_unsupported_or_bad_asset_is_refused_and_stores_nothing() {
        let (_tmp, db) = open("speech-hub-refused").await;
        assert!(add(
            &db,
            "sherpa-onnx-streaming-zipformer-en.tar.bz2",
            1,
            HubKind::Stt
        )
        .await
        .is_err());
        assert!(add(&db, "../etc.tar.bz2", 1, HubKind::Stt).await.is_err());
        assert!(add(&db, TINY, u64::MAX, HubKind::Stt).await.is_err());
        assert!(remembered(&db).await.expect("rows").is_empty());
    }

    #[tokio::test]
    async fn an_asset_of_another_kind_is_refused_for_this_list() {
        let (_tmp, db) = open("speech-hub-kind").await;
        assert!(add(&db, PIPER, 1, HubKind::Stt).await.is_err());
        assert!(add(&db, GTCRN, 1, HubKind::Tts).await.is_err());
        assert!(add(&db, PIPER, 1, HubKind::Tts).await.is_ok());
        assert!(add(&db, UNKNOWN_DENOISER, 1, HubKind::Audio).await.is_ok());
        assert_eq!(remembered(&db).await.expect("rows").len(), 2);
    }

    #[tokio::test]
    async fn only_a_remembered_hub_id_resolves_and_a_curated_id_resolves_to_its_recipe() {
        let (_tmp, db) = open("speech-hub-resolve").await;
        assert!(resolve(&db, "hub:sherpa-onnx-whisper-tiny").await.is_err());
        add(&db, TINY, 42, HubKind::Stt).await.expect("add");
        let recipe = resolve(&db, "hub:sherpa-onnx-whisper-tiny")
            .await
            .expect("resolves");
        assert_eq!(recipe.asset_name(), TINY);
        assert_eq!(recipe.size_bytes, 42);
        let curated = resolve(&db, "whisper-tiny-en").await.expect("curated");
        assert_eq!(curated.id, "whisper-tiny-en");
        assert!(resolve(&db, "nope").await.is_err());
        assert!(resolve(&db, "hub:../x").await.is_err());
    }

    #[tokio::test]
    async fn a_remembered_model_file_resolves_under_its_own_ending() {
        let (_tmp, db) = open("speech-hub-resolve-onnx").await;
        add(&db, UNKNOWN_DENOISER, 9, HubKind::Audio)
            .await
            .expect("add");
        let recipe = resolve(&db, "hub:dpdfnet3_custom").await.expect("resolves");
        assert_eq!(recipe.asset_name(), UNKNOWN_DENOISER);
        assert_eq!(recipe.size_bytes, 9);
    }

    #[tokio::test]
    async fn the_list_is_the_curated_models_then_the_remembered_ones_in_order() {
        let (_tmp, db) = open("speech-hub-list").await;
        add(&db, "sherpa-onnx-whisper-medium.tar.bz2", 1, HubKind::Stt)
            .await
            .expect("first");
        add(
            &db,
            "sherpa-onnx-moonshine-tiny-en-int8.tar.bz2",
            2,
            HubKind::Stt,
        )
        .await
        .expect("second");
        let recipes = all_recipes(&db).await.expect("list");
        let curated = speech_catalog::all_recipes().count();
        assert_eq!(recipes.len(), curated + 2);
        let hub: Vec<&str> = recipes[curated..].iter().map(|r| r.id.as_ref()).collect();
        assert_eq!(
            hub,
            [
                "hub:sherpa-onnx-whisper-medium",
                "hub:sherpa-onnx-moonshine-tiny-en-int8"
            ]
        );
    }

    #[tokio::test]
    async fn forgetting_an_asset_removes_only_its_row() {
        let (_tmp, db) = open("speech-hub-forget").await;
        add(&db, TINY, 1, HubKind::Stt).await.expect("one");
        add(&db, "sherpa-onnx-whisper-medium.tar.bz2", 1, HubKind::Stt)
            .await
            .expect("two");
        forget(&db, TINY).await.expect("forget");
        forget(&db, "missing.tar.bz2")
            .await
            .expect("nothing to forget");
        assert_eq!(
            remembered(&db)
                .await
                .expect("rows")
                .iter()
                .map(|r| r.asset_name.as_str())
                .collect::<Vec<_>>(),
            ["sherpa-onnx-whisper-medium.tar.bz2"]
        );
    }
}
