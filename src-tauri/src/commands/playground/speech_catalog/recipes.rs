//! The curated speech models as static data: one recipe per model, in listing order.

use std::borrow::Cow;

use super::engine::{Engine, SttEngine, TtsEngine, LEXICON_EN_US, VOCOS_22KHZ};
use super::recipe::{Delivery, SpeechRecipe};
use super::release::{SPEECH_RECOGNITION_TAG, SPEECH_SYNTHESIS_TAG};
use super::speakers::{
    KITTEN_NANO_V02_SPEAKERS, KOKORO_SPEAKERS, LIBRITTS_SPEAKERS, SUPERTONIC_SPEAKERS,
};
use crate::commands::playground::audio_catalog;
use crate::commands::playground::catalog::APACHE_LICENSE_URL;
use crate::commands::playground::model_links::ModelLinks;

pub(crate) const MIT_LICENSE_URL_WHISPER: &str =
    "https://github.com/openai/whisper/blob/main/LICENSE";
pub(crate) const POCKET_TTS_LICENSE_URL: &str = "https://github.com/kyutai-labs/pocket-tts";
pub(crate) const MIT_LICENSE_URL_MOONSHINE: &str =
    "https://github.com/moonshine-ai/moonshine/blob/main/LICENSE";
pub(crate) const FUNASR_LICENSE_URL: &str =
    "https://github.com/modelscope/FunASR/blob/main/MODEL_LICENSE";
pub(crate) const CC_BY_LICENSE_URL: &str =
    "https://creativecommons.org/licenses/by/4.0/legalcode.en";
pub(crate) const OPENRAIL_M_LICENSE_URL: &str =
    "https://huggingface.co/Supertone/supertonic-3/blob/main/LICENSE";
pub(crate) const KITTEN_LICENSE_URL: &str = "https://huggingface.co/KittenML/kitten-tts-nano-0.2";
pub(crate) const BLIZZARD_LESSAC_LICENSE_URL: &str =
    "https://www.cstr.ed.ac.uk/projects/blizzard/2013/lessac_blizzard2013/license.html";
pub(crate) const GLADOS_LICENSE_URL: &str = "https://github.com/dnhkng/GlaDOS";
pub(crate) const MATCHA_DOCS_URL: &str =
    "https://k2-fsa.github.io/sherpa/onnx/tts/pretrained_models/matcha.html";

pub(crate) const WHISPER_TINY_EN: SpeechRecipe = SpeechRecipe {
    id: Cow::Borrowed("whisper-tiny-en"),
    name: Cow::Borrowed("Whisper tiny (English)"),
    description: "OpenAI's smallest Whisper model, English only. Quick on the CPU, but the least accurate of the Whisper sizes.",
    license: "MIT",
    license_url: MIT_LICENSE_URL_WHISPER,
    delivery: Delivery::Archive {
        archive_name: Cow::Borrowed("sherpa-onnx-whisper-tiny.en.tar.bz2"),
    },
    release_tag: SPEECH_RECOGNITION_TAG,
    size_bytes: 118_071_777,
    languages: &["en"],
    engine: Engine::Stt(SttEngine::Whisper {
        encoder: Cow::Borrowed("tiny.en-encoder.int8.onnx"),
        decoder: Cow::Borrowed("tiny.en-decoder.int8.onnx"),
        tokens: Cow::Borrowed("tiny.en-tokens.txt"),
    }),
    speakers: &[],
    links: ModelLinks {
        card_repo: Some("openai/whisper-tiny.en"),
        source_url: "https://github.com/k2-fsa/sherpa-onnx/releases/tag/asr-models",
        docs_url: Some("https://k2-fsa.github.io/sherpa/onnx/pretrained_models/whisper/index.html"),
    },
};

