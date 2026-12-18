use super::execute::*;
use super::keywords::*;
use super::persist::*;
use super::plan::*;
use super::sampler::*;
use super::stream::*;
use crate::commands::attachments::{AttachmentFile, AttachmentKind};
use crate::commands::system_usage::SystemUsage;
use crate::entities::{benchmark_prompt, benchmark_run, benchmark_suite};
use sea_orm::EntityTrait;
use serde_json::json;
use std::time::Instant;

use super::super::benchmark_files::tests::TempStore;
use super::*;

#[test]
fn a_model_matches_with_or_without_org_and_precision() {
    assert!(same_model(
        "unsloth/Qwen3.5-0.8B-GGUF",
        "unsloth/Qwen3.5-0.8B-GGUF"
    ));
    assert!(same_model(
        "unsloth/Qwen3.5-0.8B-GGUF:Q4_K_M",
        "unsloth/Qwen3.5-0.8B-GGUF"
    ));
    assert!(same_model("unsloth/Qwen3.5-0.8B-GGUF", "Qwen3.5-0.8B-GGUF"));
    assert!(!same_model(
        "unsloth/Qwen3.5-0.8B-GGUF",
        "unsloth/Qwen3.5-2B-GGUF"
    ));
}

#[test]
fn keywords_match_whole_words_ignoring_case() {
    let keywords = vec!["Paris".to_string()];
    assert_eq!(
        evaluate_keywords("The capital is paris.", &keywords, "all").passed,
        Some(true)
    );
    assert_eq!(
        evaluate_keywords("It is Parisian.", &keywords, "all").passed,
        Some(false)
    );
}

#[test]
fn all_needs_every_keyword_and_any_needs_one() {
    let keywords = vec!["red".to_string(), "blue".to_string()];
    let one = evaluate_keywords("only red here", &keywords, "all");
    assert_eq!(one.passed, Some(false));
    assert_eq!(one.matched, Some(1));
    assert_eq!(one.expected, Some(2));
    assert_eq!(
        evaluate_keywords("only red here", &keywords, "any").passed,
        Some(true)
    );
    assert_eq!(
        evaluate_keywords("red and blue", &keywords, "all").passed,
        Some(true)
    );
}

#[test]
fn phrase_keywords_match_across_a_space() {
    let keywords = vec!["New York".to_string()];
    assert_eq!(
        evaluate_keywords("Flying to new york tomorrow", &keywords, "any").passed,
        Some(true)
    );
}

#[test]
fn no_keywords_means_no_result() {
    let result = evaluate_keywords("anything", &[], "all");
    assert_eq!(result.passed, None);
    assert_eq!(result.expected, None);
}

#[test]
fn a_keyword_at_the_end_of_the_reply_matches() {
    let keywords = vec!["Paris".to_string()];
    assert_eq!(
        evaluate_keywords("Paris", &keywords, "any").passed,
        Some(true)
    );
}

#[tokio::test]
async fn completed_run_counts_suite_and_prompts_and_an_edit_resets_them() {
    use super::super::benchmark_files::tests::TempStore;
    use super::super::benchmark_prompts::save_prompt;
    use super::super::benchmark_suites::save_suite;
    use crate::commands::benchmark_prompts::BenchmarkPromptInput;
    use crate::commands::benchmark_suites::{BenchmarkSuiteInput, BenchmarkSuiteStepInput};

    let store = TempStore::new("runner-counters");
    let db = store.db().await;
    let prompt = BenchmarkPromptInput {
        id: "p1".into(),
        name: "Capital".into(),
        description: None,
        text: "What is the capital of France?".into(),
        match_rule: "any".into(),
        keywords: vec![],
        file_ids: vec![],
    };
    save_prompt(&db, &store.root(), prompt.clone())
        .await
        .expect("prompt");
    save_suite(
        &db,
        &store.root(),
        BenchmarkSuiteInput {
            id: "s1".into(),
            name: "Smoke".into(),
            description: None,
            mode: "independent".into(),
            warmup_runs: 0,
            repetitions: 1,
            steps: vec![BenchmarkSuiteStepInput {
                id: "st1".into(),
                prompt_id: "p1".into(),
                file_ids: vec![],
            }],
        },
    )
    .await
    .expect("suite");

    let plan = Plan {
        suite_id: "s1".into(),
        suite_name: "Smoke".into(),
        mode: "independent".into(),
        warmup_runs: 0,
        repetitions: 1,
        steps: vec![],
        prompt_ids: vec!["p1".into()],
    };
    let request = StartRunRequest {
        run_id: "r1".into(),
        suite_id: "s1".into(),
        model_name: "org/model".into(),
        compute: "npu".into(),
        port: 18181,
        temperature: 0.2,
        top_p: 0.9,
        max_tokens: 64,
        load: None,
    };
    create_run_row(
        &db,
        &request,
        &plan,
        &super::super::power::PowerState::default(),
        &RunSetup::default(),
    )
    .await
    .expect("run row");
    let done = RunResult {
        status: "completed",
        error: None,
        total_memory: Some(16),
    };
    finish_run(&db, "r1", &plan, &done).await.expect("finish");

    let suite = benchmark_suite::Entity::find_by_id("s1")
        .one(&db)
        .await
        .expect("query")
        .expect("suite");
    let prompt_row = benchmark_prompt::Entity::find_by_id("p1")
        .one(&db)
        .await
        .expect("query")
        .expect("prompt");
    assert_eq!(suite.run_count, 1);
    assert_eq!(prompt_row.run_count, 1);

    // Saving the prompt is an edit: its counter starts again.
    save_prompt(&db, &store.root(), prompt)
        .await
        .expect("edit prompt");
    let prompt_row = benchmark_prompt::Entity::find_by_id("p1")
        .one(&db)
        .await
        .expect("query")
        .expect("prompt");
    assert_eq!(prompt_row.run_count, 0);
}

