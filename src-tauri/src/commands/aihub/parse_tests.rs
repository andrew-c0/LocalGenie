use prost::Message;

use super::parse::{
    card_from, catalog_entries, detail_from, merge_technical_details, model_assets,
    parse_model_size, split_list,
};
use crate::aihub_proto::model_info::technical_detail::Value;
use crate::aihub_proto::model_info::RuntimeTechnicalDetails;
use crate::aihub_proto::model_info::TechnicalDetail;
use crate::aihub_proto::model_release_assets::AssetDetails;
use crate::aihub_proto::{
    ManifestModelEntry, ModelInfo, ModelReleaseAssets, ModelTag, Precision, ReleaseManifest,
    Runtime,
};

const QWEN_INFO: &[u8] = include_bytes!("../../../testdata/aihub/qwen3_0_6b-info.pb");

fn asset(precision: Precision, runtime: Runtime, chipset: Option<&str>, url: &str) -> AssetDetails {
    AssetDetails {
        precision: precision as i32,
        runtime: runtime as i32,
        chipset: chipset.map(String::from),
        download_url: url.to_string(),
        tool_versions: None,
        s3_key: None,
    }
}

#[test]
fn model_assets_keep_qairt_and_gguf_and_skip_empty_urls() {
    let assets = vec![
        asset(
            Precision::W4a16,
            Runtime::GeniexQairt,
            Some("chip_b"),
            "https://h/b.zip",
        ),
        asset(
            Precision::W4a16,
            Runtime::GeniexQairt,
            None,
            "https://h/u.zip",
        ),
        asset(
            Precision::Q40,
            Runtime::GeniexLlamacpp,
            None,
            "https://h/g.zip",
        ),
        asset(Precision::W8a16, Runtime::GeniexQairt, Some("chip_a"), ""),
    ];
    let out = model_assets(&assets);
    // The empty URL is dropped; the GGUF is kept beside the two zips.
    assert_eq!(out.len(), 3);
    assert!(out.iter().any(|a| a.download_url == "https://h/g.zip"));
    assert!(!out.iter().any(|a| a.download_url.is_empty()));
    let w4 = out
        .iter()
        .filter(|a| a.precision == "W4A16")
        .collect::<Vec<_>>();
    assert_eq!(w4.len(), 2);
    assert_eq!(w4[0].chipset, None);
    assert_eq!(w4[1].chipset.as_deref(), Some("chip_b"));
}

#[test]
fn catalog_lists_qairt_and_gguf_models_only() {
    let manifest = ReleaseManifest {
        version: "0.65.0".into(),
        platform_url: String::new(),
        models: vec![
            ManifestModelEntry {
                id: "qwen".into(),
                display_name: "Qwen".into(),
                supported_runtimes: vec![
                    Runtime::GeniexQairt as i32,
                    Runtime::GeniexLlamacpp as i32,
                ],
                tags: vec![ModelTag::Llm as i32],
                ..Default::default()
            },
            ManifestModelEntry {
                id: "gguf_only".into(),
                supported_runtimes: vec![Runtime::GeniexLlamacpp as i32],
                ..Default::default()
            },
        ],
    };
    let entries = catalog_entries(&manifest);
    assert_eq!(entries.len(), 2);
    assert_eq!(entries[0].id, "qwen");
    assert_eq!(entries[0].runtimes, vec!["GENIEX_QAIRT", "GENIEX_LLAMACPP"]);
    assert_eq!(entries[0].tags, vec!["LLM"]);
    assert_eq!(entries[1].id, "gguf_only");
}

#[test]
fn manifest_round_trips_through_generated_types() {
    let manifest = ReleaseManifest {
        version: "0.65.0".into(),
        platform_url: "https://h/p.pb".into(),
        models: vec![ManifestModelEntry {
            id: "m".into(),
            ..Default::default()
        }],
    };
    let bytes = manifest.encode_to_vec();
    let back = ReleaseManifest::decode(bytes.as_slice()).expect("decode");
    assert_eq!(back, manifest);
}

#[test]
fn bad_bytes_are_an_error_not_a_panic() {
    assert!(ReleaseManifest::decode(&[0xff, 0xff, 0xff][..]).is_err());
    assert!(ModelInfo::decode(&[0x0a, 0xff][..]).is_err());
}

#[test]
fn real_qwen_info_decodes_with_detail_fields() {
    let info = ModelInfo::decode(QWEN_INFO).expect("qwen info.pb decodes");
    assert_eq!(info.id, "qwen3_0_6b");
    let assets = ModelReleaseAssets {
        model_id: info.id.clone(),
        assets: vec![asset(
            Precision::W4a16,
            Runtime::GeniexQairt,
            None,
            "https://h/q.zip",
        )],
        ..Default::default()
    };
    let detail = detail_from(&info, Some(&assets));
    assert_eq!(detail.id, "qwen3_0_6b");
    assert!(!detail.name.is_empty());
    assert_eq!(detail.assets.as_ref().map(Vec::len), Some(1));
    assert_eq!(detail.domain, "GENERATIVE_AI");
}

#[test]
fn missing_release_assets_keep_the_model_info() {
    let info = ModelInfo::decode(QWEN_INFO).expect("qwen info.pb decodes");
    let detail = detail_from(&info, None);
    assert_eq!(detail.id, "qwen3_0_6b");
    assert!(!detail.name.is_empty());
    assert_eq!(detail.assets, None);
}

fn detail(key: &str, value: &str) -> TechnicalDetail {
    TechnicalDetail {
        key: key.into(),
        value: Some(Value::StringValue(value.into())),
    }
}

fn runtime_block(runtime: Runtime, details: Vec<TechnicalDetail>) -> RuntimeTechnicalDetails {
    RuntimeTechnicalDetails {
        runtime: runtime as i32,
        technical_details: details,
    }
}