pub(crate) const MOONSHINE_BASE_EN: SpeechRecipe = SpeechRecipe {
    id: Cow::Borrowed("moonshine-base-en"),
    name: Cow::Borrowed("Moonshine base (English)"),
    description:
        "Moonshine's base model, English only. Compact, and quick on the CPU for short clips.",
    license: "MIT",
    license_url: MIT_LICENSE_URL_MOONSHINE,
    delivery: Delivery::Archive {
        archive_name: Cow::Borrowed("sherpa-onnx-moonshine-base-en-quantized-2026-02-27.tar.bz2"),
    },
    release_tag: SPEECH_RECOGNITION_TAG,
    size_bytes: 111_266_225,
    languages: &["en"],
    engine: Engine::Stt(SttEngine::Moonshine {
        encoder: Cow::Borrowed("encoder_model.ort"),
        merged_decoder: Cow::Borrowed("decoder_model_merged.ort"),
        tokens: Cow::Borrowed("tokens.txt"),
    }),
    speakers: &[],
    links: ModelLinks {
        card_repo: Some("UsefulSensors/moonshine-base"),
        source_url: "https://github.com/k2-fsa/sherpa-onnx/releases/tag/asr-models",
        docs_url: Some("https://k2-fsa.github.io/sherpa/onnx/moonshine/index.html"),
    },
};

pub(crate) const MOONSHINE_TINY_EN: SpeechRecipe = SpeechRecipe {
    id: Cow::Borrowed("moonshine-tiny-en"),
    name: Cow::Borrowed("Moonshine tiny (English)"),
    description: "Fast, Moonshine's tiny English model for quick transcripts of short clips on the CPU. English only, about 30 MB download.",
    license: "MIT",
    license_url: MIT_LICENSE_URL_MOONSHINE,
    delivery: Delivery::Archive {
        archive_name: Cow::Borrowed("sherpa-onnx-moonshine-tiny-en-quantized-2026-02-27.tar.bz2"),
    },
    release_tag: SPEECH_RECOGNITION_TAG,
    size_bytes: 29_858_559,
    languages: &["en"],
    engine: Engine::Stt(SttEngine::Moonshine {
        encoder: Cow::Borrowed("encoder_model.ort"),
        merged_decoder: Cow::Borrowed("decoder_model_merged.ort"),
        tokens: Cow::Borrowed("tokens.txt"),
    }),
    speakers: &[],
    links: ModelLinks {
        card_repo: Some("UsefulSensors/moonshine-tiny"),
        source_url: "https://github.com/k2-fsa/sherpa-onnx/releases/tag/asr-models",
        docs_url: Some("https://k2-fsa.github.io/sherpa/onnx/moonshine/index.html"),
    },
};

pub(crate) const WHISPER_BASE_EN: SpeechRecipe = SpeechRecipe {
    id: Cow::Borrowed("whisper-base-en"),
    name: Cow::Borrowed("Whisper base (English)"),
    description: "Balanced, OpenAI's base Whisper model for English dictation and clear recordings. English only, about 209 MB download.",
    license: "MIT",
    license_url: MIT_LICENSE_URL_WHISPER,
    delivery: Delivery::Archive {
        archive_name: Cow::Borrowed("sherpa-onnx-whisper-base.en.tar.bz2"),
    },
    release_tag: SPEECH_RECOGNITION_TAG,
    size_bytes: 208_576_005,
    languages: &["en"],
    engine: Engine::Stt(SttEngine::Whisper {
        encoder: Cow::Borrowed("base.en-encoder.int8.onnx"),
        decoder: Cow::Borrowed("base.en-decoder.int8.onnx"),
        tokens: Cow::Borrowed("base.en-tokens.txt"),
    }),
    speakers: &[],
    links: ModelLinks {
        card_repo: Some("openai/whisper-base.en"),
        source_url: "https://github.com/k2-fsa/sherpa-onnx/releases/tag/asr-models",
        docs_url: Some("https://k2-fsa.github.io/sherpa/onnx/pretrained_models/whisper/index.html"),
    },
};

