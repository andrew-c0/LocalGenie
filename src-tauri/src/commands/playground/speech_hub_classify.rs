//! Which release assets of the sherpa-onnx speech releases can run as Playground models. The rules
//! read the asset name only, so an asset is classified before anything is downloaded. Only the engine
//! types the app already runs are supported:
//! - speech to text: Whisper, Moonshine, SenseVoice and NeMo transducers (Parakeet and its kin), offline only;
//! - text to speech: English Piper (VITS, with the shared English lexicon), Kitten, Kokoro multi-lang and
//!   Supertonic, each with one speaker;
//! - audio to audio: GTCRN and DPDFNet denoisers (a single `.onnx`) and the Spleeter separator.
//!
//! A curated asset is classified by its curated recipe, so it is always supported. A name that matches
//! none of the rules is refused, with the reason the Playground shows.

use serde::{Deserialize, Serialize};

use super::audio_catalog::DenoiseEngine;
use super::audio_catalog::{self, SOURCE_SEPARATION_TAG};
use super::speech_catalog::{
    self, Engine, SpeechKind, SpeechRecipe, SttEngine, TtsEngine, SPEECH_RECOGNITION_TAG,
    SPEECH_SYNTHESIS_TAG,
};

/// Why an asset is refused, as the Playground shows it.
pub(super) const REASON_STREAMING: &str = "Streaming models are not supported";
pub(super) const REASON_OTHER_CHIP: &str = "Built for another chip";
pub(super) const REASON_MODEL_TYPE: &str = "Model type not supported yet";
pub(super) const REASON_CLONING: &str = "Needs a reference recording (voice cloning)";

/// The suffix of a release asset that is an archive of a model folder.
pub(super) const ARCHIVE_ENDING: &str = ".tar.bz2";
/// The suffix of a release asset that is one model file.
pub(super) const ONNX_ENDING: &str = ".onnx";

/// The list the webview asks for: speech to text, text to speech, or the two audio release tags.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum HubKind {
    Stt,
    Tts,
    Audio,
}

impl HubKind {
    /// True when a model of `kind` belongs in this list.
    pub(super) fn accepts(self, kind: SpeechKind) -> bool {
        match self {
            HubKind::Stt => kind == SpeechKind::Stt,
            HubKind::Tts => kind == SpeechKind::Tts,
            HubKind::Audio => matches!(kind, SpeechKind::Denoise | SpeechKind::Separate),
        }
    }

    /// What the list holds, for a refusal message.
    pub(super) fn noun(self) -> &'static str {
        match self {
            HubKind::Stt => "speech to text",
            HubKind::Tts => "text to speech",
            HubKind::Audio => "audio to audio",
        }
    }
}

/// The engine a supported asset runs with. The names are the ones the webview reads.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub enum HubFamily {
    Whisper,
    Moonshine,
    SenseVoice,
    NemoTransducer,
    /// Piper voices run as VITS, with the shared English lexicon.
    Vits,
    Kitten,
    Kokoro,
    Supertonic,
    /// Matcha has no Hub rule: its curated recipe is the only one.
    Matcha,
    /// Pocket TTS has no Hub rule: it clones a voice, and its curated recipe is the only one.
    PocketTts,
    Gtcrn,
    DpdfNet,
    Spleeter,
}

