//! Listing and shared-file tests: the listing entries, the lexicon and vocoder files, and the
//! voices and licences of the newer models.

use std::path::Path;

use super::*;
use crate::commands::playground::catalog::APACHE_LICENSE_URL;
use crate::commands::playground::test_support::Scratch;

#[test]
fn listing_serialises_with_the_camel_case_contract() {
    let scratch = Scratch::new("speech-json");
    let json = serde_json::to_value(describe(&KOKORO_MULTI_V1, scratch.path())).expect("json");
    assert_eq!(json["kind"], "tts");
    assert_eq!(json["sizeBytes"], 132_353_410u64);
    assert_eq!(json["licenseUrl"], APACHE_LICENSE_URL);
    assert_eq!(json["downloaded"], false);
    assert_eq!(json["voices"][3]["id"], 3);
    assert_eq!(json["voices"][3]["label"], "Heart (US female)");
    assert_eq!(json["languages"][0], "en-US");
    assert_eq!(json["needsReference"], false);
    let stt = serde_json::to_value(describe(&WHISPER_TINY_EN, scratch.path())).expect("json");
    assert_eq!(stt["kind"], "stt");
    assert_eq!(stt["voices"], serde_json::json!([]));
}

#[test]
fn piper_kitten_and_matcha_name_their_files_and_sizes() {
    assert_eq!(
        PIPER_LESSAC_MEDIUM.engine.entries(),
        vec!["en_US-lessac-medium.onnx", "tokens.txt"]
    );
    assert_eq!(
        PIPER_GLADOS.engine.entries(),
        vec!["en_US-glados.onnx", "tokens.txt"]
    );
    assert_eq!(
        PIPER_LIBRITTS_R_MEDIUM.engine.entries(),
        vec!["en_US-libritts_r-medium.onnx", "tokens.txt"]
    );
    assert_eq!(
        KITTEN_NANO_V02_FP16.engine.entries(),
        vec!["model.fp16.onnx", "voices.bin", "tokens.txt"]
    );
    assert_eq!(
        MATCHA_LJSPEECH.engine.entries(),
        vec!["model-steps-3.onnx", "vocos-22khz-univ.onnx", "tokens.txt"]
    );
    assert_eq!(PIPER_LESSAC_MEDIUM.size_bytes, 67_230_653);
    assert_eq!(PIPER_GLADOS.size_bytes, 67_208_137);
    assert_eq!(PIPER_LIBRITTS_R_MEDIUM.size_bytes, 82_038_311);
    assert_eq!(MATCHA_LJSPEECH.size_bytes, 76_764_067);
    assert_eq!(KITTEN_NANO_V02_FP16.size_bytes, 26_586_708);
    assert_eq!(LEXICON_EN_US.size_bytes, 6_305_773);
    for recipe in [
        &PIPER_LESSAC_MEDIUM,
        &PIPER_GLADOS,
        &PIPER_LIBRITTS_R_MEDIUM,
        &MATCHA_LJSPEECH,
        &KITTEN_NANO_V02_FP16,
    ] {
        assert_eq!(recipe.kind(), SpeechKind::Tts, "{}", recipe.id);
        assert_eq!(recipe.release_tag, SPEECH_SYNTHESIS_TAG, "{}", recipe.id);
        assert!(
            recipe.asset_name().ends_with(ARCHIVE_ENDING),
            "{}",
            recipe.id
        );
        assert!(!recipe.needs_reference(), "{}", recipe.id);
        let tier = ["Fast", "Balanced", "Best quality"]
            .iter()
            .any(|tier| recipe.description.starts_with(tier));
        assert!(tier, "{} must start with its speed tier", recipe.id);
    }
}