pub(crate) const WHISPER_BASE_MULTI: SpeechRecipe = SpeechRecipe {
    id: Cow::Borrowed("whisper-base"),
    name: Cow::Borrowed("Whisper base (multilingual)"),
    description: "Balanced, OpenAI's multilingual base Whisper model. It detects the language and transcribes about 99 of them. About 208 MB download.",
    license: "MIT",
    license_url: MIT_LICENSE_URL_WHISPER,
    delivery: Delivery::Archive {
        archive_name: Cow::Borrowed("sherpa-onnx-whisper-base.tar.bz2"),
    },
    release_tag: SPEECH_RECOGNITION_TAG,
    size_bytes: 207_557_382,
    languages: &["multi"],
    engine: Engine::Stt(SttEngine::Whisper {
        encoder: Cow::Borrowed("base-encoder.int8.onnx"),
        decoder: Cow::Borrowed("base-decoder.int8.onnx"),
        tokens: Cow::Borrowed("base-tokens.txt"),
    }),
    speakers: &[],
    links: ModelLinks {
        card_repo: Some("openai/whisper-base"),
        source_url: "https://github.com/k2-fsa/sherpa-onnx/releases/tag/asr-models",
        docs_url: Some("https://k2-fsa.github.io/sherpa/onnx/pretrained_models/whisper/index.html"),
    },
};

pub(crate) const WHISPER_SMALL_EN: SpeechRecipe = SpeechRecipe {
    id: Cow::Borrowed("whisper-small-en"),
    name: Cow::Borrowed("Whisper small (English)"),
    description: "Balanced, OpenAI's small Whisper model for English. More accurate than base, but slower on the CPU. English only, about 636 MB download.",
    license: "MIT",
    license_url: MIT_LICENSE_URL_WHISPER,
    delivery: Delivery::Archive {
        archive_name: Cow::Borrowed("sherpa-onnx-whisper-small.en.tar.bz2"),
    },
    release_tag: SPEECH_RECOGNITION_TAG,
    size_bytes: 635_693_775,
    languages: &["en"],
    engine: Engine::Stt(SttEngine::Whisper {
        encoder: Cow::Borrowed("small.en-encoder.int8.onnx"),
        decoder: Cow::Borrowed("small.en-decoder.int8.onnx"),
        tokens: Cow::Borrowed("small.en-tokens.txt"),
    }),
    speakers: &[],
    links: ModelLinks {
        card_repo: Some("openai/whisper-small.en"),
        source_url: "https://github.com/k2-fsa/sherpa-onnx/releases/tag/asr-models",
        docs_url: Some("https://k2-fsa.github.io/sherpa/onnx/pretrained_models/whisper/index.html"),
    },
};

pub(crate) const WHISPER_TURBO: SpeechRecipe = SpeechRecipe {
    id: Cow::Borrowed("whisper-turbo"),
    name: Cow::Borrowed("Whisper large-v3 turbo (multilingual)"),
    description: "Best quality, OpenAI's large-v3 turbo Whisper model, the most accurate Whisper model here. It detects the language and transcribes about 99 of them. About 564 MB download.",
    license: "MIT",
    license_url: MIT_LICENSE_URL_WHISPER,
    delivery: Delivery::Archive {
        archive_name: Cow::Borrowed("sherpa-onnx-whisper-turbo.tar.bz2"),
    },
    release_tag: SPEECH_RECOGNITION_TAG,
    size_bytes: 563_790_207,
    languages: &["multi"],
    engine: Engine::Stt(SttEngine::Whisper {
        encoder: Cow::Borrowed("turbo-encoder.int8.onnx"),
        decoder: Cow::Borrowed("turbo-decoder.int8.onnx"),
        tokens: Cow::Borrowed("turbo-tokens.txt"),
    }),
    speakers: &[],
    links: ModelLinks {
        card_repo: Some("openai/whisper-large-v3-turbo"),
        source_url: "https://github.com/k2-fsa/sherpa-onnx/releases/tag/asr-models",
        docs_url: Some("https://k2-fsa.github.io/sherpa/onnx/pretrained_models/whisper/index.html"),
    },
};