impl HubFamily {
    /// The engine's name as the list shows it.
    pub(super) fn label(self) -> &'static str {
        match self {
            HubFamily::Whisper => "Whisper",
            HubFamily::Moonshine => "Moonshine",
            HubFamily::SenseVoice => "SenseVoice",
            HubFamily::NemoTransducer => "NeMo transducer",
            HubFamily::Vits => "Piper / VITS",
            HubFamily::Kitten => "Kitten",
            HubFamily::Kokoro => "Kokoro",
            HubFamily::Supertonic => "Supertonic",
            HubFamily::Matcha => "Matcha",
            HubFamily::PocketTts => "Pocket TTS",
            HubFamily::Gtcrn | HubFamily::DpdfNet => "Denoise",
            HubFamily::Spleeter => "Separation",
        }
    }

    /// What the model does.
    pub(super) fn kind(self) -> SpeechKind {
        match self {
            HubFamily::Whisper
            | HubFamily::Moonshine
            | HubFamily::SenseVoice
            | HubFamily::NemoTransducer => SpeechKind::Stt,
            HubFamily::Vits
            | HubFamily::Kitten
            | HubFamily::Kokoro
            | HubFamily::Supertonic
            | HubFamily::Matcha
            | HubFamily::PocketTts => SpeechKind::Tts,
            HubFamily::Gtcrn | HubFamily::DpdfNet => SpeechKind::Denoise,
            HubFamily::Spleeter => SpeechKind::Separate,
        }
    }

    /// The release tag the model's asset is published under.
    pub(super) fn release_tag(self) -> &'static str {
        match self.kind() {
            SpeechKind::Stt => SPEECH_RECOGNITION_TAG,
            SpeechKind::Tts => SPEECH_SYNTHESIS_TAG,
            SpeechKind::Denoise => audio_catalog::SPEECH_ENHANCEMENT_TAG,
            SpeechKind::Separate => SOURCE_SEPARATION_TAG,
        }
    }
}

/// The engine family of `asset_name`, or the reason the asset cannot run. A curated asset is classified
/// by its recipe. Any other asset runs the checks in order: another chip, then streaming, then voice
/// cloning, then the engine.
pub(super) fn classify(asset_name: &str) -> Result<HubFamily, &'static str> {
    if let Some(recipe) = curated_recipe(asset_name) {
        return Ok(curated_family(recipe));
    }
    let (stem, single_file) = split_ending(asset_name).ok_or(REASON_MODEL_TYPE)?;
    let stem = stem.to_ascii_lowercase();
    if is_other_chip(&stem) {
        return Err(REASON_OTHER_CHIP);
    }
    if is_streaming(&stem) {
        return Err(REASON_STREAMING);
    }
    if is_voice_cloning(&stem) {
        return Err(REASON_CLONING);
    }
    family(&stem, single_file).ok_or(REASON_MODEL_TYPE)
}

/// The curated recipe that uses `asset_name`, when one does.
fn curated_recipe(asset_name: &str) -> Option<&'static SpeechRecipe> {
    speech_catalog::all_recipes().find(|recipe| recipe.asset_name() == asset_name)
}

/// The family of a curated recipe, from its engine.
fn curated_family(recipe: &SpeechRecipe) -> HubFamily {
    match &recipe.engine {
        Engine::Stt(SttEngine::Whisper { .. }) => HubFamily::Whisper,
        Engine::Stt(SttEngine::Moonshine { .. }) => HubFamily::Moonshine,
        Engine::Stt(SttEngine::SenseVoice { .. }) => HubFamily::SenseVoice,
        Engine::Stt(SttEngine::NemoTransducer { .. }) => HubFamily::NemoTransducer,
        Engine::Tts(TtsEngine::Vits { .. }) => HubFamily::Vits,
        Engine::Tts(TtsEngine::Matcha { .. }) => HubFamily::Matcha,
        Engine::Tts(TtsEngine::Kitten { .. }) => HubFamily::Kitten,
        Engine::Tts(TtsEngine::Kokoro { .. }) => HubFamily::Kokoro,
        Engine::Tts(TtsEngine::Supertonic { .. }) => HubFamily::Supertonic,
        Engine::Tts(TtsEngine::PocketTts { .. }) => HubFamily::PocketTts,
        Engine::Denoise(DenoiseEngine::Gtcrn { .. }) => HubFamily::Gtcrn,
        Engine::Denoise(DenoiseEngine::DpdfNet { .. }) => HubFamily::DpdfNet,
        Engine::Separate(_) => HubFamily::Spleeter,
    }
}

/// The name without its ending, and whether the ending is `.onnx`, a single model file, rather than
/// `.tar.bz2`, an archive. None for any other ending.
fn split_ending(asset_name: &str) -> Option<(&str, bool)> {
    match asset_name.strip_suffix(ARCHIVE_ENDING) {
        Some(stem) => Some((stem, false)),
        None => asset_name
            .strip_suffix(ONNX_ENDING)
            .map(|stem| (stem, true)),
    }
}

