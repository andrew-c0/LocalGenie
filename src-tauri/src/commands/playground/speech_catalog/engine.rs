//! The engines behind the speech models: the sherpa-onnx flags each model is run with, and the
//! kind of work it does.

use std::borrow::Cow;
use std::path::Path;

use serde::Serialize;

use super::files::resolve_file;
use super::release::{SPEECH_SYNTHESIS_TAG, VOCODER_TAG};
use super::speakers::{kitten_voice, kokoro_voice, SpeechVoice};
use crate::commands::playground::audio_catalog::{DenoiseEngine, SeparateEngine};

/// What a model does: speech to text, text to speech, speech denoising or source separation.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum SpeechKind {
    Stt,
    Tts,
    Denoise,
    Separate,
}

/// A speech to text model and the sherpa-onnx flags that load it.
///
/// The file names are either exact names (a curated model) or glob patterns with `*` (a Hub model,
/// whose file names differ per release asset). A pattern is matched against the unpacked folder by
/// `resolve`, which returns the engine with the names it found. `Cow` holds a static curated name or
/// an owned resolved one.
#[derive(Debug, Clone)]
pub(crate) enum SttEngine {
    /// Whisper: an encoder and a decoder, each a file in the model folder.
    Whisper {
        encoder: Cow<'static, str>,
        decoder: Cow<'static, str>,
        tokens: Cow<'static, str>,
    },
    /// Moonshine: an encoder and one merged decoder.
    Moonshine {
        encoder: Cow<'static, str>,
        merged_decoder: Cow<'static, str>,
        tokens: Cow<'static, str>,
    },
    /// SenseVoice: one model file and the tokens. The arguments set the language and inverse text
    /// normalisation.
    SenseVoice {
        model: Cow<'static, str>,
        tokens: Cow<'static, str>,
    },
    /// A NeMo transducer such as Parakeet: an encoder, a decoder, a joiner and the tokens.
    NemoTransducer {
        encoder: Cow<'static, str>,
        decoder: Cow<'static, str>,
        joiner: Cow<'static, str>,
        tokens: Cow<'static, str>,
    },
}

/// A second release asset a model needs, saved into the model's folder under its own name. A Matcha
/// model has one (its vocoder) and a Kitten model has one (its lexicon).
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub(crate) struct Companion {
    pub release_tag: &'static str,
    pub file_name: &'static str,
    pub size_bytes: u64,
}

/// The vocoder a Matcha model is run with, from the `vocoder-models` release.
pub(crate) const VOCOS_22KHZ: Companion = Companion {
    release_tag: VOCODER_TAG,
    file_name: "vocos-22khz-univ.onnx",
    size_bytes: 53_884_024,
};

/// The English lexicon a Kitten model is run with, from the `tts-models` release. sherpa-onnx 2.x
/// reads it in place of the espeak-ng data the Kitten archive used to need.
pub(crate) const LEXICON_EN_US: Companion = Companion {
    release_tag: SPEECH_SYNTHESIS_TAG,
    file_name: "lexicon-en-us.txt",
    size_bytes: 6_305_773,
};

