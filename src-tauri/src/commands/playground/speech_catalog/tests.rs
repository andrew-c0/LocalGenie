//! Catalogue, recipe and engine tests. The listing and shared-file tests are in `listing_tests`.

use super::*;
use crate::commands::playground::test_support::Scratch;

use std::borrow::Cow;
use std::collections::HashSet;
use std::path::Path;

#[test]
fn ids_are_unique_and_findable() {
    let recipes: Vec<&SpeechRecipe> = all_recipes().collect();
    let ids: HashSet<&str> = recipes.iter().map(|recipe| recipe.id.as_ref()).collect();
    assert_eq!(ids.len(), recipes.len());
    for recipe in recipes {
        assert_eq!(
            find_recipe(&recipe.id).map(|r| r.id.clone()),
            Ok(recipe.id.clone())
        );
    }
    assert!(find_recipe("../etc").is_err());
}

#[test]
fn every_download_url_is_on_the_allowlist() {
    for recipe in all_recipes() {
        let url = download_url(recipe);
        assert!(is_allowed_speech_url(&url), "{url} is not allowed");
        assert!(url.ends_with(recipe.asset_name()), "{url}");
        if let Some(companion) = recipe.companion() {
            let url = companion_url(companion);
            assert!(is_allowed_speech_url(&url), "{url} is not allowed");
            assert!(url.ends_with(companion.file_name), "{url}");
        }
    }
    assert_eq!(
        download_url(&WHISPER_TINY_EN),
        "https://github.com/k2-fsa/sherpa-onnx/releases/download/asr-models/sherpa-onnx-whisper-tiny.en.tar.bz2"
    );
    assert_eq!(
        download_url(&POCKET_TTS_INT8),
        "https://github.com/k2-fsa/sherpa-onnx/releases/download/tts-models/sherpa-onnx-pocket-tts-int8-2026-01-26.tar.bz2"
    );
    assert_eq!(
        download_url(&KOKORO_MULTI_V1),
        "https://github.com/k2-fsa/sherpa-onnx/releases/download/tts-models/kokoro-int8-multi-lang-v1_0.tar.bz2"
    );
}

#[test]
fn only_sherpa_speech_release_assets_are_allowed() {
    let allowed = [
        "https://github.com/k2-fsa/sherpa-onnx/releases/download/asr-models/a.tar.bz2",
        "https://github.com/k2-fsa/sherpa-onnx/releases/download/tts-models/b_c.tar.bz2",
        "https://github.com/k2-fsa/sherpa-onnx/releases/download/tts-models/lexicon-en-us.txt",
    ];
    for url in allowed {
        assert!(is_allowed_speech_url(url), "{url}");
    }
    let refused = [
        "http://github.com/k2-fsa/sherpa-onnx/releases/download/asr-models/a.tar.bz2",
        "https://github.com/k2-fsa/sherpa-onnx/releases/download/other-tag/a.tar.bz2",
        "https://github.com/k2-fsa/sherpa-onnx/releases/download/asr-models/a.zip",
        "https://github.com/k2-fsa/sherpa-onnx/releases/download/asr-models/a.onnx",
        "https://github.com/k2-fsa/sherpa-onnx/releases/download/asr-models/a.txt",
        "https://github.com/k2-fsa/sherpa-onnx/releases/download/tts-models/lexicon.zip",
        "https://github.com/k2-fsa/sherpa-onnx/releases/download/tts-models/lexicon.txt.exe",
        "https://github.com/k2-fsa/sherpa-onnx/releases/download/asr-models/../x.tar.bz2",
        "https://github.com/k2-fsa/sherpa-onnx/releases/download/asr-models/sub/a.tar.bz2",
        "https://github.com/k2-fsa/sherpa-onnx/releases/download/asr-models/",
        "https://github.com/someone/sherpa-onnx/releases/download/asr-models/a.tar.bz2",
        "https://github.com/k2-fsa/sherpa-onnx/archive/refs/heads/main.tar.bz2",
        "https://evil.example/k2-fsa/sherpa-onnx/releases/download/asr-models/a.tar.bz2",
    ];
    for url in refused {
        assert!(!is_allowed_speech_url(url), "{url} should be refused");
    }
}