/// True for a model built for a chip the app does not run on: a Rockchip part such as `rk3588`, or a
/// name with another vendor's runtime (RKNN, QNN, Ascend, Axera, Hailo).
fn is_other_chip(stem: &str) -> bool {
    const VENDOR_WORDS: [&str; 5] = ["rknn", "qnn", "ascend", "axera", "hailo"];
    stem.split(['-', '_', '.']).any(is_rockchip_part)
        || VENDOR_WORDS.iter().any(|word| stem.contains(word))
}

/// True for a word such as `rk3588`: `rk` followed by at least four digits.
fn is_rockchip_part(word: &str) -> bool {
    word.strip_prefix("rk")
        .is_some_and(|digits| digits.len() >= 4 && digits.bytes().all(|byte| byte.is_ascii_digit()))
}

/// True for a streaming model. `non-streaming` is an offline model, so it does not count.
fn is_streaming(stem: &str) -> bool {
    stem.contains("streaming") && !stem.contains("non-streaming")
}

/// True for a voice cloning model: it copies the voice of a reference recording, which the Playground
/// does not ask for yet. Pocket TTS and ZipVoice are the ones sherpa-onnx ships.
fn is_voice_cloning(stem: &str) -> bool {
    stem.contains("pocket") || stem.contains("zipvoice")
}

/// The engine of a model, read from its lowercase name without its ending. A single `.onnx` file is a
/// denoiser. An archive is a speech to text, text to speech or separation model. A NeMo model is a
/// transducer when its name says Parakeet or transducer; a CTC model is not, and neither is FunASR's
/// SenseVoice variant. A text to speech model is supported only in the layouts the curated recipes
/// use: English Piper, Kitten, Kokoro multi-lang v1.0 (v1.1 also needs a Chinese lexicon the engine
/// does not pass) and Supertonic.
fn family(stem: &str, single_file: bool) -> Option<HubFamily> {
    if single_file {
        return if stem.contains("gtcrn") {
            Some(HubFamily::Gtcrn)
        } else if stem.contains("dpdfnet") {
            Some(HubFamily::DpdfNet)
        } else {
            None
        };
    }
    if stem.contains("whisper") {
        Some(HubFamily::Whisper)
    } else if stem.contains("moonshine") {
        Some(HubFamily::Moonshine)
    } else if stem.contains("sense-voice") && !stem.contains("funasr") {
        Some(HubFamily::SenseVoice)
    } else if stem.contains("nemo")
        && !stem.contains("ctc")
        && (stem.contains("transducer") || stem.contains("parakeet"))
    {
        Some(HubFamily::NemoTransducer)
    } else if stem.contains("spleeter") {
        Some(HubFamily::Spleeter)
    } else if stem.starts_with("vits-piper-en_") {
        Some(HubFamily::Vits)
    } else if stem.starts_with("kitten-") && stem.contains("-en-") {
        Some(HubFamily::Kitten)
    } else if stem.starts_with("kokoro") && stem.contains("multi-lang-v1_0") {
        Some(HubFamily::Kokoro)
    } else if stem.contains("supertonic") {
        Some(HubFamily::Supertonic)
    } else {
        None
    }
}

/// The name a Hub model shows: the asset name without its `sherpa-onnx-` prefix, its ending and any
/// trailing date, with dashes and underscores as spaces and the first letter in upper case.
pub(super) fn display_name(asset_name: &str) -> String {
    let stem = split_ending(asset_name).map_or(asset_name, |(stem, _)| stem);
    let stem = stem.strip_prefix("sherpa-onnx-").unwrap_or(stem);
    let mut words: Vec<&str> = stem.split(['-', '_']).collect();
    while words
        .last()
        .is_some_and(|word| !word.is_empty() && word.bytes().all(|byte| byte.is_ascii_digit()))
    {
        words.pop();
    }
    super::speech_catalog::capitalise(&words.join(" "))
}

#[cfg(test)]
mod tests {
    use super::*;

