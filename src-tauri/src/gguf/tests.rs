use super::test_support::{build_header, kv_array, kv_bool, kv_string, kv_u32};
use super::wire::{TYPE_INT32, TYPE_UINT32};
use super::*;

/// A header with an array (skipped), the architecture string, and `<arch>.context_length`.
fn sample_header(arch: &str, context: u32) -> Vec<u8> {
    let mut buf = Vec::new();
    buf.extend_from_slice(GGUF_MAGIC);
    buf.extend_from_slice(&3u32.to_le_bytes());
    buf.extend_from_slice(&0u64.to_le_bytes());
    buf.extend_from_slice(&3u64.to_le_bytes());

    let push_string = |buf: &mut Vec<u8>, s: &str| {
        buf.extend_from_slice(&(s.len() as u64).to_le_bytes());
        buf.extend_from_slice(s.as_bytes());
    };
    push_string(&mut buf, "tokenizer.ggml.tokens");
    buf.extend_from_slice(&TYPE_ARRAY.to_le_bytes());
    buf.extend_from_slice(&TYPE_STRING.to_le_bytes());
    buf.extend_from_slice(&2u64.to_le_bytes());
    push_string(&mut buf, "<s>");
    push_string(&mut buf, "</s>");

    push_string(&mut buf, "general.architecture");
    buf.extend_from_slice(&TYPE_STRING.to_le_bytes());
    push_string(&mut buf, arch);

    push_string(&mut buf, &format!("{arch}.context_length"));
    buf.extend_from_slice(&TYPE_UINT32.to_le_bytes());
    buf.extend_from_slice(&context.to_le_bytes());
    buf
}

fn write_temp(name: &str, bytes: &[u8]) -> std::path::PathBuf {
    let path = std::env::temp_dir().join(name);
    std::fs::write(&path, bytes).expect("write temp gguf");
    path
}

#[test]
fn reads_context_length_for_the_declared_architecture() {
    let path = write_temp("localgenie-test-llama.gguf", &sample_header("llama", 8192));
    let got = read_context_length(&path);
    let _ = std::fs::remove_file(&path);
    assert_eq!(got, Ok(Some(8192)));
}

#[test]
fn returns_none_when_the_context_key_is_missing() {
    let mut header = sample_header("qwen3", 4096);
    // Rename the context key so it no longer matches the architecture.
    let needle = b"qwen3.context_length";
    let at = header
        .windows(needle.len())
        .position(|w| w == needle)
        .unwrap();
    header[at..at + needle.len()].copy_from_slice(b"other.context_length");
    let path = write_temp("localgenie-test-missing.gguf", &header);
    let got = read_context_length(&path);
    let _ = std::fs::remove_file(&path);
    assert_eq!(got, Ok(None));
}

#[test]
fn rejects_files_without_the_gguf_magic() {
    let path = write_temp("localgenie-test-bad.gguf", b"NOPE0000000000000000");
    let got = read_context_length(&path);
    let _ = std::fs::remove_file(&path);
    assert!(got.is_err());
}

#[test]
fn reads_architecture_file_type_and_context_in_one_pass() {
    let header = build_header(&[
        kv_string("general.architecture", "qwen3"),
        kv_u32("general.file_type", 7),
        kv_u32("qwen3.context_length", 40960),
    ]);
    let path = write_temp("localgenie-test-header.gguf", &header);
    let got = read_header(&path);
    let _ = std::fs::remove_file(&path);
    let got = got.expect("header parses");
    assert_eq!(got.architecture.as_deref(), Some("qwen3"));
    assert_eq!(got.file_type, Some(7));
    assert_eq!(got.context_length, Some(40960));
    assert_eq!(got.chat_template, None);
    assert_eq!(got.has_audio_encoder, None);
}

#[test]
fn kv_cache_bytes_uses_layers_kv_heads_and_head_widths() {
    // 2 layers x 2 KV heads x (16 key + 16 value) elements x 2 bytes = 256 bytes per token.
    let header = build_header(&[
        kv_string("general.architecture", "llama"),
        kv_u32("llama.block_count", 2),
        kv_u32("llama.embedding_length", 64),
        kv_u32("llama.attention.head_count", 4),
        kv_u32("llama.attention.head_count_kv", 2),
    ]);
    let path = write_temp("localgenie-test-kv.gguf", &header);
    let got = read_header(&path);
    let _ = std::fs::remove_file(&path);
    let got = got.expect("header parses");
    assert_eq!(got.block_count, Some(2));
    assert_eq!(got.head_count_kv, Some(2));
    assert_eq!(got.kv_cache_bytes(1000), Some(256_000));
}