/// A text to speech model and the sherpa-onnx flags that load it.
#[derive(Debug, Clone)]
pub(crate) enum TtsEngine {
    /// Piper, run as VITS: the model, the tokens and the shared lexicon. The speakers are chosen by
    /// id, and the speed is the inverse of the length scale.
    Vits {
        model: Cow<'static, str>,
        tokens: Cow<'static, str>,
        lexicon: Companion,
    },
    /// Matcha: an acoustic model, a vocoder that is a separate download, the tokens and the shared
    /// lexicon.
    Matcha {
        acoustic_model: Cow<'static, str>,
        vocoder: Companion,
        tokens: Cow<'static, str>,
        lexicon: Companion,
    },
    /// Kitten: the model, the voice table, the tokens and the lexicon, which is a separate download.
    /// The speakers are chosen by id.
    Kitten {
        model: Cow<'static, str>,
        voices: Cow<'static, str>,
        tokens: Cow<'static, str>,
        lexicon: Companion,
    },
    /// Kokoro: the model, the voice table, the tokens, a lexicon and a dictionary folder.
    Kokoro {
        model: Cow<'static, str>,
        voices: Cow<'static, str>,
        tokens: Cow<'static, str>,
        lexicon: Cow<'static, str>,
        dict_dir: Cow<'static, str>,
    },
    /// Supertonic: seven model files and the voice styles, with a language code the arguments pass.
    /// The speakers are chosen by id.
    Supertonic {
        duration_predictor: Cow<'static, str>,
        text_encoder: Cow<'static, str>,
        vector_estimator: Cow<'static, str>,
        vocoder: Cow<'static, str>,
        tts_json: Cow<'static, str>,
        unicode_indexer: Cow<'static, str>,
        voice_style: Cow<'static, str>,
        language: &'static str,
    },
    /// Pocket TTS: voice cloning from a reference recording, with no built-in voices.
    PocketTts {
        lm_flow: Cow<'static, str>,
        lm_main: Cow<'static, str>,
        encoder: Cow<'static, str>,
        decoder: Cow<'static, str>,
        text_conditioner: Cow<'static, str>,
        vocab_json: Cow<'static, str>,
        token_scores_json: Cow<'static, str>,
    },
}

/// The engine of a model, which also says its kind.
#[derive(Debug, Clone)]
pub(crate) enum Engine {
    Stt(SttEngine),
    Tts(TtsEngine),
    Denoise(DenoiseEngine),
    Separate(SeparateEngine),
}

impl Engine {
    pub(crate) fn kind(&self) -> SpeechKind {
        match self {
            Engine::Stt(_) => SpeechKind::Stt,
            Engine::Tts(_) => SpeechKind::Tts,
            Engine::Denoise(_) => SpeechKind::Denoise,
            Engine::Separate(_) => SpeechKind::Separate,
        }
    }

    /// The lexicon the engine reads from the shared folder, when it has one. Piper, Matcha and Kitten
    /// do.
    pub(crate) fn shared_lexicon(&self) -> Option<Companion> {
        match *self {
            Engine::Tts(TtsEngine::Vits { lexicon, .. })
            | Engine::Tts(TtsEngine::Matcha { lexicon, .. })
            | Engine::Tts(TtsEngine::Kitten { lexicon, .. }) => Some(lexicon),
            _ => None,
        }
    }

    /// The files and folders the engine reads, relative to the model folder. A model is downloaded
    /// when all of them are on disk and its shared lexicon, if any, is too. A Hub model's speech to
    /// text names are patterns until `SttEngine::resolve` finds its files.
    pub(crate) fn entries(&self) -> Vec<&str> {
        match self {
            Engine::Stt(engine) => engine.file_names(),
            Engine::Tts(engine) => engine.file_names(),
            Engine::Denoise(engine) => vec![engine.model_file()],
            Engine::Separate(engine) => engine.model_files().to_vec(),
        }
    }

    /// The voice a speaker entry of this model stands for, or None when the model has no speakers.
    /// A Kokoro entry is a speaker code such as `af_heart`, and a Kitten entry a code such as
    /// `expr-voice-2-f`. A Supertonic, Piper (VITS) or Matcha entry is the voice's name.
    pub(crate) fn speaker_voice(&self, id: u32, code: &str) -> Option<SpeechVoice> {
        match self {
            Engine::Tts(TtsEngine::Kokoro { .. }) => kokoro_voice(id, code),
            Engine::Tts(TtsEngine::Kitten { .. }) => kitten_voice(id, code),
            Engine::Tts(TtsEngine::Supertonic { .. })
            | Engine::Tts(TtsEngine::Vits { .. })
            | Engine::Tts(TtsEngine::Matcha { .. }) => Some(SpeechVoice {
                id,
                name: code.to_string(),
                label: code.to_string(),
            }),
            _ => None,
        }
    }
}

