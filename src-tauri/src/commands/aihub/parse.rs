//! Parsing the AI Hub protobuf models into the types the webview shows: catalog entries, card
//! facts, technical details and assets.

use crate::aihub_proto::model_info::llm_details::CallToAction;
use crate::aihub_proto::model_info::technical_detail::Value;
use crate::aihub_proto::model_info::TechnicalDetail;
use crate::aihub_proto::model_release_assets::AssetDetails;
use crate::aihub_proto::{
    ModelDomain, ModelInfo, ModelLicense, ModelReleaseAssets, ModelTag, ModelUseCase, Precision,
    ReleaseManifest, Runtime,
};

use super::types::{AihubAsset, AihubCardInfo, AihubCatalogEntry, AihubDetail, AihubModelDetail};

/// Strips the proto enum prefix for display (`PRECISION_W4A16` -> `W4A16`).
pub(super) fn label(full: &str, prefix: &str) -> String {
    full.strip_prefix(prefix).unwrap_or(full).to_string()
}

/// Runtimes GenieX can run from this tab: QAIRT zips (`geniex_qairt`) and llama.cpp GGUF files.
pub(super) fn is_supported_runtime(runtime: i32) -> bool {
    runtime == Runtime::GeniexQairt as i32 || runtime == Runtime::GeniexLlamacpp as i32
}

/// Only models with a runnable asset belong in this tab. Unknown enum values become empty strings.
pub(super) fn catalog_entries(manifest: &ReleaseManifest) -> Vec<AihubCatalogEntry> {
    manifest
        .models
        .iter()
        .filter(|m| {
            m.supported_runtimes
                .iter()
                .copied()
                .any(is_supported_runtime)
        })
        .map(|m| AihubCatalogEntry {
            id: m.id.clone(),
            display_name: m.display_name.clone(),
            domain: ModelDomain::try_from(m.domain)
                .map(|v| label(v.as_str_name(), "MODEL_DOMAIN_"))
                .unwrap_or_default(),
            use_case: ModelUseCase::try_from(m.use_case)
                .map(|v| label(v.as_str_name(), "MODEL_USE_CASE_"))
                .unwrap_or_default(),
            is_quantized: m.is_quantized,
            runtimes: m
                .supported_runtimes
                .iter()
                .filter_map(|r| Runtime::try_from(*r).ok())
                .map(|r| label(r.as_str_name(), "RUNTIME_"))
                .collect(),
            chipsets: m.supported_chipsets.clone(),
            tags: tag_labels(&m.tags),
            summary: None,
        })
        .collect()
}

/// Tag enum values as labels (`MODEL_TAG_LLM` -> `LLM`). Unknown values are dropped.
pub(super) fn tag_labels(tags: &[i32]) -> Vec<String> {
    tags.iter()
        .filter_map(|t| ModelTag::try_from(*t).ok())
        .map(|t| label(t.as_str_name(), "MODEL_TAG_"))
        .collect()
}

/// Runnable assets: QAIRT zips (runtime 11) and llama.cpp GGUF files (runtime 12, a Hugging Face
/// URL), sorted by precision then chipset.
pub(super) fn model_assets(assets: &[AssetDetails]) -> Vec<AihubAsset> {
    let mut out: Vec<AihubAsset> = assets
        .iter()
        .filter(|a| is_supported_runtime(a.runtime) && !a.download_url.is_empty())
        .map(|a| AihubAsset {
            precision: Precision::try_from(a.precision)
                .map(|p| label(p.as_str_name(), "PRECISION_"))
                .unwrap_or_default(),
            chipset: a.chipset.clone().filter(|c| !c.is_empty()),
            download_url: a.download_url.clone(),
        })
        .collect();
    out.sort_by(|a, b| {
        a.precision
            .cmp(&b.precision)
            .then_with(|| a.chipset.cmp(&b.chipset))
    });
    out
}

/// Text of a technical detail value. Empty for a detail with no value set.
pub(super) fn detail_text(detail: &TechnicalDetail) -> String {
    match &detail.value {
        Some(Value::StringValue(s)) => s.clone(),
        Some(Value::IntValue(i)) => i.to_string(),
        Some(Value::FloatValue(f)) => f.to_string(),
        None => String::new(),
    }
}

/// Detail keys whose value is an explanation of a metric, not a measured figure of the model.
pub(super) const EXPLANATORY_DETAIL_KEYS: [&str; 2] = ["TTFT", "Response Rate"];