#[test]
fn the_audio_tags_allow_onnx_and_archives_and_nothing_else() {
    let base = "https://github.com/k2-fsa/sherpa-onnx/releases/download/";
    for tag in ["speech-enhancement-models", "source-separation-models"] {
        for file in ["gtcrn_simple.onnx", "sherpa-onnx-spleeter.tar.bz2"] {
            let url = format!("{base}{tag}/{file}");
            assert!(is_allowed_speech_url(&url), "{url}");
        }
        for file in ["model.bin", "model.zip", "model.onnx.exe", "../model.onnx"] {
            let url = format!("{base}{tag}/{file}");
            assert!(!is_allowed_speech_url(&url), "{url} should be refused");
        }
    }
    // The speech tags keep their archive-only rule.
    assert!(!is_allowed_speech_url(&format!(
        "{base}asr-models/model.onnx"
    )));
}

#[test]
fn kokoro_offers_the_twenty_eight_english_voices_with_labels() {
    let voices = KOKORO_MULTI_V1.voices();
    assert_eq!(voices.len(), 28);
    assert!(voices.iter().all(|voice| voice.id <= 27));
    let heart = KOKORO_MULTI_V1.voice(3).expect("heart");
    assert_eq!(heart.name, "Heart");
    assert_eq!(heart.label, "Heart (US female)");
    assert_eq!(
        KOKORO_MULTI_V1.voice(20).expect("alice").label,
        "Alice (GB female)"
    );
    assert_eq!(
        KOKORO_MULTI_V1.voice(16).expect("michael").label,
        "Michael (US male)"
    );
    assert_eq!(
        KOKORO_MULTI_V1.voice(24).expect("daniel").label,
        "Daniel (GB male)"
    );
    assert!(
        KOKORO_MULTI_V1.voice(53).is_none(),
        "Spanish is not offered"
    );
    assert!(WHISPER_TINY_EN.voices().is_empty());
}

#[test]
fn speaker_codes_with_other_prefixes_are_not_voices() {
    assert_eq!(kokoro_voice(28, "ef_dora"), None);
    assert_eq!(kokoro_voice(0, "nounderscore"), None);
}

#[test]
fn supertonic_offers_ten_numbered_english_voices() {
    let voices = SUPERTONIC_3_INT8.voices();
    assert_eq!(voices.len(), 10);
    assert_eq!(voices[0].id, 0);
    assert_eq!(voices[9].id, 9);
    let first = SUPERTONIC_3_INT8.voice(0).expect("voice 0");
    assert_eq!(first.name, "Voice 0");
    assert_eq!(first.label, "Voice 0");
    assert!(SUPERTONIC_3_INT8.voice(10).is_none(), "ids run 0 to 9");
    assert_eq!(SUPERTONIC_3_INT8.languages, ["en"]);
    assert_eq!(SUPERTONIC_3_INT8.kind(), SpeechKind::Tts);
    assert!(!SUPERTONIC_3_INT8.needs_reference());
}

#[test]
fn supertonic_names_its_seven_files_and_the_size_is_the_github_size() {
    assert_eq!(
        SUPERTONIC_3_INT8.engine.entries(),
        vec![
            "duration_predictor.int8.onnx",
            "text_encoder.int8.onnx",
            "vector_estimator.int8.onnx",
            "vocoder.int8.onnx",
            "tts.json",
            "unicode_indexer.bin",
            "voice.bin",
        ]
    );
    assert_eq!(SUPERTONIC_3_INT8.size_bytes, 128_774_318);
    assert_eq!(SUPERTONIC_3_INT8.license, "BigScience OpenRAIL-M");
    assert_eq!(SUPERTONIC_3_INT8.license_url, OPENRAIL_M_LICENSE_URL);
    assert_eq!(
        SUPERTONIC_3_INT8.delivery,
        Delivery::Archive {
            archive_name: Cow::Borrowed("sherpa-onnx-supertonic-3-tts-int8-2026-05-11.tar.bz2")
        }
    );
}

#[test]
fn engines_name_the_files_they_read_and_the_kinds_match() {
    assert_eq!(
        WHISPER_TINY_EN.engine.entries(),
        vec![
            "tiny.en-encoder.int8.onnx",
            "tiny.en-decoder.int8.onnx",
            "tiny.en-tokens.txt"
        ]
    );
    assert_eq!(
        MOONSHINE_BASE_EN.engine.entries(),
        vec![
            "encoder_model.ort",
            "decoder_model_merged.ort",
            "tokens.txt"
        ]
    );
    assert_eq!(
        SENSE_VOICE_INT8.engine.entries(),
        vec!["model.int8.onnx", "tokens.txt"]
    );
    assert_eq!(
        PARAKEET_TDT_V3_INT8.engine.entries(),
        vec![
            "encoder.int8.onnx",
            "decoder.int8.onnx",
            "joiner.int8.onnx",
            "tokens.txt"
        ]
    );
    assert_eq!(WHISPER_TINY_EN.kind(), SpeechKind::Stt);
    assert_eq!(MOONSHINE_BASE_EN.kind(), SpeechKind::Stt);
    assert_eq!(SENSE_VOICE_INT8.kind(), SpeechKind::Stt);
    assert_eq!(PARAKEET_TDT_V3_INT8.kind(), SpeechKind::Stt);
    assert_eq!(KOKORO_MULTI_V1.kind(), SpeechKind::Tts);
}