#[test]
fn kv_cache_bytes_counts_only_the_attention_layers_of_a_hybrid_model() {
    // 8 layers with an attention layer every 4th: 2 attention layers, not 8.
    // 2 layers x 2 KV heads x (16 + 16) elements x 2 bytes = 256 bytes per token.
    let header = build_header(&[
        kv_string("general.architecture", "qwen35"),
        kv_u32("qwen35.block_count", 8),
        kv_u32("qwen35.embedding_length", 64),
        kv_u32("qwen35.attention.head_count", 4),
        kv_u32("qwen35.attention.head_count_kv", 2),
        kv_u32("qwen35.full_attention_interval", 4),
    ]);
    let path = write_temp("localgenie-test-kv-hybrid.gguf", &header);
    let got = read_header(&path);
    let _ = std::fs::remove_file(&path);
    assert_eq!(
        got.expect("header parses").kv_cache_bytes(1000),
        Some(256_000)
    );
}

/// Read a header built from `entries` and return its KV-cache size for `n_ctx`.
fn kv_bytes_of(entries: &[Vec<u8>], name: &str, n_ctx: u64) -> Option<u64> {
    let path = write_temp(name, &build_header(entries));
    let got = read_header(&path);
    let _ = std::fs::remove_file(&path);
    got.expect("header parses").kv_cache_bytes(n_ctx)
}

#[test]
fn kv_cache_bytes_counts_per_layer_kv_heads_and_skips_recurrent_layers() {
    // Layers 1 and 3 keep no cache. 2 + 2 heads x 32 elements x 2 bytes = 256 bytes per token.
    let entries = [
        kv_string("general.architecture", "custom"),
        kv_u32("custom.block_count", 4),
        kv_u32("custom.embedding_length", 64),
        kv_u32("custom.attention.head_count", 4),
        kv_array("custom.attention.head_count_kv", TYPE_INT32, &[2, 0, 2, 0]),
    ];
    assert_eq!(
        kv_bytes_of(&entries, "localgenie-test-kv-per-layer.gguf", 1000),
        Some(256_000)
    );
}

#[test]
fn kv_cache_bytes_caps_sliding_window_layers_at_the_window() {
    // Layer 0 slides over 512 tokens, layer 1 keeps the full 1000. 2 heads x 32 x 2 = 128 bytes per token.
    let entries = [
        kv_string("general.architecture", "custom"),
        kv_u32("custom.block_count", 2),
        kv_u32("custom.embedding_length", 64),
        kv_u32("custom.attention.head_count", 4),
        kv_u32("custom.attention.head_count_kv", 2),
        kv_u32("custom.attention.sliding_window", 512),
        kv_array(
            "custom.attention.sliding_window_pattern",
            TYPE_BOOL,
            &[1, 0],
        ),
    ];
    assert_eq!(
        kv_bytes_of(&entries, "localgenie-test-kv-window.gguf", 1000),
        Some((512 + 1000) * 128)
    );
}

#[test]
fn kv_cache_bytes_is_none_for_a_window_without_a_pattern() {
    let entries = [
        kv_string("general.architecture", "custom"),
        kv_u32("custom.block_count", 2),
        kv_u32("custom.embedding_length", 64),
        kv_u32("custom.attention.head_count", 4),
        kv_u32("custom.attention.head_count_kv", 2),
        kv_u32("custom.attention.sliding_window", 512),
    ];
    assert_eq!(
        kv_bytes_of(&entries, "localgenie-test-kv-window-unknown.gguf", 1000),
        None
    );
}

#[test]
fn kv_cache_bytes_is_none_for_latent_attention() {
    let entries = [
        kv_string("general.architecture", "custom"),
        kv_u32("custom.block_count", 2),
        kv_u32("custom.embedding_length", 64),
        kv_u32("custom.attention.head_count", 4),
        kv_u32("custom.attention.head_count_kv", 2),
        kv_u32("custom.attention.kv_lora_rank", 128),
    ];
    assert_eq!(
        kv_bytes_of(&entries, "localgenie-test-kv-mla.gguf", 1000),
        None
    );
}

#[test]
fn kv_cache_bytes_uses_query_heads_when_the_kv_head_count_is_absent() {
    // No head_count_kv: 4 KV heads (one per query head). 2 layers x 4 x 64 bytes = 512 per token.
    let header = build_header(&[
        kv_string("general.architecture", "llama"),
        kv_u32("llama.block_count", 2),
        kv_u32("llama.embedding_length", 64),
        kv_u32("llama.attention.head_count", 4),
    ]);
    let path = write_temp("localgenie-test-kv-missing.gguf", &header);
    let got = read_header(&path);
    let _ = std::fs::remove_file(&path);
    assert_eq!(
        got.expect("header parses").kv_cache_bytes(1000),
        Some(512_000)
    );
}