#[test]
fn piper_voices_are_numbered_or_named_one_per_speaker() {
    let libritts = PIPER_LIBRITTS_R_MEDIUM.voices();
    assert_eq!(libritts.len(), 40, "the first 40 of 904 speakers");
    assert_eq!(libritts[0].id, 0);
    assert_eq!(libritts[39].id, 39);
    assert_eq!(libritts[7].label, "Voice 7");
    assert!(PIPER_LIBRITTS_R_MEDIUM.voice(40).is_none());
    assert_eq!(PIPER_LESSAC_MEDIUM.voices().len(), 1);
    assert_eq!(PIPER_LESSAC_MEDIUM.voice(0).expect("lessac").name, "Lessac");
    assert_eq!(PIPER_GLADOS.voice(0).expect("glados").label, "GLaDOS");
    assert_eq!(MATCHA_LJSPEECH.voice(0).expect("matcha").name, "LJSpeech");
    assert_eq!(PIPER_LIBRITTS_R_MEDIUM.languages, ["en-US"]);
}

#[test]
fn the_lexicon_is_one_shared_file_for_piper_matcha_and_kitten() {
    for recipe in [
        &PIPER_LESSAC_MEDIUM,
        &PIPER_GLADOS,
        &PIPER_LIBRITTS_R_MEDIUM,
        &MATCHA_LJSPEECH,
        &KITTEN_NANO_V02_FP16,
    ] {
        assert_eq!(
            recipe.shared_lexicon(),
            Some(LEXICON_EN_US),
            "{}",
            recipe.id
        );
        assert!(
            !recipe.engine.entries().contains(&"lexicon-en-us.txt"),
            "{} keeps the lexicon out of its folder",
            recipe.id
        );
    }
    assert_eq!(WHISPER_TINY_EN.shared_lexicon(), None);
    assert_eq!(KOKORO_MULTI_V1.shared_lexicon(), None);
    let root = Path::new("models");
    assert_eq!(
        shared_file_path(root, LEXICON_EN_US),
        root.join(REPO_DIR).join("lexicon-en-us.txt")
    );
    assert_eq!(
        LEXICON_EN_US.release_tag, SPEECH_SYNTHESIS_TAG,
        "the lexicon is on the tts-models release"
    );
    assert_eq!(
        companion_url(LEXICON_EN_US),
        "https://github.com/k2-fsa/sherpa-onnx/releases/download/tts-models/lexicon-en-us.txt"
    );
    assert!(is_allowed_speech_url(&companion_url(LEXICON_EN_US)));
}

#[test]
fn the_whole_download_counts_the_shared_lexicon_and_the_vocoder() {
    assert_eq!(KITTEN_NANO_V02_FP16.download_bytes(), 32_892_481);
    assert_eq!(PIPER_LESSAC_MEDIUM.download_bytes(), 73_536_426);
    assert_eq!(PIPER_GLADOS.download_bytes(), 73_513_910);
    assert_eq!(PIPER_LIBRITTS_R_MEDIUM.download_bytes(), 88_344_084);
    assert_eq!(MATCHA_LJSPEECH.download_bytes(), 136_953_864);
    assert_eq!(KOKORO_MULTI_V1.download_bytes(), 132_353_410);
    assert!(KITTEN_NANO_V02_FP16.description.contains("about 33 MB"));
    assert!(!KITTEN_NANO_V02_FP16.description.contains("27 MB"));
    assert!(PIPER_LESSAC_MEDIUM.description.contains("about 74 MB"));
    assert!(PIPER_LIBRITTS_R_MEDIUM.description.contains("about 88 MB"));
    assert!(MATCHA_LJSPEECH.description.contains("about 137 MB"));
}

#[test]
fn the_listing_shows_the_whole_download() {
    let scratch = Scratch::new("speech-whole-size");
    let kitten = describe(&KITTEN_NANO_V02_FP16, scratch.path());
    assert_eq!(kitten.size_bytes, 32_892_481);
    let matcha = describe(&MATCHA_LJSPEECH, scratch.path());
    assert_eq!(matcha.size_bytes, 136_953_864);
    let kokoro = describe(&KOKORO_MULTI_V1, scratch.path());
    assert_eq!(kokoro.size_bytes, 132_353_410);
}

