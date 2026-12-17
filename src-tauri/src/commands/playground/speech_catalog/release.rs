//! sherpa-onnx release assets: the tags they come from, the allowlist of URLs a download may use,
//! and the URLs themselves.

use super::engine::Companion;
use super::recipe::SpeechRecipe;
use crate::commands::download::validate_file_name;
use crate::commands::playground::audio_catalog;

/// The id prefix of a Hub speech model: `hub:<asset name without .tar.bz2>`. Its folder is the part
/// after the prefix. Curated ids never start with it.
pub(crate) const HUB_ID_PREFIX: &str = "hub:";

/// The folder under the models root that holds every speech model and its files.
pub(crate) const REPO_DIR: &str = "k2-fsa--sherpa-onnx";
/// Where the release assets are downloaded from. Only the tags in `ALLOWED_RELEASES` are allowed.
pub(crate) const RELEASE_PREFIX: &str = "https://github.com/k2-fsa/sherpa-onnx/releases/download/";
/// The sherpa-onnx repo, as `owner/name`, and the page of its speech recognition release.
pub(crate) const SHERPA_REPO: &str = "k2-fsa/sherpa-onnx";
pub(crate) const SPEECH_RECOGNITION_PAGE: &str =
    "https://github.com/k2-fsa/sherpa-onnx/releases/tag/asr-models";
pub(crate) const SPEECH_RECOGNITION_TAG: &str = "asr-models";
/// The release tag of the sherpa-onnx text to speech models.
pub(crate) const SPEECH_SYNTHESIS_TAG: &str = "tts-models";

/// Release tag of the vocoder files a Matcha model needs next to its acoustic model.
pub(crate) const VOCODER_TAG: &str = "vocoder-models";

/// The release tags a model may be downloaded from, each with the file endings it may publish.
/// Anything else is refused.
pub(crate) const ALLOWED_RELEASES: &[(&str, &[&str])] = &[
    (SPEECH_RECOGNITION_TAG, &[ARCHIVE_ENDING]),
    (SPEECH_SYNTHESIS_TAG, &[ARCHIVE_ENDING, TEXT_ENDING]),
    (
        audio_catalog::SPEECH_ENHANCEMENT_TAG,
        &[ONNX_ENDING, ARCHIVE_ENDING],
    ),
    (
        audio_catalog::SOURCE_SEPARATION_TAG,
        &[ONNX_ENDING, ARCHIVE_ENDING],
    ),
    (VOCODER_TAG, &[ONNX_ENDING]),
];
pub(crate) const ARCHIVE_ENDING: &str = ".tar.bz2";
pub(crate) const ONNX_ENDING: &str = ".onnx";
/// A plain text file, such as the lexicon a Kitten model reads.
pub(crate) const TEXT_ENDING: &str = ".txt";

/// The page of a sherpa-onnx release tag, which is where a Hub model's link goes.
pub(crate) fn release_page(tag: &str) -> &'static str {
    match tag {
        SPEECH_SYNTHESIS_TAG => "https://github.com/k2-fsa/sherpa-onnx/releases/tag/tts-models",
        audio_catalog::SPEECH_ENHANCEMENT_TAG => {
            "https://github.com/k2-fsa/sherpa-onnx/releases/tag/speech-enhancement-models"
        }
        audio_catalog::SOURCE_SEPARATION_TAG => {
            "https://github.com/k2-fsa/sherpa-onnx/releases/tag/source-separation-models"
        }
        _ => SPEECH_RECOGNITION_PAGE,
    }
}

/// The GitHub release asset the download is fetched from.
pub(crate) fn download_url(recipe: &SpeechRecipe) -> String {
    format!(
        "{RELEASE_PREFIX}{}/{}",
        recipe.release_tag,
        recipe.asset_name()
    )
}

/// The GitHub release asset a companion file is fetched from.
pub(crate) fn companion_url(companion: Companion) -> String {
    format!(
        "{RELEASE_PREFIX}{}/{}",
        companion.release_tag, companion.file_name
    )
}

/// True for a release asset of `k2-fsa/sherpa-onnx` under one of the `ALLOWED_RELEASES` tags, with
/// a file name that ends in one of that tag's endings and nothing else in the path. Every other URL
/// is refused.
pub(crate) fn is_allowed_speech_url(url: &str) -> bool {
    let Some(path) = url.strip_prefix(RELEASE_PREFIX) else {
        return false;
    };
    let Some((tag, file)) = path.split_once('/') else {
        return false;
    };
    let Some((_, endings)) = ALLOWED_RELEASES.iter().find(|(allowed, _)| *allowed == tag) else {
        return false;
    };
    endings.iter().any(|ending| file.ends_with(ending)) && validate_file_name(file).is_ok()
}