#[test]
fn kv_cache_bytes_uses_the_explicit_key_and_value_widths() {
    // Key width 40 and value width 24 (not embedding / heads). (40 + 24) x 2 bytes x 2 KV heads = 256 per token.
    let header = build_header(&[
        kv_string("general.architecture", "llama"),
        kv_u32("llama.block_count", 1),
        kv_u32("llama.embedding_length", 64),
        kv_u32("llama.attention.head_count", 4),
        kv_u32("llama.attention.head_count_kv", 2),
        kv_u32("llama.attention.key_length", 40),
        kv_u32("llama.attention.value_length", 24),
    ]);
    let path = write_temp("localgenie-test-kv-widths.gguf", &header);
    let got = read_header(&path);
    let _ = std::fs::remove_file(&path);
    let got = got.expect("header parses");
    assert_eq!(got.key_length, Some(40));
    assert_eq!(got.value_length, Some(24));
    assert_eq!(got.kv_cache_bytes(1000), Some(256_000));
}

#[test]
fn missing_keys_are_none_not_errors() {
    let header = build_header(&[kv_string("general.name", "bare")]);
    let path = write_temp("localgenie-test-empty.gguf", &header);
    let got = read_header(&path);
    let _ = std::fs::remove_file(&path);
    assert_eq!(got, Ok(GgufHeader::default()));
}

#[test]
fn reads_the_projector_audio_flag() {
    let header = build_header(&[
        kv_string("general.architecture", "clip"),
        kv_bool("clip.has_audio_encoder", true),
    ]);
    let path = write_temp("localgenie-test-projector.gguf", &header);
    let got = read_header(&path);
    let _ = std::fs::remove_file(&path);
    assert_eq!(got.expect("header parses").has_audio_encoder, Some(true));
}

#[test]
fn keeps_a_chat_template_under_the_cap() {
    let template = "{% if enable_thinking %}<think>{% endif %}";
    let header = build_header(&[
        kv_string("tokenizer.chat_template", template),
        kv_u32("general.file_type", 15),
    ]);
    let path = write_temp("localgenie-test-template.gguf", &header);
    let got = read_header(&path);
    let _ = std::fs::remove_file(&path);
    let got = got.expect("header parses");
    assert_eq!(got.chat_template.as_deref(), Some(template));
    assert_eq!(got.file_type, Some(15));
}

#[test]
fn skips_an_oversized_chat_template_and_keeps_reading() {
    let oversized = "x".repeat(MAX_CHAT_TEMPLATE_BYTES as usize + 1);
    let header = build_header(&[
        kv_string("tokenizer.chat_template", &oversized),
        kv_u32("general.file_type", 15),
    ]);
    let path = write_temp("localgenie-test-oversized.gguf", &header);
    let got = read_header(&path);
    let _ = std::fs::remove_file(&path);
    let got = got.expect("header parses");
    // The template is dropped, and the key after it is still read in the right place.
    assert_eq!(got.chat_template, None);
    assert_eq!(got.file_type, Some(15));
}

#[test]
fn rejects_a_deeply_nested_array_without_recursing() {
    // Each level is "array of arrays": element type 9, count 1, then the next level. A recursive
    // skip would descend once per level; the reader must stop at the first nested element type.
    let mut bytes = Vec::new();
    for _ in 0..100_000 {
        bytes.extend_from_slice(&TYPE_ARRAY.to_le_bytes());
        bytes.extend_from_slice(&1u64.to_le_bytes());
    }
    let err = skip_value(&mut std::io::Cursor::new(bytes), TYPE_ARRAY)
        .expect_err("nested arrays are refused");
    assert!(
        err.contains("Nested GGUF arrays"),
        "unexpected error: {err}"
    );
}

#[test]
fn read_header_refuses_an_array_of_arrays_under_an_unused_key() {
    let mut entry = Vec::new();
    let key = "tokenizer.nested";
    entry.extend_from_slice(&(key.len() as u64).to_le_bytes());
    entry.extend_from_slice(key.as_bytes());
    entry.extend_from_slice(&TYPE_ARRAY.to_le_bytes());
    entry.extend_from_slice(&TYPE_ARRAY.to_le_bytes());
    entry.extend_from_slice(&1u64.to_le_bytes());
    let header = build_header(&[entry]);
    let path = write_temp("localgenie-test-nested-array.gguf", &header);
    let got = read_header(&path);
    let _ = std::fs::remove_file(&path);
    assert!(got.is_err(), "a nested array header must be refused");
}