pub(crate) const SENSE_VOICE_INT8: SpeechRecipe = SpeechRecipe {
    id: Cow::Borrowed("sense-voice-int8"),
    name: Cow::Borrowed("SenseVoice (int8)"),
    description: "Alibaba's speech to text model for Chinese, English, Japanese, Korean and Cantonese. It detects the language, and adds punctuation and inverse text normalisation.",
    license: "FunASR Model Open Source License 1.1",
    license_url: FUNASR_LICENSE_URL,
    delivery: Delivery::Archive {
        archive_name: Cow::Borrowed("sherpa-onnx-sense-voice-zh-en-ja-ko-yue-int8-2025-09-09.tar.bz2"),
    },
    release_tag: SPEECH_RECOGNITION_TAG,
    size_bytes: 165_783_878,
    languages: &["zh", "en", "ja", "ko", "yue"],
    engine: Engine::Stt(SttEngine::SenseVoice {
        model: Cow::Borrowed("model.int8.onnx"),
        tokens: Cow::Borrowed("tokens.txt"),
    }),
    speakers: &[],
    links: ModelLinks {
        card_repo: Some("FunAudioLLM/SenseVoiceSmall"),
        source_url: "https://github.com/k2-fsa/sherpa-onnx/releases/tag/asr-models",
        docs_url: Some("https://k2-fsa.github.io/sherpa/onnx/sense-voice/index.html"),
    },
};

pub(crate) const PARAKEET_TDT_V3_INT8: SpeechRecipe = SpeechRecipe {
    id: Cow::Borrowed("parakeet-tdt-v3-int8"),
    name: Cow::Borrowed("Parakeet TDT 0.6B v3 (int8)"),
    description: "NVIDIA's speech to text model for 25 European languages, including English. It has no language setting. A large download.",
    license: "CC-BY-4.0",
    license_url: CC_BY_LICENSE_URL,
    delivery: Delivery::Archive {
        archive_name: Cow::Borrowed("sherpa-onnx-nemo-parakeet-tdt-0.6b-v3-int8.tar.bz2"),
    },
    release_tag: SPEECH_RECOGNITION_TAG,
    size_bytes: 487_211_443,
    languages: &[
        "bg", "hr", "cs", "da", "nl", "en", "et", "fi", "fr", "de", "el", "hu", "it", "lv", "lt",
        "mt", "pl", "pt", "ro", "sk", "sl", "es", "sv", "ru", "uk",
    ],
    engine: Engine::Stt(SttEngine::NemoTransducer {
        encoder: Cow::Borrowed("encoder.int8.onnx"),
        decoder: Cow::Borrowed("decoder.int8.onnx"),
        joiner: Cow::Borrowed("joiner.int8.onnx"),
        tokens: Cow::Borrowed("tokens.txt"),
    }),
    speakers: &[],
    links: ModelLinks {
        card_repo: Some("nvidia/parakeet-tdt-0.6b-v3"),
        source_url: "https://github.com/k2-fsa/sherpa-onnx/releases/tag/asr-models",
        docs_url: Some("https://k2-fsa.github.io/sherpa/onnx/nemo/index.html"),
    },
};

pub(crate) const SUPERTONIC_3_INT8: SpeechRecipe = SpeechRecipe {
    id: Cow::Borrowed("supertonic-3-int8"),
    name: Cow::Borrowed("Supertonic 3 (int8, English)"),
    description: "Supertone's text to speech model. It speaks 31 languages; the app offers English for now. Ten voices, speed from 0.5x to 2x.",
    license: "BigScience OpenRAIL-M",
    license_url: OPENRAIL_M_LICENSE_URL,
    delivery: Delivery::Archive {
        archive_name: Cow::Borrowed("sherpa-onnx-supertonic-3-tts-int8-2026-05-11.tar.bz2"),
    },
    release_tag: SPEECH_SYNTHESIS_TAG,
    size_bytes: 128_774_318,
    languages: &["en"],
    engine: Engine::Tts(TtsEngine::Supertonic {
        duration_predictor: Cow::Borrowed("duration_predictor.int8.onnx"),
        text_encoder: Cow::Borrowed("text_encoder.int8.onnx"),
        vector_estimator: Cow::Borrowed("vector_estimator.int8.onnx"),
        vocoder: Cow::Borrowed("vocoder.int8.onnx"),
        tts_json: Cow::Borrowed("tts.json"),
        unicode_indexer: Cow::Borrowed("unicode_indexer.bin"),
        voice_style: Cow::Borrowed("voice.bin"),
        language: "en",
    }),
    speakers: SUPERTONIC_SPEAKERS,
    links: ModelLinks {
        card_repo: Some("Supertone/supertonic-3"),
        source_url: "https://github.com/k2-fsa/sherpa-onnx/releases/tag/tts-models",
        docs_url: Some("https://k2-fsa.github.io/sherpa/onnx/tts/supertonic.html"),
    },
};