/// A database with the suite "s1" saved, and the plan that runs it.
async fn saved_suite_plan(store: &TempStore) -> (DatabaseConnection, Plan) {
    use crate::commands::benchmark_prompts::{save_prompt, BenchmarkPromptInput};
    use crate::commands::benchmark_suites::{
        save_suite, BenchmarkSuiteInput, BenchmarkSuiteStepInput,
    };

    let db = store.db().await;
    save_prompt(
        &db,
        &store.root(),
        BenchmarkPromptInput {
            id: "p1".into(),
            name: "Capital".into(),
            description: None,
            text: "What is the capital of France?".into(),
            match_rule: "any".into(),
            keywords: vec![],
            file_ids: vec![],
        },
    )
    .await
    .expect("prompt");
    save_suite(
        &db,
        &store.root(),
        BenchmarkSuiteInput {
            id: "s1".into(),
            name: "Smoke".into(),
            description: None,
            mode: "independent".into(),
            warmup_runs: 0,
            repetitions: 1,
            steps: vec![BenchmarkSuiteStepInput {
                id: "st1".into(),
                prompt_id: "p1".into(),
                file_ids: vec![],
            }],
        },
    )
    .await
    .expect("suite");
    let plan = Plan {
        suite_id: "s1".into(),
        suite_name: "Smoke".into(),
        mode: "independent".into(),
        warmup_runs: 0,
        repetitions: 1,
        steps: vec![],
        prompt_ids: vec!["p1".into()],
    };
    (db, plan)
}

#[tokio::test]
async fn a_plan_keeps_the_step_and_keyword_order() {
    use crate::commands::benchmark_prompts::{save_prompt, BenchmarkPromptInput};
    use crate::commands::benchmark_suites::{
        save_suite, BenchmarkSuiteInput, BenchmarkSuiteStepInput,
    };

    let store = TempStore::new("runner-plan-order");
    let db = store.db().await;
    let prompts = [("p1", vec!["zeta", "alpha"]), ("p2", vec!["mid"])];
    for (id, keywords) in prompts {
        let input = BenchmarkPromptInput {
            id: id.into(),
            name: id.into(),
            description: None,
            text: format!("Text of {id}"),
            match_rule: "any".into(),
            keywords: keywords.into_iter().map(String::from).collect(),
            file_ids: vec![],
        };
        save_prompt(&db, &store.root(), input)
            .await
            .expect("prompt");
    }
    let step = |id: &str, prompt_id: &str| BenchmarkSuiteStepInput {
        id: id.into(),
        prompt_id: prompt_id.into(),
        file_ids: vec![],
    };
    let suite = BenchmarkSuiteInput {
        id: "s1".into(),
        name: "Order".into(),
        description: None,
        mode: "independent".into(),
        warmup_runs: 0,
        repetitions: 1,
        steps: vec![step("st1", "p2"), step("st2", "p1")],
    };
    save_suite(&db, &store.root(), suite).await.expect("suite");

    let plan = build_plan(&db, "s1").await.expect("plan");
    let names: Vec<&str> = plan.steps.iter().map(|s| s.prompt_name.as_str()).collect();
    assert_eq!(names, ["p2", "p1"]);
    assert_eq!(plan.steps[0].keywords, ["mid"]);
    assert_eq!(plan.steps[1].keywords, ["zeta", "alpha"]);
    assert_eq!(plan.prompt_ids, ["p2", "p1"]);
}