    /// Real asset names of the sherpa-onnx `asr-models` release, as GitHub listed them.
    const SUPPORTED: &[(&str, HubFamily)] = &[
        ("sherpa-onnx-whisper-tiny.en.tar.bz2", HubFamily::Whisper),
        ("sherpa-onnx-whisper-large-v3.tar.bz2", HubFamily::Whisper),
        (
            "sherpa-onnx-whisper-distil-large-v3.5.tar.bz2",
            HubFamily::Whisper,
        ),
        (
            "sherpa-onnx-moonshine-tiny-en-int8.tar.bz2",
            HubFamily::Moonshine,
        ),
        (
            "sherpa-onnx-moonshine-base-ar-quantized-2026-02-27.tar.bz2",
            HubFamily::Moonshine,
        ),
        (
            "sherpa-onnx-sense-voice-zh-en-ja-ko-yue-int8-2025-09-09.tar.bz2",
            HubFamily::SenseVoice,
        ),
        (
            "sherpa-onnx-nemo-parakeet-tdt-0.6b-v3-int8.tar.bz2",
            HubFamily::NemoTransducer,
        ),
        (
            "sherpa-onnx-nemo-fast-conformer-transducer-en-24500-int8.tar.bz2",
            HubFamily::NemoTransducer,
        ),
        (
            "sherpa-onnx-nemo-transducer-giga-am-russian-2024-10-24.tar.bz2",
            HubFamily::NemoTransducer,
        ),
    ];

    /// Real asset names of the sherpa-onnx `tts-models` release.
    const SUPPORTED_TTS: &[(&str, HubFamily)] = &[
        ("vits-piper-en_US-amy-low.tar.bz2", HubFamily::Vits),
        ("vits-piper-en_GB-sweetbbak-amy.tar.bz2", HubFamily::Vits),
        ("kitten-nano-en-v0_8-int8.tar.bz2", HubFamily::Kitten),
        ("kitten-mini-en-v0_1-fp16.tar.bz2", HubFamily::Kitten),
        ("kokoro-multi-lang-v1_0.tar.bz2", HubFamily::Kokoro),
        (
            "sherpa-onnx-supertonic-tts-int8-2026-03-06.tar.bz2",
            HubFamily::Supertonic,
        ),
    ];

    /// Real asset names of the sherpa-onnx audio releases.
    const SUPPORTED_AUDIO: &[(&str, HubFamily)] = &[
        ("gtcrn_simple.onnx", HubFamily::Gtcrn),
        ("dpdfnet2_48khz_hr.onnx", HubFamily::DpdfNet),
        (
            "sherpa-onnx-spleeter-2stems-fp16.tar.bz2",
            HubFamily::Spleeter,
        ),
        ("sherpa-onnx-spleeter-2stems.tar.bz2", HubFamily::Spleeter),
    ];

    #[test]
    fn offline_models_of_the_four_engines_are_supported() {
        for (asset, family) in SUPPORTED {
            assert_eq!(classify(asset), Ok(*family), "{asset}");
        }
    }

    #[test]
    fn the_listed_text_to_speech_and_audio_models_are_supported() {
        for (asset, family) in SUPPORTED_TTS.iter().chain(SUPPORTED_AUDIO) {
            assert_eq!(classify(asset), Ok(*family), "{asset}");
        }
    }

    #[test]
    fn the_engine_kind_and_release_tag_follow_the_family() {
        assert_eq!(HubFamily::Whisper.kind(), SpeechKind::Stt);
        assert_eq!(HubFamily::Vits.kind(), SpeechKind::Tts);
        assert_eq!(HubFamily::Vits.release_tag(), "tts-models");
        assert_eq!(HubFamily::Gtcrn.kind(), SpeechKind::Denoise);
        assert_eq!(HubFamily::Gtcrn.release_tag(), "speech-enhancement-models");
        assert_eq!(HubFamily::Spleeter.kind(), SpeechKind::Separate);
        assert_eq!(
            HubFamily::Spleeter.release_tag(),
            "source-separation-models"
        );
    }

    #[test]
    fn a_hub_kind_accepts_only_its_own_models() {
        assert!(HubKind::Stt.accepts(SpeechKind::Stt));
        assert!(!HubKind::Stt.accepts(SpeechKind::Tts));
        assert!(HubKind::Tts.accepts(SpeechKind::Tts));
        assert!(!HubKind::Tts.accepts(SpeechKind::Stt));
        assert!(HubKind::Audio.accepts(SpeechKind::Denoise));
        assert!(HubKind::Audio.accepts(SpeechKind::Separate));
        assert!(!HubKind::Audio.accepts(SpeechKind::Tts));
    }