/// The model's technical details as one list. Top-level details come first, then the runtime 11/12
/// ones. A key that appears twice keeps one entry: a runtime value replaces the top-level value, and
/// between runtimes the first listed wins. Details with an empty key or value are dropped, and so
/// are the explanatory ones (`EXPLANATORY_DETAIL_KEYS`).
pub(super) fn merge_technical_details(info: &ModelInfo) -> Vec<AihubDetail> {
    let top = info.technical_details.iter().map(|d| (d, false));
    let runtime = info
        .runtime_technical_details
        .iter()
        .filter(|r| is_supported_runtime(r.runtime))
        .flat_map(|r| r.technical_details.iter())
        .map(|d| (d, true));
    // Each entry carries whether its value came from a runtime.
    let mut merged: Vec<(AihubDetail, bool)> = Vec::new();
    for (detail, from_runtime) in top.chain(runtime) {
        let value = detail_text(detail);
        if detail.key.is_empty()
            || value.is_empty()
            || EXPLANATORY_DETAIL_KEYS.contains(&detail.key.as_str())
        {
            continue;
        }
        match merged.iter_mut().find(|(m, _)| m.key == detail.key) {
            Some((existing, existing_from_runtime)) => {
                if from_runtime && !*existing_from_runtime {
                    existing.value = value;
                    *existing_from_runtime = true;
                }
            }
            None => merged.push((
                AihubDetail {
                    key: detail.key.clone(),
                    value,
                },
                from_runtime,
            )),
        }
    }
    merged.into_iter().map(|(detail, _)| detail).collect()
}

/// Card facts from the model info: the headline and the details the card shows.
pub(super) fn card_from(info: &ModelInfo) -> AihubCardInfo {
    let details = merge_technical_details(info);
    let find = |key: &str| {
        details
            .iter()
            .find(|d| d.key == key)
            .map(|d| d.value.clone())
    };
    AihubCardInfo {
        headline: info.headline.clone(),
        model_size_bytes: find("Model Size").as_deref().and_then(parse_model_size),
        quantization: find("Quantization Type"),
        input_modalities: find("Supported Input Modalities")
            .map(|v| split_list(&v))
            .unwrap_or_default(),
        output_modalities: find("Supported Output Modalities")
            .map(|v| split_list(&v))
            .unwrap_or_default(),
        context_lengths: find("Context lengths"),
        languages: find("Supported languages"),
    }
}

/// A comma-separated detail as its items (`text, image` -> `["text", "image"]`).
pub(super) fn split_list(value: &str) -> Vec<String> {
    value
        .split(',')
        .map(str::trim)
        .filter(|item| !item.is_empty())
        .map(String::from)
        .collect()
}

/// Parses a size detail such as `429 MB` or `1.2 GB` into bytes. Units are powers of 1024 (decimal
/// and binary spellings alike). `None` when the number or unit is missing or unknown.
pub(super) fn parse_model_size(text: &str) -> Option<u64> {
    let text = text.trim();
    let split = text
        .find(|c: char| !(c.is_ascii_digit() || c == '.'))
        .unwrap_or(text.len());
    let (number, unit) = text.split_at(split);
    let value: f64 = number.parse().ok()?;
    let multiplier: f64 = match unit.trim().to_ascii_uppercase().as_str() {
        "B" => 1.0,
        "KB" | "KIB" | "K" => 1024.0,
        "MB" | "MIB" | "M" => 1024.0_f64.powi(2),
        "GB" | "GIB" | "G" => 1024.0_f64.powi(3),
        "TB" | "TIB" | "T" => 1024.0_f64.powi(4),
        _ => return None,
    };
    let bytes = value * multiplier;
    // `number` is digits and dots only, so the value is finite; the bound keeps the cast in range.
    (bytes.is_finite() && bytes < u64::MAX as f64).then(|| bytes.round() as u64)
}

pub(super) fn detail_from(
    info: &ModelInfo,
    assets: Option<&ModelReleaseAssets>,
) -> AihubModelDetail {
    let non_empty = |s: &Option<String>| s.clone().filter(|v| !v.is_empty());
    AihubModelDetail {
        id: info.id.clone(),
        name: info.name.clone(),
        headline: info.headline.clone(),
        description: info.description.clone(),
        domain: ModelDomain::try_from(info.domain)
            .map(|v| label(v.as_str_name(), "MODEL_DOMAIN_"))
            .unwrap_or_default(),
        use_case: ModelUseCase::try_from(info.use_case)
            .map(|v| label(v.as_str_name(), "MODEL_USE_CASE_"))
            .unwrap_or_default(),
        license_type: ModelLicense::try_from(info.license_type)
            .map(|v| label(v.as_str_name(), "MODEL_LICENSE_"))
            .unwrap_or_default(),
        license_url: non_empty(&info.license_url),
        source_repo: non_empty(&info.source_repo),
        restrict_model_sharing: info.restrict_model_sharing,
        call_to_action: info.llm_details.as_ref().and_then(|d| {
            CallToAction::try_from(d.call_to_action)
                .ok()
                .map(|c| label(c.as_str_name(), "CALL_TO_ACTION_"))
        }),
        tags: tag_labels(&info.tags),
        technical_details: merge_technical_details(info),
        research_paper: non_empty(&info.research_paper),
        research_paper_title: non_empty(&info.research_paper_title),
        applicable_scenarios: info
            .applicable_scenarios
            .iter()
            .filter(|s| !s.is_empty())
            .cloned()
            .collect(),
        genie_compatible: info.llm_details.as_ref().map(|d| d.genie_compatible),
        geniex_llamacpp_compatible: info
            .llm_details
            .as_ref()
            .map(|d| d.geniex_llamacpp_compatible),
        assets: assets.map(|a| model_assets(&a.assets)),
    }
}