#[test]
fn kitten_is_not_downloaded_until_the_shared_lexicon_is_on_disk() {
    let scratch = Scratch::new("speech-kitten");
    let root = scratch.path();
    let folder = model_dir(root, &KITTEN_NANO_V02_FP16);
    std::fs::create_dir_all(&folder).expect("folder");
    for entry in ["model.fp16.onnx", "voices.bin", "tokens.txt"] {
        std::fs::write(folder.join(entry), b"x").expect("file");
    }
    assert!(main_files_on_disk(&KITTEN_NANO_V02_FP16, root));
    assert!(
        !is_downloaded(&KITTEN_NANO_V02_FP16, root),
        "the lexicon is missing"
    );
    assert!(!describe(&KITTEN_NANO_V02_FP16, root).downloaded);
    assert!(require_downloaded(&KITTEN_NANO_V02_FP16, root).is_err());

    std::fs::create_dir_all(repo_dir(root)).expect("repo");
    std::fs::write(shared_file_path(root, LEXICON_EN_US), b"x").expect("lexicon");
    assert!(is_downloaded(&KITTEN_NANO_V02_FP16, root));
    assert!(describe(&KITTEN_NANO_V02_FP16, root).downloaded);
}

#[test]
fn a_piper_model_is_downloaded_only_with_the_shared_lexicon() {
    let scratch = Scratch::new("speech-piper-lexicon");
    let root = scratch.path();
    let folder = model_dir(root, &PIPER_GLADOS);
    std::fs::create_dir_all(&folder).expect("folder");
    for entry in ["en_US-glados.onnx", "tokens.txt"] {
        std::fs::write(folder.join(entry), b"x").expect("file");
    }
    assert!(main_files_on_disk(&PIPER_GLADOS, root));
    assert!(!is_downloaded(&PIPER_GLADOS, root));
    std::fs::create_dir_all(repo_dir(root)).expect("repo");
    std::fs::write(shared_file_path(root, LEXICON_EN_US), b"x").expect("lexicon");
    assert!(is_downloaded(&PIPER_GLADOS, root));
}

#[test]
fn a_model_without_a_companion_has_only_its_main_files() {
    let scratch = Scratch::new("speech-main-files");
    let root = scratch.path();
    assert!(!main_files_on_disk(&WHISPER_TINY_EN, root));
    assert_eq!(WHISPER_TINY_EN.download_bytes(), WHISPER_TINY_EN.size_bytes);
    assert_eq!(WHISPER_TINY_EN.shared_lexicon(), None);
}

#[test]
fn kitten_offers_eight_named_voices_with_their_gender() {
    let voices = KITTEN_NANO_V02_FP16.voices();
    assert_eq!(voices.len(), 8);
    assert_eq!(voices[0].label, "Expr voice 2 (male)");
    assert_eq!(voices[1].label, "Expr voice 2 (female)");
    assert_eq!(voices[7].name, "Expr voice 5");
    assert!(KITTEN_NANO_V02_FP16.voice(8).is_none());
    assert_eq!(kitten_voice(0, "expr-voice-2"), None);
    assert_eq!(kitten_voice(0, "other-voice-2-m"), None);
    assert_eq!(kitten_voice(0, "expr-voice-2-x"), None);
}

#[test]
fn matcha_needs_its_vocoder_from_the_vocoder_release() {
    assert_eq!(MATCHA_LJSPEECH.companion(), Some(VOCOS_22KHZ));
    assert_eq!(PIPER_LESSAC_MEDIUM.companion(), None);
    assert_eq!(KITTEN_NANO_V02_FP16.companion(), None);
    assert_eq!(
        companion_url(VOCOS_22KHZ),
        "https://github.com/k2-fsa/sherpa-onnx/releases/download/vocoder-models/vocos-22khz-univ.onnx"
    );
    assert!(is_allowed_speech_url(&companion_url(VOCOS_22KHZ)));
    let base = "https://github.com/k2-fsa/sherpa-onnx/releases/download/vocoder-models/";
    assert!(!is_allowed_speech_url(&format!("{base}vocoder.tar.bz2")));
    assert!(!is_allowed_speech_url(&format!("{base}../vocoder.onnx")));
    assert_eq!(VOCOS_22KHZ.size_bytes, 53_884_024);
}