    #[test]
    fn streaming_models_are_refused_with_the_streaming_reason() {
        for asset in [
            "sherpa-onnx-streaming-zipformer-en-2023-06-26.tar.bz2",
            "sherpa-onnx-streaming-paraformer-bilingual-zh-en.tar.bz2",
            "sherpa-onnx-nemo-streaming-fast-conformer-transducer-en-80ms-int8.tar.bz2",
            "sherpa-onnx-nemotron-speech-streaming-en-0.6b-int8-2026-01-14.tar.bz2",
            "sherpa-onnx-x-asr-480ms-streaming-zipformer-transducer-zh-en-punct-int8-2026-06-05.tar.bz2",
            "sherpa-onnx-streaming-zipformer-fr-kroko-2025-08-06.tar.bz2",
        ] {
            assert_eq!(classify(asset), Err(REASON_STREAMING), "{asset}");
        }
    }

    #[test]
    fn non_streaming_in_the_name_is_offline() {
        assert_eq!(
            classify("sherpa-onnx-nemo-parakeet-unified-en-0.6b-int8-non-streaming.tar.bz2"),
            Ok(HubFamily::NemoTransducer)
        );
    }

    #[test]
    fn models_built_for_another_chip_are_refused_with_the_chip_reason() {
        for asset in [
            "sherpa-onnx-rk3562-25-seconds-sense-voice-zh-en-ja-ko-yue-2025-09-09.tar.bz2",
            "sherpa-onnx-rk3588-5-seconds-sense-voice-zh-en-ja-ko-yue-2024-07-17.tar.bz2",
            "sherpa-onnx-rk3576-20-seconds-sense-voice-zh-en-ja-ko-yue-2024-07-17.tar.bz2",
            "librknnrt-android.tar.bz2",
            "sherpa-onnx-qnn-whisper-tiny.tar.bz2",
            "sherpa-onnx-ascend-whisper-tiny.tar.bz2",
            "sherpa-onnx-axera-whisper-tiny.tar.bz2",
        ] {
            assert_eq!(classify(asset), Err(REASON_OTHER_CHIP), "{asset}");
        }
    }

    #[test]
    fn a_curated_asset_is_classified_by_its_recipe_even_where_the_name_rules_would_refuse_it() {
        assert_eq!(
            classify("matcha-icefall-en_US-ljspeech.tar.bz2"),
            Ok(HubFamily::Matcha)
        );
        assert_eq!(
            classify("sherpa-onnx-pocket-tts-int8-2026-01-26.tar.bz2"),
            Ok(HubFamily::PocketTts)
        );
        assert_eq!(
            classify("matcha-icefall-zh-baker.tar.bz2"),
            Err(REASON_MODEL_TYPE),
            "only the curated Matcha is supported"
        );
    }

    #[test]
    fn voice_cloning_models_are_refused_with_the_reference_reason() {
        for asset in [
            "sherpa-onnx-pocket-tts-2026-01-26.tar.bz2",
            "sherpa-onnx-zipvoice-distill-int8-zh-en-emilia.tar.bz2",
        ] {
            assert_eq!(classify(asset), Err(REASON_CLONING), "{asset}");
        }
    }

    #[test]
    fn other_model_types_are_refused_with_the_model_type_reason() {
        for asset in [
            "sherpa-onnx-paraformer-zh-2023-03-28.tar.bz2",
            "sherpa-onnx-zipformer-en-2023-06-26.tar.bz2",
            "sherpa-onnx-x-asr-zipformer-transducer-zh-en-punct-int8-2026-06-03.tar.bz2",
            "sherpa-onnx-nemo-ctc-en-citrinet-512.tar.bz2",
            "sherpa-onnx-nemo-parakeet_tdt_ctc_110m-en-36000-int8.tar.bz2",
            "sherpa-onnx-nemo-canary-180m-flash-en-es-de-fr-int8.tar.bz2",
            "sherpa-onnx-nemo-haas-ja-v1.0-int8.tar.bz2",
            "sherpa-onnx-sense-voice-funasr-nano-int8-2025-12-17.tar.bz2",
            "sherpa-onnx-dolphin-base-ctc-multi-lang-int8-2025-04-02.tar.bz2",
            "icefall-asr-zipformer-wenetspeech-20230615.tar.bz2",
            "sherpa-onnx-whisper-tiny.en.zip",
            "silero_vad.onnx",
            "ten-vad.int8.onnx",
        ] {
            assert_eq!(classify(asset), Err(REASON_MODEL_TYPE), "{asset}");
        }
    }