impl SttEngine {
    /// The file names the engine reads: exact names for a curated model, patterns for a Hub model.
    pub(crate) fn file_names(&self) -> Vec<&str> {
        match self {
            SttEngine::Whisper {
                encoder,
                decoder,
                tokens,
            } => vec![encoder.as_ref(), decoder.as_ref(), tokens.as_ref()],
            SttEngine::Moonshine {
                encoder,
                merged_decoder,
                tokens,
            } => vec![encoder.as_ref(), merged_decoder.as_ref(), tokens.as_ref()],
            SttEngine::SenseVoice { model, tokens } => vec![model.as_ref(), tokens.as_ref()],
            SttEngine::NemoTransducer {
                encoder,
                decoder,
                joiner,
                tokens,
            } => vec![
                encoder.as_ref(),
                decoder.as_ref(),
                joiner.as_ref(),
                tokens.as_ref(),
            ],
        }
    }
}

impl SttEngine {
    /// The engine with its files named as they are in `folder`: a pattern becomes the file it matches
    /// (an int8 file preferred), and an exact name must be there. Fails with the role of a missing
    /// file.
    pub(crate) fn resolve(&self, folder: &Path) -> Result<SttEngine, String> {
        Ok(match self {
            SttEngine::Whisper {
                encoder,
                decoder,
                tokens,
            } => SttEngine::Whisper {
                encoder: resolve_file(folder, "encoder", encoder)?,
                decoder: resolve_file(folder, "decoder", decoder)?,
                tokens: resolve_file(folder, "tokens", tokens)?,
            },
            SttEngine::Moonshine {
                encoder,
                merged_decoder,
                tokens,
            } => SttEngine::Moonshine {
                encoder: resolve_file(folder, "encoder", encoder)?,
                merged_decoder: resolve_file(folder, "merged decoder", merged_decoder)?,
                tokens: resolve_file(folder, "tokens", tokens)?,
            },
            SttEngine::SenseVoice { model, tokens } => SttEngine::SenseVoice {
                model: resolve_file(folder, "model", model)?,
                tokens: resolve_file(folder, "tokens", tokens)?,
            },
            SttEngine::NemoTransducer {
                encoder,
                decoder,
                joiner,
                tokens,
            } => SttEngine::NemoTransducer {
                encoder: resolve_file(folder, "encoder", encoder)?,
                decoder: resolve_file(folder, "decoder", decoder)?,
                joiner: resolve_file(folder, "joiner", joiner)?,
                tokens: resolve_file(folder, "tokens", tokens)?,
            },
        })
    }
}

impl TtsEngine {
    /// The files and folders the engine reads, relative to the model folder.
    pub(crate) fn file_names(&self) -> Vec<&str> {
        match self {
            TtsEngine::Kokoro {
                model,
                voices,
                tokens,
                lexicon,
                dict_dir,
            } => vec![
                model.as_ref(),
                voices.as_ref(),
                tokens.as_ref(),
                lexicon.as_ref(),
                dict_dir.as_ref(),
            ],
            TtsEngine::Supertonic {
                duration_predictor,
                text_encoder,
                vector_estimator,
                vocoder,
                tts_json,
                unicode_indexer,
                voice_style,
                ..
            } => vec![
                duration_predictor.as_ref(),
                text_encoder.as_ref(),
                vector_estimator.as_ref(),
                vocoder.as_ref(),
                tts_json.as_ref(),
                unicode_indexer.as_ref(),
                voice_style.as_ref(),
            ],
            TtsEngine::PocketTts {
                lm_flow,
                lm_main,
                encoder,
                decoder,
                text_conditioner,
                vocab_json,
                token_scores_json,
            } => vec![
                lm_flow.as_ref(),
                lm_main.as_ref(),
                encoder.as_ref(),
                decoder.as_ref(),
                text_conditioner.as_ref(),
                vocab_json.as_ref(),
                token_scores_json.as_ref(),
            ],
            TtsEngine::Vits { model, tokens, .. } => vec![model.as_ref(), tokens.as_ref()],
            TtsEngine::Matcha {
                acoustic_model,
                vocoder,
                tokens,
                ..
            } => vec![acoustic_model.as_ref(), vocoder.file_name, tokens.as_ref()],
            TtsEngine::Kitten {
                model,
                voices,
                tokens,
                ..
            } => vec![model.as_ref(), voices.as_ref(), tokens.as_ref()],
        }
    }

