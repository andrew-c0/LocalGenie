//! The types the AI Hub commands return to the webview.

use serde::Serialize;

/// One row of the catalog list. Only QAIRT models appear (see `catalog_entries`).
#[derive(Debug, Clone, Serialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct AihubCatalogEntry {
    pub id: String,
    pub display_name: String,
    pub domain: String,
    pub use_case: String,
    pub is_quantized: bool,
    pub runtimes: Vec<String>,
    pub chipsets: Vec<String>,
    pub tags: Vec<String>,
    /// From the model's info file. `None` when that file could not be read; the row still shows.
    pub summary: Option<AihubCardInfo>,
}

/// The few facts a catalog card shows, parsed from the model's info file.
#[derive(Debug, Clone, Serialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct AihubCardInfo {
    pub headline: String,
    /// The "Model Size" detail in bytes. `None` when absent or not parsable.
    pub model_size_bytes: Option<u64>,
    /// The "Quantization Type" detail, as AI Hub writes it (e.g. `Q4_0 (GGUF)`).
    pub quantization: Option<String>,
    pub input_modalities: Vec<String>,
    pub output_modalities: Vec<String>,
    /// The "Context lengths" detail as text (e.g. `512, 1024, 4096`).
    pub context_lengths: Option<String>,
    /// The "Supported languages" detail as text.
    pub languages: Option<String>,
}

/// One technical detail of a model, value as text (e.g. "Model Size" = "429 MB").
#[derive(Debug, Clone, Serialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct AihubDetail {
    pub key: String,
    pub value: String,
}

/// One QAIRT asset (a zip) for a model.
#[derive(Debug, Clone, Serialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct AihubAsset {
    pub precision: String,
    /// `None` for an asset that is not tied to one chipset.
    pub chipset: Option<String>,
    pub download_url: String,
}

/// Model info plus its QAIRT assets.
#[derive(Debug, Clone, Serialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct AihubModelDetail {
    pub id: String,
    pub name: String,
    pub headline: String,
    pub description: String,
    pub domain: String,
    pub use_case: String,
    pub license_type: String,
    pub license_url: Option<String>,
    pub source_repo: Option<String>,
    pub restrict_model_sharing: bool,
    pub call_to_action: Option<String>,
    pub tags: Vec<String>,
    /// Technical details: the top-level ones, plus the runtime 11/12 ones (see `merge_technical_details`).
    pub technical_details: Vec<AihubDetail>,
    pub research_paper: Option<String>,
    pub research_paper_title: Option<String>,
    pub applicable_scenarios: Vec<String>,
    /// Genie (QNN context binary) support. `None` when the model has no LLM details.
    pub genie_compatible: Option<bool>,
    /// GenieX llama.cpp (GGUF) support. `None` when the model has no LLM details.
    pub geniex_llamacpp_compatible: Option<bool>,
    /// `None` when the release assets could not be read; the model info is still returned.
    pub assets: Option<Vec<AihubAsset>>,
}
