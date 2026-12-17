//! The speech model recipe: what a model is downloaded as, and the engine and files it has.

use std::borrow::Cow;

use super::engine::{Companion, Engine, SpeechKind, TtsEngine};
use super::release::HUB_ID_PREFIX;
use super::speakers::SpeechVoice;
use crate::commands::playground::model_links::ModelLinks;

/// What a model is downloaded as. An archive is unpacked into the model's folder; a single file is
/// saved straight into it.
#[derive(Debug, Clone, PartialEq, Eq)]
pub(crate) enum Delivery {
    /// A `.tar.bz2` release asset, saved in the repo folder and unpacked into the model's folder.
    Archive { archive_name: Cow<'static, str> },
    /// One release asset, saved under its own name in the model's folder.
    SingleFile { file_name: Cow<'static, str> },
}

/// One speech model: a curated recipe, or a Hub model built from a release asset (see
/// `speech_hub`). `id` and `name` are owned for a Hub model.
#[derive(Debug, Clone)]
pub(crate) struct SpeechRecipe {
    pub id: Cow<'static, str>,
    pub name: Cow<'static, str>,
    pub description: &'static str,
    pub license: &'static str,
    pub license_url: &'static str,
    pub delivery: Delivery,
    /// The GitHub release tag the asset is published under.
    pub release_tag: &'static str,
    /// Size of the main release asset on GitHub, in bytes. Checked after it is downloaded. The
    /// companion file, when there is one, has its own size; `download_bytes` is the whole download.
    pub size_bytes: u64,
    pub languages: &'static [&'static str],
    pub engine: Engine,
    /// The speakers a text to speech model offers, as (speaker id, speaker name). Empty for speech
    /// to text.
    pub speakers: &'static [(u32, &'static str)],
    pub links: ModelLinks,
}

impl SpeechRecipe {
    /// True for a Hub model: a release asset the user added, which is not tested in LocalGenie.
    pub(crate) fn is_hub(&self) -> bool {
        self.id.starts_with(HUB_ID_PREFIX)
    }

    /// The name of the model's folder under the repo folder. A Hub id is `hub:<asset stem>`, and its
    /// folder is the stem, since a colon is not allowed in a Windows folder name.
    pub(crate) fn folder_name(&self) -> &str {
        self.id
            .strip_prefix(HUB_ID_PREFIX)
            .unwrap_or_else(|| self.id.as_ref())
    }

    /// True when the model clones the voice of a reference recording instead of offering voices.
    pub(crate) fn needs_reference(&self) -> bool {
        matches!(self.engine, Engine::Tts(TtsEngine::PocketTts { .. }))
    }

    /// The second release asset saved in the model's folder, when the model has one: a Matcha
    /// model's vocoder.
    pub(crate) fn companion(&self) -> Option<Companion> {
        match self.engine {
            Engine::Tts(TtsEngine::Matcha { vocoder, .. }) => Some(vocoder),
            _ => None,
        }
    }

    /// The lexicon the model reads from the shared folder, when it has one.
    pub(crate) fn shared_lexicon(&self) -> Option<Companion> {
        self.engine.shared_lexicon()
    }

    /// The whole download in bytes: the main release asset, the companion file and the shared
    /// lexicon, each when the model has it.
    pub(crate) fn download_bytes(&self) -> u64 {
        self.size_bytes
            + self.companion().map_or(0, |companion| companion.size_bytes)
            + self
                .shared_lexicon()
                .map_or(0, |lexicon| lexicon.size_bytes)
    }

    pub(crate) fn kind(&self) -> SpeechKind {
        self.engine.kind()
    }

    /// The release asset's file name, which is also the name it is saved under.
    pub(crate) fn asset_name(&self) -> &str {
        match &self.delivery {
            Delivery::Archive { archive_name } => archive_name.as_ref(),
            Delivery::SingleFile { file_name } => file_name.as_ref(),
        }
    }

    /// True when the model is tested in LocalGenie. A Hub model is not.
    pub(crate) fn tested(&self) -> bool {
        !self.is_hub()
    }

    /// The voices a text to speech model offers. Empty for speech to text. A Hub model's speakers
    /// are named as the recipe gives them, since its speaker names are not read from the files.
    pub(crate) fn voices(&self) -> Vec<SpeechVoice> {
        self.speakers
            .iter()
            .filter_map(|(id, code)| {
                if self.is_hub() {
                    Some(SpeechVoice {
                        id: *id,
                        name: (*code).to_string(),
                        label: (*code).to_string(),
                    })
                } else {
                    self.engine.speaker_voice(*id, code)
                }
            })
            .collect()
    }

    /// The voice with this id, when the model offers one.
    pub(crate) fn voice(&self, voice_id: u32) -> Option<SpeechVoice> {
        self.voices().into_iter().find(|voice| voice.id == voice_id)
    }
}