    /// The engine with its files named as they are in `folder`, as `SttEngine::resolve` does: a
    /// pattern becomes the file it matches, and an exact name must be there.
    pub(crate) fn resolve(&self, folder: &Path) -> Result<TtsEngine, String> {
        let resolve_entry = |role: &str, entry: &str| resolve_file(folder, role, entry);
        Ok(match self {
            TtsEngine::Vits {
                model,
                tokens,
                lexicon,
            } => TtsEngine::Vits {
                model: resolve_entry("model", model)?,
                tokens: resolve_entry("tokens", tokens)?,
                lexicon: *lexicon,
            },
            TtsEngine::Matcha {
                acoustic_model,
                vocoder,
                tokens,
                lexicon,
            } => TtsEngine::Matcha {
                acoustic_model: resolve_entry("acoustic model", acoustic_model)?,
                vocoder: *vocoder,
                tokens: resolve_entry("tokens", tokens)?,
                lexicon: *lexicon,
            },
            TtsEngine::Kitten {
                model,
                voices,
                tokens,
                lexicon,
            } => TtsEngine::Kitten {
                model: resolve_entry("model", model)?,
                voices: resolve_entry("voices", voices)?,
                tokens: resolve_entry("tokens", tokens)?,
                lexicon: *lexicon,
            },
            TtsEngine::Kokoro {
                model,
                voices,
                tokens,
                lexicon,
                dict_dir,
            } => TtsEngine::Kokoro {
                model: resolve_entry("model", model)?,
                voices: resolve_entry("voices", voices)?,
                tokens: resolve_entry("tokens", tokens)?,
                lexicon: resolve_entry("lexicon", lexicon)?,
                dict_dir: resolve_entry("dictionary folder", dict_dir)?,
            },
            TtsEngine::Supertonic {
                duration_predictor,
                text_encoder,
                vector_estimator,
                vocoder,
                tts_json,
                unicode_indexer,
                voice_style,
                language,
            } => TtsEngine::Supertonic {
                duration_predictor: resolve_entry("duration predictor", duration_predictor)?,
                text_encoder: resolve_entry("text encoder", text_encoder)?,
                vector_estimator: resolve_entry("vector estimator", vector_estimator)?,
                vocoder: resolve_entry("vocoder", vocoder)?,
                tts_json: resolve_entry("tts.json", tts_json)?,
                unicode_indexer: resolve_entry("unicode indexer", unicode_indexer)?,
                voice_style: resolve_entry("voice style", voice_style)?,
                language,
            },
            TtsEngine::PocketTts {
                lm_flow,
                lm_main,
                encoder,
                decoder,
                text_conditioner,
                vocab_json,
                token_scores_json,
            } => TtsEngine::PocketTts {
                lm_flow: resolve_entry("language model flow", lm_flow)?,
                lm_main: resolve_entry("language model", lm_main)?,
                encoder: resolve_entry("encoder", encoder)?,
                decoder: resolve_entry("decoder", decoder)?,
                text_conditioner: resolve_entry("text conditioner", text_conditioner)?,
                vocab_json: resolve_entry("vocabulary", vocab_json)?,
                token_scores_json: resolve_entry("token scores", token_scores_json)?,
            },
        })
    }
}

impl Engine {
    /// The engine with its file names found in `folder`. A curated model names exact files, which
    /// resolve to themselves; a Hub model's patterns become the files they match.
    pub(crate) fn resolve(&self, folder: &Path) -> Result<Engine, String> {
        Ok(match self {
            Engine::Stt(engine) => Engine::Stt(engine.resolve(folder)?),
            Engine::Tts(engine) => Engine::Tts(engine.resolve(folder)?),
            Engine::Denoise(engine) => Engine::Denoise(engine.resolve(folder)?),
            Engine::Separate(engine) => Engine::Separate(engine.resolve(folder)?),
        })
    }
}