fn start_request(load: Option<ModelLoadParams>) -> StartRunRequest {
    StartRunRequest {
        run_id: "r1".into(),
        suite_id: "s1".into(),
        model_name: "org/model:W4A16".into(),
        compute: "npu".into(),
        port: 18181,
        temperature: 0.2,
        top_p: 0.9,
        max_tokens: 64,
        load,
    }
}

async fn run_row(db: &DatabaseConnection) -> benchmark_run::Model {
    benchmark_run::Entity::find_by_id("r1")
        .one(db)
        .await
        .expect("query")
        .expect("run row")
}

#[tokio::test]
async fn run_row_records_the_load_settings_and_the_setup() {
    let store = TempStore::new("runner-config");
    let (db, plan) = saved_suite_plan(&store).await;
    let load = ModelLoadParams {
        nctx: Some(4096),
        ngl: Some(99),
        power_mode: Some("burst".into()),
        spec_type: Some("ngram".into()),
        spec_draft_model: Some(String::new()),
        spec_n_max: Some(16),
        spec_n_min: Some(2),
        spec_p_min: Some(0.75),
        ..Default::default()
    };
    let setup = RunSetup {
        precision: Some("W4A16".into()),
        geniex_version: Some("0.3.17".into()),
        chipset: Some("Snapdragon X Elite".into()),
        total_memory_bytes: Some(34_000_000_000),
    };
    create_run_row(
        &db,
        &start_request(Some(load)),
        &plan,
        &super::super::power::PowerState::default(),
        &setup,
    )
    .await
    .expect("run row");

    let row = run_row(&db).await;
    assert_eq!(row.precision.as_deref(), Some("W4A16"));
    assert_eq!(row.nctx, Some(4096));
    assert_eq!(row.ngl, Some(99));
    assert_eq!(row.power_mode.as_deref(), Some("burst"));
    assert_eq!(row.spec_type.as_deref(), Some("ngram"));
    assert_eq!(
        row.spec_draft_model, None,
        "an empty draft model is no draft model"
    );
    assert_eq!(row.spec_n_max, Some(16));
    assert_eq!(row.spec_n_min, Some(2));
    assert_eq!(row.spec_p_min, Some(0.75));
    assert_eq!(row.config_recorded, Some(true));
    assert_eq!(row.geniex_version.as_deref(), Some("0.3.17"));
    assert_eq!(row.chipset.as_deref(), Some("Snapdragon X Elite"));
    assert_eq!(row.total_memory_bytes, Some(34_000_000_000));
}

#[tokio::test]
async fn run_row_without_load_or_setup_leaves_the_unknowns_empty() {
    let store = TempStore::new("runner-config-empty");
    let (db, plan) = saved_suite_plan(&store).await;
    create_run_row(
        &db,
        &start_request(None),
        &plan,
        &super::super::power::PowerState::default(),
        &RunSetup::default(),
    )
    .await
    .expect("run row");

    let row = run_row(&db).await;
    assert_eq!(row.nctx, None);
    assert_eq!(row.ngl, None);
    assert_eq!(row.spec_type, None);
    assert_eq!(row.spec_p_min, None);
    assert_eq!(row.precision, None);
    assert_eq!(row.geniex_version, None);
    assert_eq!(row.chipset, None);
    assert_eq!(row.total_memory_bytes, None);
    assert_eq!(
        row.config_recorded,
        Some(true),
        "the run still records that its config was saved"
    );
}

#[tokio::test]
async fn finish_keeps_the_memory_read_at_start_when_nothing_was_sampled() {
    let store = TempStore::new("runner-memory");
    let (db, plan) = saved_suite_plan(&store).await;
    let setup = RunSetup {
        total_memory_bytes: Some(16_000),
        ..Default::default()
    };
    create_run_row(
        &db,
        &start_request(None),
        &plan,
        &super::super::power::PowerState::default(),
        &setup,
    )
    .await
    .expect("run row");
    let result = RunResult {
        status: "cancelled",
        error: None,
        total_memory: None,
    };
    finish_run(&db, "r1", &plan, &result).await.expect("finish");

    let row = run_row(&db).await;
    assert_eq!(row.status, "cancelled");
    assert_eq!(row.total_memory_bytes, Some(16_000));
}

#[test]
fn run_precision_comes_from_the_picked_name_then_the_server_id() {
    assert_eq!(
        run_precision("org/model:W4A16", "model:W8A16").as_deref(),
        Some("W4A16")
    );
    assert_eq!(
        run_precision("org/model", "org/model:W8A16").as_deref(),
        Some("W8A16")
    );
    assert_eq!(run_precision("org/model", "org/model"), None);
}