pub(crate) const KOKORO_MULTI_V1: SpeechRecipe = SpeechRecipe {
    id: Cow::Borrowed("kokoro-int8-multi-v1"),
    name: Cow::Borrowed("Kokoro v1.0 (int8)"),
    description: "A small text to speech model with 28 English voices, American and British. Speed from 0.5x to 2x.",
    license: "Apache-2.0",
    license_url: APACHE_LICENSE_URL,
    delivery: Delivery::Archive {
        archive_name: Cow::Borrowed("kokoro-int8-multi-lang-v1_0.tar.bz2"),
    },
    release_tag: SPEECH_SYNTHESIS_TAG,
    size_bytes: 132_353_410,
    languages: &["en-US", "en-GB"],
    engine: Engine::Tts(TtsEngine::Kokoro {
        model: Cow::Borrowed("model.int8.onnx"),
        voices: Cow::Borrowed("voices.bin"),
        tokens: Cow::Borrowed("tokens.txt"),
        lexicon: Cow::Borrowed("lexicon-us-en.txt"),
        dict_dir: Cow::Borrowed("dict"),
    }),
    speakers: KOKORO_SPEAKERS,
    links: ModelLinks {
        card_repo: Some("hexgrad/Kokoro-82M"),
        source_url: "https://github.com/k2-fsa/sherpa-onnx/releases/tag/tts-models",
        docs_url: Some("https://k2-fsa.github.io/sherpa/onnx/tts/pretrained_models/kokoro.html"),
    },
};

pub(crate) const POCKET_TTS_INT8: SpeechRecipe = SpeechRecipe {
    id: Cow::Borrowed("pocket-tts-int8"),
    name: Cow::Borrowed("Pocket TTS (voice cloning)"),
    description: "Clones a voice from a short reference recording and reads the text in it. English only, no built-in voices, and the speed cannot be changed.",
    license: "Non-commercial (Kyutai Pocket TTS, ONNX export)",
    license_url: POCKET_TTS_LICENSE_URL,
    delivery: Delivery::Archive {
        archive_name: Cow::Borrowed("sherpa-onnx-pocket-tts-int8-2026-01-26.tar.bz2"),
    },
    release_tag: SPEECH_SYNTHESIS_TAG,
    size_bytes: 98_337_865,
    languages: &["en"],
    engine: Engine::Tts(TtsEngine::PocketTts {
        lm_flow: Cow::Borrowed("lm_flow.int8.onnx"),
        lm_main: Cow::Borrowed("lm_main.int8.onnx"),
        encoder: Cow::Borrowed("encoder.onnx"),
        decoder: Cow::Borrowed("decoder.int8.onnx"),
        text_conditioner: Cow::Borrowed("text_conditioner.onnx"),
        vocab_json: Cow::Borrowed("vocab.json"),
        token_scores_json: Cow::Borrowed("token_scores.json"),
    }),
    speakers: &[],
    links: ModelLinks {
        card_repo: Some("kyutai/pocket-tts"),
        source_url: "https://github.com/k2-fsa/sherpa-onnx/releases/tag/tts-models",
        docs_url: Some("https://k2-fsa.github.io/sherpa/onnx/tts/pocket.html"),
    },
};