    #[test]
    fn the_text_to_speech_layouts_the_curated_recipes_do_not_use_are_refused() {
        for asset in [
            "vits-piper-de_DE-thorsten-medium.tar.bz2",
            "vits-coqui-en-ljspeech.tar.bz2",
            "vits-mms-eng.tar.bz2",
            "vits-zh-aishell3.tar.bz2",
            "vits-vctk.tar.bz2",
            "matcha-icefall-zh-baker.tar.bz2",
            "kokoro-int8-en-v0_19.tar.bz2",
            "kokoro-int8-multi-lang-v1_1.tar.bz2",
            "kitten-nano-en-v0_1-fp16.zip",
            "espeak-ng-data.tar.bz2",
            "lexicon-en-us.txt",
        ] {
            assert_eq!(classify(asset), Err(REASON_MODEL_TYPE), "{asset}");
        }
    }

    #[test]
    fn the_audio_models_refused_are_separators_and_denoisers_the_app_does_not_run() {
        for asset in [
            "UVR-MDX-NET-Inst_1.onnx",
            "UVR_MDXNET_Main.onnx",
            "sherpa-onnx-voxlock.tar.bz2",
            "sherpa-onnx-voxlock-int8.tar.bz2",
        ] {
            assert_eq!(classify(asset), Err(REASON_MODEL_TYPE), "{asset}");
        }
    }

    #[test]
    fn the_name_reads_without_the_prefix_suffix_or_trailing_date() {
        assert_eq!(
            display_name("sherpa-onnx-whisper-tiny.en.tar.bz2"),
            "Whisper tiny.en"
        );
        assert_eq!(
            display_name("sherpa-onnx-sense-voice-zh-en-ja-ko-yue-int8-2025-09-09.tar.bz2"),
            "Sense voice zh en ja ko yue int8"
        );
        assert_eq!(
            display_name("sherpa-onnx-nemo-parakeet-tdt-0.6b-v3-int8.tar.bz2"),
            "Nemo parakeet tdt 0.6b v3 int8"
        );
        assert_eq!(display_name("gtcrn_simple.onnx"), "Gtcrn simple");
    }

    #[test]
    fn a_rockchip_part_needs_four_digits_after_rk() {
        assert!(is_rockchip_part("rk3588"));
        assert!(!is_rockchip_part("rk3"));
        assert!(!is_rockchip_part("rkx3588"));
        assert!(!is_rockchip_part("rk"));
    }

    #[test]
    fn the_family_serialises_as_the_webview_names_it() {
        assert_eq!(serde_json::json!(HubFamily::Whisper), "whisper");
        assert_eq!(serde_json::json!(HubFamily::Moonshine), "moonshine");
        assert_eq!(serde_json::json!(HubFamily::SenseVoice), "senseVoice");
        assert_eq!(
            serde_json::json!(HubFamily::NemoTransducer),
            "nemoTransducer"
        );
        assert_eq!(serde_json::json!(HubFamily::Vits), "vits");
        assert_eq!(serde_json::json!(HubFamily::PocketTts), "pocketTts");
        assert_eq!(serde_json::json!(HubFamily::Spleeter), "spleeter");
    }

    #[test]
    fn the_hub_kind_reads_the_words_the_webview_sends() {
        let parsed: Vec<HubKind> = ["\"stt\"", "\"tts\"", "\"audio\""]
            .iter()
            .map(|word| serde_json::from_str(word).expect("kind"))
            .collect();
        assert_eq!(parsed, [HubKind::Stt, HubKind::Tts, HubKind::Audio]);
        assert!(serde_json::from_str::<HubKind>("\"denoise\"").is_err());
    }
}