#[test]
fn stream_reader_collects_text_timing_and_usage() {
    let mut reader = StreamReader::new(Instant::now());
    reader.push(b"data: {\"choices\":[{\"delta\":{\"content\":\"Par\"}}]}\n\n");
    reader.push(b"data: {\"choices\":[{\"delta\":{\"content\":\"is\"}}]}\ndata: {\"usage\":{\"prompt_tokens\":7,\"completion_tokens\":2},\"choices\":[]}\n");
    reader.push(b"data: [DONE]\n");
    let out = reader.finish();
    assert_eq!(out.output, "Paris");
    assert!(out.ttft_ms.is_some());
    assert_eq!(out.prompt_tokens, Some(7));
    assert_eq!(out.completion_tokens, Some(2));
}

#[test]
fn stream_reader_handles_a_line_split_across_chunks() {
    let mut reader = StreamReader::new(Instant::now());
    reader.push(b"data: {\"choices\":[{\"delta\":{\"con");
    reader.push(b"tent\":\"Hi\"}}]}\n");
    assert_eq!(reader.finish().output, "Hi");
}

#[test]
fn stream_without_usage_falls_back_to_chunk_count() {
    let mut reader = StreamReader::new(Instant::now());
    reader.push(b"data: {\"choices\":[{\"delta\":{\"content\":\"a\"}}]}\n");
    reader.push(b"data: {\"choices\":[{\"delta\":{\"content\":\"b\"}}]}\n");
    let out = reader.finish();
    assert_eq!(out.output, "ab");
    assert_eq!(out.completion_tokens, None);
}

#[test]
fn stream_reader_reads_crlf_lines_and_a_final_line_without_newline() {
    let mut reader = StreamReader::new(Instant::now());
    reader.push(b"data: {\"choices\":[{\"delta\":{\"content\":\"A\"}}]}\r\n");
    reader.push(b"data: {\"choices\":[{\"delta\":{\"content\":\"B\"}}]}");
    assert_eq!(reader.finish().output, "AB");
}

#[test]
fn stream_reader_drops_a_line_over_the_cap_and_reads_the_next() {
    let mut reader = StreamReader::new(Instant::now());
    let huge = vec![b'x'; crate::commands::sse::MAX_LINE_BYTES + 1];
    reader.push(&huge);
    reader.push(b"\ndata: {\"choices\":[{\"delta\":{\"content\":\"ok\"}}]}\n");
    assert_eq!(reader.finish().output, "ok");
}

#[test]
fn user_message_inlines_text_and_wraps_media_as_parts() {
    let step = PlanStep {
        prompt_name: "P".into(),
        prompt_text: "Summarise.".into(),
        keywords: vec![],
        match_rule: "any".into(),
        attachments: vec![AttachmentFile {
            kind: AttachmentKind::Text,
            name: "a.txt".into(),
            path: String::new(),
            size: 2,
            mime: None,
            data: None,
            text: Some("hi".into()),
        }],
        files: vec![],
    };
    let message = user_message(&step);
    assert_eq!(
        message["content"],
        json!("Summarise.\n\n--- file: a.txt ---\nhi")
    );

    let with_image = PlanStep {
        attachments: vec![AttachmentFile {
            kind: AttachmentKind::Image,
            name: "dot.png".into(),
            path: String::new(),
            size: 4,
            mime: Some("image/png".into()),
            data: Some("QUJD".into()),
            text: None,
        }],
        ..step
    };
    let parts = user_message(&with_image)["content"].clone();
    assert_eq!(parts[0]["type"], "text");
    assert_eq!(parts[1]["image_url"]["url"], "data:image/png;base64,QUJD");
}

fn sample(model: Option<u64>, used: u64, cpu: f64, gpu: Option<f64>) -> SystemUsage {
    SystemUsage {
        cpu,
        gpu,
        npu: None,
        memory_used_bytes: used,
        memory_total_bytes: 100,
        model_memory_bytes: model,
    }
}

#[test]
fn resource_summary_takes_peaks_and_averages() {
    let summary = summarize(&[
        sample(Some(10), 40, 20.0, Some(10.0)),
        sample(Some(30), 60, 40.0, None),
    ]);
    assert_eq!(summary.peak_model_memory, Some(30));
    assert_eq!(summary.avg_model_memory, Some(20));
    assert_eq!(summary.peak_memory_used, Some(60));
    assert_eq!(summary.avg_cpu, Some(30.0));
    assert_eq!(summary.avg_gpu, Some(10.0));
    assert_eq!(summary.avg_npu, None);
    assert_eq!(summary.total_memory, Some(100));
}

#[test]
fn resource_summary_without_samples_is_empty() {
    assert_eq!(summarize(&[]), ResourceSummary::default());
}