pub(crate) const KITTEN_NANO_V02_FP16: SpeechRecipe = SpeechRecipe {
    id: Cow::Borrowed("kitten-nano-en-v0-2-fp16"),
    name: Cow::Borrowed("Kitten nano 0.2 (fp16, English)"),
    description: "Fast, a tiny English text to speech model with eight voices, four male and four female. English only, about 33 MB download.",
    license: "Apache-2.0",
    license_url: KITTEN_LICENSE_URL,
    delivery: Delivery::Archive {
        archive_name: Cow::Borrowed("kitten-nano-en-v0_2-fp16.tar.bz2"),
    },
    release_tag: SPEECH_SYNTHESIS_TAG,
    size_bytes: 26_586_708,
    languages: &["en"],
    engine: Engine::Tts(TtsEngine::Kitten {
        model: Cow::Borrowed("model.fp16.onnx"),
        voices: Cow::Borrowed("voices.bin"),
        tokens: Cow::Borrowed("tokens.txt"),
        lexicon: LEXICON_EN_US,
    }),
    speakers: KITTEN_NANO_V02_SPEAKERS,
    links: ModelLinks {
        card_repo: Some("KittenML/kitten-tts-nano-0.2"),
        source_url: "https://github.com/k2-fsa/sherpa-onnx/releases/tag/tts-models",
        docs_url: Some("https://k2-fsa.github.io/sherpa/onnx/tts/pretrained_models/kitten.html"),
    },
};

pub(crate) const PIPER_LESSAC_MEDIUM: SpeechRecipe = SpeechRecipe {
    id: Cow::Borrowed("piper-lessac-medium"),
    name: Cow::Borrowed("Piper Lessac medium (US English)"),
    description: "Fast, a single US English voice from Piper, for quick read-aloud. English only, about 74 MB download.",
    license: "Unclear: Blizzard 2013 Lessac research licence",
    license_url: BLIZZARD_LESSAC_LICENSE_URL,
    delivery: Delivery::Archive {
        archive_name: Cow::Borrowed("vits-piper-en_US-lessac-medium.tar.bz2"),
    },
    release_tag: SPEECH_SYNTHESIS_TAG,
    size_bytes: 67_230_653,
    languages: &["en-US"],
    engine: Engine::Tts(TtsEngine::Vits {
        model: Cow::Borrowed("en_US-lessac-medium.onnx"),
        tokens: Cow::Borrowed("tokens.txt"),
        lexicon: LEXICON_EN_US,
    }),
    speakers: &[(0, "Lessac")],
    links: ModelLinks {
        card_repo: Some("rhasspy/piper-voices"),
        source_url: "https://github.com/k2-fsa/sherpa-onnx/releases/tag/tts-models",
        docs_url: Some("https://k2-fsa.github.io/sherpa/onnx/tts/piper.html"),
    },
};

pub(crate) const PIPER_GLADOS: SpeechRecipe = SpeechRecipe {
    id: Cow::Borrowed("piper-glados"),
    name: Cow::Borrowed("Piper GLaDOS (English)"),
    description: "Fast, Piper's GLaDOS voice, a single English voice in the style of the Portal character. English only, about 74 MB download.",
    license: "Unclear: the GLaDOS project has no licence file and says the voice belongs to Valve",
    license_url: GLADOS_LICENSE_URL,
    delivery: Delivery::Archive {
        archive_name: Cow::Borrowed("vits-piper-en_US-glados.tar.bz2"),
    },
    release_tag: SPEECH_SYNTHESIS_TAG,
    size_bytes: 67_208_137,
    languages: &["en-US"],
    engine: Engine::Tts(TtsEngine::Vits {
        model: Cow::Borrowed("en_US-glados.onnx"),
        tokens: Cow::Borrowed("tokens.txt"),
        lexicon: LEXICON_EN_US,
    }),
    speakers: &[(0, "GLaDOS")],
    links: ModelLinks {
        card_repo: None,
        source_url: "https://github.com/k2-fsa/sherpa-onnx/releases/tag/tts-models",
        docs_url: Some("https://k2-fsa.github.io/sherpa/onnx/tts/piper.html"),
    },
};