#[test]
fn model_size_parses_units_as_powers_of_1024() {
    let mb = 1024 * 1024;
    assert_eq!(parse_model_size("429 MB"), Some(429 * mb));
    assert_eq!(parse_model_size("429MB"), Some(429 * mb));
    assert_eq!(parse_model_size("  429 mib "), Some(429 * mb));
    assert_eq!(parse_model_size("1 GB"), Some(1 << 30));
    assert_eq!(parse_model_size("1.5 KB"), Some(1536));
    assert_eq!(parse_model_size("512 KB"), Some(512 * 1024));
    assert_eq!(parse_model_size("2 TB"), Some(2 << 40));
    assert_eq!(parse_model_size("100 B"), Some(100));
    assert_eq!(
        parse_model_size("1.2 GB"),
        Some((1.2 * 1073741824.0_f64).round() as u64)
    );
}

#[test]
fn model_size_is_none_when_unparsable() {
    for text in [
        "",
        "MB",
        "429",
        "429 parsecs",
        "-3 MB",
        "1.2.3 GB",
        "1e3 MB",
        "NaN MB",
        "1,234 MB",
        "99999999 TB",
    ] {
        assert_eq!(parse_model_size(text), None, "{text:?}");
    }
}

#[test]
fn split_list_splits_on_commas_and_trims() {
    assert_eq!(
        split_list("text, image ,audio"),
        vec!["text", "image", "audio"]
    );
    assert_eq!(split_list("text"), vec!["text"]);
    assert!(split_list("").is_empty());
    assert!(split_list(" , ").is_empty());
}

#[test]
fn runtime_detail_overrides_top_level_and_first_runtime_wins() {
    let info = ModelInfo {
        technical_details: vec![
            detail("Model Size", "1 MB"),
            detail("Top Only", "kept"),
            detail("Empty", ""),
        ],
        runtime_technical_details: vec![
            // Runtime 11 comes first, so its value wins over runtime 12's.
            runtime_block(
                Runtime::GeniexQairt,
                vec![detail("Model Size", "2 MB"), detail("Runtime Only", "x")],
            ),
            runtime_block(Runtime::GeniexLlamacpp, vec![detail("Model Size", "3 MB")]),
            // A runtime outside 11/12 is ignored.
            runtime_block(Runtime::Unspecified, vec![detail("Other", "no")]),
        ],
        ..Default::default()
    };
    let merged = merge_technical_details(&info);
    let pairs: Vec<(&str, &str)> = merged
        .iter()
        .map(|d| (d.key.as_str(), d.value.as_str()))
        .collect();
    assert_eq!(
        pairs,
        vec![
            ("Model Size", "2 MB"),
            ("Top Only", "kept"),
            ("Runtime Only", "x"),
        ]
    );
}

#[test]
fn non_text_detail_values_are_formatted() {
    let info = ModelInfo {
        technical_details: vec![
            TechnicalDetail {
                key: "Count".into(),
                value: Some(Value::IntValue(42)),
            },
            TechnicalDetail {
                key: "Ratio".into(),
                value: Some(Value::FloatValue(0.5)),
            },
            TechnicalDetail {
                key: "Unset".into(),
                value: None,
            },
        ],
        ..Default::default()
    };
    let merged = merge_technical_details(&info);
    assert_eq!(merged.len(), 2);
    assert_eq!(merged[0].value, "42");
    assert_eq!(merged[1].value, "0.5");
}

#[test]
fn real_qwen_info_gives_the_card_summary() {
    let info = ModelInfo::decode(QWEN_INFO).expect("qwen info.pb decodes");
    let card = card_from(&info);
    assert!(!card.headline.is_empty());
    assert_eq!(card.model_size_bytes, Some(429 * 1024 * 1024));
    assert_eq!(card.quantization.as_deref(), Some("Q4_0 (GGUF)"));
    assert_eq!(card.input_modalities, vec!["text"]);
    assert_eq!(card.output_modalities, vec!["text"]);
    assert_eq!(card.context_lengths.as_deref(), Some("512, 1024, 4096"));
    assert_eq!(
        card.languages.as_deref(),
        Some("100+ languages and dialects.")
    );
}

#[test]
fn real_qwen_info_gives_the_detail_fields() {
    let info = ModelInfo::decode(QWEN_INFO).expect("qwen info.pb decodes");
    let detail = detail_from(&info, None);
    assert_eq!(detail.tags, vec!["LLM", "GENERATIVE_AI"]);
    assert_eq!(detail.genie_compatible, Some(true));
    assert_eq!(detail.geniex_llamacpp_compatible, Some(true));
    assert_eq!(
        detail.research_paper.as_deref(),
        Some("https://arxiv.org/abs/2505.09388")
    );
    assert_eq!(
        detail.research_paper_title.as_deref(),
        Some("Qwen3 Technical Report")
    );
    assert_eq!(
        detail.applicable_scenarios,
        vec!["Dialogue", "Content Generation", "Customer Support"]
    );
    let size = detail
        .technical_details
        .iter()
        .find(|d| d.key == "Model Size")
        .map(|d| d.value.as_str());
    assert_eq!(size, Some("429 MB"));
    // The explanations of TTFT and Response Rate are not model stats and are dropped.
    assert!(!detail
        .technical_details
        .iter()
        .any(|d| d.key == "TTFT" || d.key == "Response Rate"));
}

#[test]
fn llm_compatibility_is_none_without_llm_details() {
    let info = ModelInfo::default();
    let detail = detail_from(&info, None);
    assert_eq!(detail.genie_compatible, None);
    assert_eq!(detail.geniex_llamacpp_compatible, None);
    assert!(detail.tags.is_empty());
}
