//! The listing of the speech models for the Playground: each model with its download state.

use std::path::Path;

use serde::Serialize;

use super::engine::SpeechKind;
use super::files::is_downloaded;
use super::recipe::SpeechRecipe;
use super::speakers::SpeechVoice;
use crate::commands::playground::model_links::ModelLinks;

/// A speech model as the Playground lists it, with its download state.
#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SpeechModel {
    pub id: String,
    pub kind: SpeechKind,
    pub name: String,
    pub description: &'static str,
    pub license: &'static str,
    pub license_url: &'static str,
    /// The whole download in bytes, the companion file included.
    pub size_bytes: u64,
    pub languages: Vec<&'static str>,
    pub downloaded: bool,
    pub voices: Vec<SpeechVoice>,
    /// True for a voice cloning model: a synthesis needs a reference recording, and `voices` is empty.
    pub needs_reference: bool,
    pub links: ModelLinks,
    /// False for a Hub model, which is not tested in LocalGenie.
    pub tested: bool,
    /// The release asset the model is downloaded from.
    pub asset_name: String,
}

/// The listing entry for `recipe`, checking its files under `models_root`.
pub(crate) fn describe(recipe: &SpeechRecipe, models_root: &Path) -> SpeechModel {
    SpeechModel {
        id: recipe.id.to_string(),
        kind: recipe.kind(),
        name: recipe.name.to_string(),
        tested: recipe.tested(),
        asset_name: recipe.asset_name().to_string(),
        description: recipe.description,
        license: recipe.license,
        license_url: recipe.license_url,
        size_bytes: recipe.download_bytes(),
        languages: recipe.languages.to_vec(),
        downloaded: is_downloaded(recipe, models_root),
        voices: recipe.voices(),
        needs_reference: recipe.needs_reference(),
        links: recipe.links,
    }
}