#[test]
fn matcha_is_downloaded_only_with_its_vocoder_on_disk() {
    let scratch = Scratch::new("speech-matcha");
    let root = scratch.path();
    let folder = model_dir(root, &MATCHA_LJSPEECH);
    std::fs::create_dir_all(&folder).expect("folder");
    for entry in ["model-steps-3.onnx", "tokens.txt"] {
        std::fs::write(folder.join(entry), b"x").expect("file");
    }
    std::fs::create_dir_all(repo_dir(root)).expect("repo");
    std::fs::write(shared_file_path(root, LEXICON_EN_US), b"x").expect("lexicon");
    assert!(!is_downloaded(&MATCHA_LJSPEECH, root), "no vocoder yet");
    std::fs::write(folder.join("vocos-22khz-univ.onnx"), b"x").expect("vocoder");
    assert!(is_downloaded(&MATCHA_LJSPEECH, root));
    std::fs::remove_file(shared_file_path(root, LEXICON_EN_US)).expect("remove");
    assert!(
        !is_downloaded(&MATCHA_LJSPEECH, root),
        "no lexicon any more"
    );
}

#[test]
fn the_new_tts_licences_are_stated_as_found_or_unclear() {
    assert_eq!(KITTEN_NANO_V02_FP16.license, "Apache-2.0");
    assert_eq!(PIPER_LIBRITTS_R_MEDIUM.license, "CC-BY-4.0");
    assert_eq!(PIPER_LIBRITTS_R_MEDIUM.license_url, CC_BY_LICENSE_URL);
    assert!(PIPER_LESSAC_MEDIUM.license.starts_with("Unclear"));
    assert!(PIPER_GLADOS.license.starts_with("Unclear"));
    assert!(MATCHA_LJSPEECH.license.starts_with("Unclear"));
}

#[test]
fn each_task_group_is_sorted_small_to_large() {
    for kind in [SpeechKind::Stt, SpeechKind::Tts] {
        let sizes: Vec<u64> = RECIPES
            .iter()
            .filter(|recipe| recipe.kind() == kind)
            .map(|recipe| recipe.size_bytes)
            .collect();
        assert!(sizes.windows(2).all(|pair| pair[0] <= pair[1]), "{kind:?}");
    }
}

#[test]
fn pocket_tts_is_a_cloning_model_with_no_voices() {
    let scratch = Scratch::new("speech-pocket");
    assert_eq!(POCKET_TTS_INT8.kind(), SpeechKind::Tts);
    assert!(POCKET_TTS_INT8.voices().is_empty());
    assert!(POCKET_TTS_INT8.needs_reference());
    assert!(!KOKORO_MULTI_V1.needs_reference());
    assert_eq!(POCKET_TTS_INT8.engine.entries().len(), 7);
    let json = serde_json::to_value(describe(&POCKET_TTS_INT8, scratch.path())).expect("json");
    assert_eq!(json["id"], "pocket-tts-int8");
    assert_eq!(json["sizeBytes"], 98_337_865u64);
    assert_eq!(json["needsReference"], true);
    assert_eq!(json["voices"], serde_json::json!([]));
    assert_eq!(
        json["license"],
        "Non-commercial (Kyutai Pocket TTS, ONNX export)"
    );
}

#[test]
fn every_speech_and_audio_recipe_links_to_its_source_and_docs() {
    for recipe in all_recipes() {
        super::super::model_links::assert_well_formed(&recipe.id, &recipe.links);
    }
}

#[test]
fn the_listing_carries_the_links() {
    let scratch = Scratch::new("speech-links");
    let listed = describe(&KOKORO_MULTI_V1, scratch.path());
    assert_eq!(listed.links, KOKORO_MULTI_V1.links);
    let json = serde_json::to_value(&listed).expect("json");
    assert_eq!(json["links"]["cardRepo"], "hexgrad/Kokoro-82M");
    assert_eq!(json["links"]["sourceUrl"], KOKORO_MULTI_V1.links.source_url);
}