#[test]
fn archive_names_are_unique_so_no_two_models_share_a_download() {
    let names: HashSet<&str> = all_recipes()
        .filter_map(|recipe| match &recipe.delivery {
            Delivery::Archive { archive_name } => Some(archive_name.as_ref()),
            Delivery::SingleFile { .. } => None,
        })
        .collect();
    let archives = all_recipes()
        .filter(|recipe| matches!(recipe.delivery, Delivery::Archive { .. }))
        .count();
    assert_eq!(names.len(), archives);
}

#[test]
fn whisper_and_moonshine_models_are_sherpa_archives_under_their_licences() {
    let added = [
        (&MOONSHINE_TINY_EN, 29_858_559u64, "MIT"),
        (&WHISPER_BASE_EN, 208_576_005, "MIT"),
        (&WHISPER_BASE_MULTI, 207_557_382, "MIT"),
        (&WHISPER_SMALL_EN, 635_693_775, "MIT"),
        (&WHISPER_TURBO, 563_790_207, "MIT"),
    ];
    for (recipe, size, license) in added {
        assert_eq!(recipe.release_tag, SPEECH_RECOGNITION_TAG, "{}", recipe.id);
        assert_eq!(recipe.size_bytes, size, "{}", recipe.id);
        assert_eq!(recipe.license, license, "{}", recipe.id);
        assert_eq!(recipe.kind(), SpeechKind::Stt, "{}", recipe.id);
        assert!(recipe.voices().is_empty(), "{}", recipe.id);
        assert!(
            recipe.asset_name().ends_with(ARCHIVE_ENDING),
            "{}",
            recipe.id
        );
        let speed_tier = ["Fast", "Balanced", "Best quality"]
            .iter()
            .any(|tier| recipe.description.starts_with(tier));
        assert!(speed_tier, "{} must start with its speed tier", recipe.id);
    }
    assert_eq!(MOONSHINE_TINY_EN.license_url, MIT_LICENSE_URL_MOONSHINE);
    assert_eq!(WHISPER_TURBO.license_url, MIT_LICENSE_URL_WHISPER);
    assert_eq!(WHISPER_BASE_EN.languages, ["en"]);
    assert_eq!(WHISPER_BASE_MULTI.languages, ["multi"]);
    assert_eq!(WHISPER_TURBO.languages, ["multi"]);
}

#[test]
fn new_engines_name_the_files_they_read() {
    assert_eq!(
        MOONSHINE_TINY_EN.engine.entries(),
        vec![
            "encoder_model.ort",
            "decoder_model_merged.ort",
            "tokens.txt"
        ]
    );
    assert_eq!(
        WHISPER_BASE_EN.engine.entries(),
        vec![
            "base.en-encoder.int8.onnx",
            "base.en-decoder.int8.onnx",
            "base.en-tokens.txt"
        ]
    );
    assert_eq!(
        WHISPER_BASE_MULTI.engine.entries(),
        vec![
            "base-encoder.int8.onnx",
            "base-decoder.int8.onnx",
            "base-tokens.txt"
        ]
    );
    assert_eq!(
        WHISPER_SMALL_EN.engine.entries(),
        vec![
            "small.en-encoder.int8.onnx",
            "small.en-decoder.int8.onnx",
            "small.en-tokens.txt"
        ]
    );
    assert_eq!(
        WHISPER_TURBO.engine.entries(),
        vec![
            "turbo-encoder.int8.onnx",
            "turbo-decoder.int8.onnx",
            "turbo-tokens.txt"
        ]
    );
}

#[test]
fn parakeet_is_a_25_language_transducer_archive_under_cc_by() {
    assert_eq!(
        PARAKEET_TDT_V3_INT8.delivery,
        Delivery::Archive {
            archive_name: Cow::Borrowed("sherpa-onnx-nemo-parakeet-tdt-0.6b-v3-int8.tar.bz2")
        }
    );
    assert_eq!(PARAKEET_TDT_V3_INT8.release_tag, SPEECH_RECOGNITION_TAG);
    assert_eq!(PARAKEET_TDT_V3_INT8.size_bytes, 487_211_443);
    assert_eq!(PARAKEET_TDT_V3_INT8.languages.len(), 25);
    assert!(PARAKEET_TDT_V3_INT8.languages.contains(&"en"));
    assert_eq!(PARAKEET_TDT_V3_INT8.license, "CC-BY-4.0");
    assert_eq!(PARAKEET_TDT_V3_INT8.license_url, CC_BY_LICENSE_URL);
    assert!(PARAKEET_TDT_V3_INT8.voices().is_empty());
}