pub(crate) const MATCHA_LJSPEECH: SpeechRecipe = SpeechRecipe {
    id: Cow::Borrowed("matcha-ljspeech"),
    name: Cow::Borrowed("Matcha LJSpeech (US English)"),
    description: "Balanced, a single female US English voice from Matcha. It also needs a 54 MB vocoder and a 6 MB lexicon, so the whole download is about 137 MB. English only.",
    license: "Unclear: the sherpa-onnx docs do not state the licence of these weights",
    license_url: MATCHA_DOCS_URL,
    delivery: Delivery::Archive {
        archive_name: Cow::Borrowed("matcha-icefall-en_US-ljspeech.tar.bz2"),
    },
    release_tag: SPEECH_SYNTHESIS_TAG,
    size_bytes: 76_764_067,
    languages: &["en-US"],
    engine: Engine::Tts(TtsEngine::Matcha {
        acoustic_model: Cow::Borrowed("model-steps-3.onnx"),
        vocoder: VOCOS_22KHZ,
        tokens: Cow::Borrowed("tokens.txt"),
        lexicon: LEXICON_EN_US,
    }),
    speakers: &[(0, "LJSpeech")],
    links: ModelLinks {
        card_repo: None,
        source_url: "https://github.com/k2-fsa/sherpa-onnx/releases/tag/tts-models",
        docs_url: Some("https://k2-fsa.github.io/sherpa/onnx/tts/pretrained_models/matcha.html"),
    },
};

pub(crate) const PIPER_LIBRITTS_R_MEDIUM: SpeechRecipe = SpeechRecipe {
    id: Cow::Borrowed("piper-libritts-r-medium"),
    name: Cow::Borrowed("Piper LibriTTS-R medium (US English)"),
    description: "Balanced, Piper's LibriTTS-R model with 904 speakers, of which the first 40 are offered. English only, about 88 MB download.",
    license: "CC-BY-4.0",
    license_url: CC_BY_LICENSE_URL,
    delivery: Delivery::Archive {
        archive_name: Cow::Borrowed("vits-piper-en_US-libritts_r-medium.tar.bz2"),
    },
    release_tag: SPEECH_SYNTHESIS_TAG,
    size_bytes: 82_038_311,
    languages: &["en-US"],
    engine: Engine::Tts(TtsEngine::Vits {
        model: Cow::Borrowed("en_US-libritts_r-medium.onnx"),
        tokens: Cow::Borrowed("tokens.txt"),
        lexicon: LEXICON_EN_US,
    }),
    speakers: LIBRITTS_SPEAKERS,
    links: ModelLinks {
        card_repo: Some("rhasspy/piper-voices"),
        source_url: "https://github.com/k2-fsa/sherpa-onnx/releases/tag/tts-models",
        docs_url: Some("https://k2-fsa.github.io/sherpa/onnx/tts/piper.html"),
    },
};

/// The speech to text and text to speech models, grouped by task and sorted small to large within
/// each group, in the order the Playground lists them.
pub(crate) const RECIPES: &[SpeechRecipe] = &[
    MOONSHINE_TINY_EN,
    MOONSHINE_BASE_EN,
    WHISPER_TINY_EN,
    SENSE_VOICE_INT8,
    WHISPER_BASE_MULTI,
    WHISPER_BASE_EN,
    PARAKEET_TDT_V3_INT8,
    WHISPER_TURBO,
    WHISPER_SMALL_EN,
    KITTEN_NANO_V02_FP16,
    PIPER_GLADOS,
    PIPER_LESSAC_MEDIUM,
    MATCHA_LJSPEECH,
    PIPER_LIBRITTS_R_MEDIUM,
    POCKET_TTS_INT8,
    SUPERTONIC_3_INT8,
    KOKORO_MULTI_V1,
];

/// Every curated model the speech job slot runs: the speech models, then the audio models.
pub(crate) fn all_recipes() -> impl Iterator<Item = &'static SpeechRecipe> {
    RECIPES.iter().chain(audio_catalog::RECIPES.iter())
}

/// The recipe with this id, or an error for an id that is not in the catalogue.
pub(crate) fn find_recipe(id: &str) -> Result<&'static SpeechRecipe, String> {
    all_recipes()
        .find(|recipe| recipe.id == id)
        .ok_or_else(|| format!("Unknown speech model: {id}"))
}