#[test]
fn sense_voice_is_a_five_language_archive_with_its_own_licence() {
    assert_eq!(
        SENSE_VOICE_INT8.delivery,
        Delivery::Archive {
            archive_name: Cow::Borrowed(
                "sherpa-onnx-sense-voice-zh-en-ja-ko-yue-int8-2025-09-09.tar.bz2"
            )
        }
    );
    assert_eq!(SENSE_VOICE_INT8.release_tag, SPEECH_RECOGNITION_TAG);
    assert_eq!(SENSE_VOICE_INT8.size_bytes, 165_783_878);
    assert_eq!(SENSE_VOICE_INT8.languages, ["zh", "en", "ja", "ko", "yue"]);
    assert_eq!(
        SENSE_VOICE_INT8.license,
        "FunASR Model Open Source License 1.1"
    );
    assert_eq!(SENSE_VOICE_INT8.license_url, FUNASR_LICENSE_URL);
    assert!(SENSE_VOICE_INT8.voices().is_empty());
}

#[test]
fn a_model_is_downloaded_when_all_its_entries_are_on_disk() {
    let scratch = Scratch::new("speech-downloaded");
    let root = scratch.path();
    let folder = model_dir(root, &WHISPER_TINY_EN);
    std::fs::create_dir_all(&folder).expect("folder");
    for entry in WHISPER_TINY_EN.engine.entries() {
        assert!(!is_downloaded(&WHISPER_TINY_EN, root));
        std::fs::write(folder.join(entry), b"x").expect("file");
    }
    assert!(is_downloaded(&WHISPER_TINY_EN, root));
    let listed = describe(&WHISPER_TINY_EN, root);
    assert!(listed.downloaded);
    assert_eq!(listed.kind, SpeechKind::Stt);
    assert!(listed.voices.is_empty());
}

#[test]
fn each_model_has_its_own_folder_under_the_repo_folder() {
    let root = Path::new("models");
    assert_eq!(
        model_dir(root, &WHISPER_TINY_EN),
        root.join(REPO_DIR).join("whisper-tiny-en")
    );
    assert_eq!(
        download_target(root, &KOKORO_MULTI_V1),
        root.join(REPO_DIR)
            .join("kokoro-int8-multi-lang-v1_0.tar.bz2")
    );
    assert_ne!(
        model_dir(root, &MOONSHINE_BASE_EN),
        model_dir(root, &WHISPER_TINY_EN)
    );
}

#[test]
fn a_single_file_model_downloads_straight_into_its_folder() {
    let root = Path::new("models");
    let gtcrn = find_recipe("gtcrn-simple").expect("gtcrn");
    assert_eq!(
        download_target(root, gtcrn),
        root.join(REPO_DIR)
            .join("gtcrn-simple")
            .join("gtcrn_simple.onnx")
    );
    assert_eq!(
        download_url(gtcrn),
        "https://github.com/k2-fsa/sherpa-onnx/releases/download/speech-enhancement-models/gtcrn_simple.onnx"
    );
}

#[test]
fn the_listing_has_the_audio_kinds_after_the_speech_models() {
    let scratch = Scratch::new("speech-kinds");
    let kinds: Vec<SpeechKind> = all_recipes()
        .map(|recipe| describe(recipe, scratch.path()).kind)
        .collect();
    assert_eq!(
        kinds,
        vec![
            SpeechKind::Stt,
            SpeechKind::Stt,
            SpeechKind::Stt,
            SpeechKind::Stt,
            SpeechKind::Stt,
            SpeechKind::Stt,
            SpeechKind::Stt,
            SpeechKind::Stt,
            SpeechKind::Stt,
            SpeechKind::Tts,
            SpeechKind::Tts,
            SpeechKind::Tts,
            SpeechKind::Tts,
            SpeechKind::Tts,
            SpeechKind::Tts,
            SpeechKind::Tts,
            SpeechKind::Tts,
            SpeechKind::Denoise,
            SpeechKind::Denoise,
            SpeechKind::Denoise,
            SpeechKind::Denoise,
            SpeechKind::Denoise,
            SpeechKind::Denoise,
            SpeechKind::Separate,
        ]
    );
}
