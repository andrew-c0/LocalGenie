//! Minimal GGUF header reader. Only the metadata key-value section is parsed; tensors are never touched.

mod kv_cache;
mod wire;
#[cfg(test)]
pub(crate) mod test_support;
#[cfg(test)]
mod tests;

use std::fs::File;
use std::io::{BufReader, Read};
use std::path::Path;

use wire::{
    io_err, is_integer, read_array, read_bool, read_capped_string, read_integer, read_string,
    read_u32, read_u64, skip_value, GGUF_MAGIC, MAX_CHAT_TEMPLATE_BYTES, TYPE_ARRAY, TYPE_BOOL,
    TYPE_STRING,
};

/// Metadata read in one pass over the header. A field is `None` when the file does not carry it.
#[derive(Debug, Default, Clone, PartialEq)]
pub struct GgufHeader {
    /// `general.architecture`.
    pub architecture: Option<String>,
    /// `<architecture>.context_length`.
    pub context_length: Option<i64>,
    /// `general.file_type`, the llama.cpp quantisation enum.
    pub file_type: Option<i64>,
    /// `tokenizer.chat_template`. `None` when absent, not UTF-8, or longer than `MAX_CHAT_TEMPLATE_BYTES`.
    pub chat_template: Option<String>,
    /// `clip.has_audio_encoder`. Only multimodal projector files carry it.
    pub has_audio_encoder: Option<bool>,
    /// `<architecture>.block_count`: transformer layers.
    pub block_count: Option<i64>,
    /// `<architecture>.embedding_length`.
    pub embedding_length: Option<i64>,
    /// `<architecture>.attention.head_count`: query heads.
    pub head_count: Option<i64>,
    /// `<architecture>.attention.head_count_kv`: KV heads. Per-layer arrays are skipped, so `None`.
    pub head_count_kv: Option<i64>,
    /// `<architecture>.attention.key_length`: width of one key head.
    pub key_length: Option<i64>,
    /// `<architecture>.attention.value_length`: width of one value head.
    pub value_length: Option<i64>,
    /// `<architecture>.full_attention_interval`: in hybrid models only every Nth layer keeps a KV cache.
    pub full_attention_interval: Option<i64>,
    /// `<architecture>.attention.head_count_kv` as a per-layer array. Zero means the layer keeps no cache.
    pub head_count_kv_per_layer: Option<Vec<i64>>,
    /// `<architecture>.attention.sliding_window`: tokens kept by sliding-window layers.
    pub sliding_window: Option<i64>,
    /// `<architecture>.attention.sliding_window_pattern`: per layer, `true` for a sliding-window layer.
    pub sliding_window_pattern: Option<Vec<bool>>,
    /// `<architecture>.attention.kv_lora_rank`: latent attention, whose cache layout is not modelled.
    pub kv_lora_rank: Option<i64>,
}

/// Architecture-prefixed integer keys the app reads. The prefix is the architecture from the header.
const ARCH_INTEGER_SUFFIXES: [&str; 10] = [
    ".attention.sliding_window",
    ".attention.kv_lora_rank",
    ".full_attention_interval",
    ".context_length",
    ".block_count",
    ".embedding_length",
    ".attention.head_count",
    ".attention.head_count_kv",
    ".attention.key_length",
    ".attention.value_length",
];

/// Architecture-prefixed array keys the app reads (per-layer values).
const ARCH_ARRAY_SUFFIXES: [&str; 2] = [
    ".attention.head_count_kv",
    ".attention.sliding_window_pattern",
];

/// Read the metadata keys the app uses in one pass over the header. Tensors are never read.
/// Missing keys are `None`. Errors are only for files that are not readable GGUF headers.
pub fn read_header(path: &Path) -> Result<GgufHeader, String> {
    let file = File::open(path).map_err(|e| format!("Failed to open {}: {e}", path.display()))?;
    let mut reader = BufReader::new(file);

    let mut magic = [0u8; 4];
    reader.read_exact(&mut magic).map_err(io_err)?;
    if &magic != GGUF_MAGIC {
        return Err("Not a GGUF file".into());
    }
    let version = read_u32(&mut reader)?;
    if version < 2 {
        return Err(format!("Unsupported GGUF version {version}"));
    }
    let _tensor_count = read_u64(&mut reader)?;
    let kv_count = read_u64(&mut reader)?;

    let mut header = GgufHeader::default();
    let mut arch_integers: Vec<(String, i64)> = Vec::new();
    let mut arch_arrays: Vec<(String, Vec<i64>)> = Vec::new();
    for _ in 0..kv_count {
        let key = read_string(&mut reader)?;
        let ty = read_u32(&mut reader)?;
        if key == "general.architecture" && ty == TYPE_STRING {
            header.architecture = Some(read_string(&mut reader)?);
        } else if key == "general.file_type" && is_integer(ty) {
            header.file_type = Some(read_integer(&mut reader, ty)?);
        } else if key == "tokenizer.chat_template" && ty == TYPE_STRING {
            header.chat_template = read_capped_string(&mut reader, MAX_CHAT_TEMPLATE_BYTES)?;
        } else if key == "clip.has_audio_encoder" && ty == TYPE_BOOL {
            header.has_audio_encoder = Some(read_bool(&mut reader)?);
        } else if is_integer(ty)
            && ARCH_INTEGER_SUFFIXES
                .iter()
                .any(|suffix| key.ends_with(suffix))
        {
            let value = read_integer(&mut reader, ty)?;
            arch_integers.push((key, value));
        } else if ty == TYPE_ARRAY
            && ARCH_ARRAY_SUFFIXES
                .iter()
                .any(|suffix| key.ends_with(suffix))
        {
            if let Some(values) = read_array(&mut reader)? {
                arch_arrays.push((key, values));
            }
        } else {
            skip_value(&mut reader, ty)?;
        }
    }

    // The architecture can appear after its keys, so the lookup waits until the whole header is read.
    let lookup = |suffix: &str| {
        let wanted = format!("{}{suffix}", header.architecture.as_deref()?);
        arch_integers
            .iter()
            .find(|(key, _)| *key == wanted)
            .map(|(_, value)| *value)
    };
    header.context_length = lookup(".context_length");
    header.block_count = lookup(".block_count");
    header.embedding_length = lookup(".embedding_length");
    header.head_count = lookup(".attention.head_count");
    header.head_count_kv = lookup(".attention.head_count_kv");
    header.key_length = lookup(".attention.key_length");
    header.value_length = lookup(".attention.value_length");
    header.full_attention_interval = lookup(".full_attention_interval");
    header.sliding_window = lookup(".attention.sliding_window");
    header.kv_lora_rank = lookup(".attention.kv_lora_rank");
    let lookup_array = |suffix: &str| {
        let wanted = format!("{}{suffix}", header.architecture.as_deref()?);
        arch_arrays
            .iter()
            .find(|(key, _)| *key == wanted)
            .map(|(_, values)| values.clone())
    };
    header.head_count_kv_per_layer = lookup_array(".attention.head_count_kv");
    header.sliding_window_pattern = lookup_array(".attention.sliding_window_pattern")
        .map(|values| values.into_iter().map(|value| value != 0).collect());
    Ok(header)
}

/// Native context length (`<architecture>.context_length`) from a GGUF file, or `None` if absent.
pub fn read_context_length(path: &Path) -> Result<Option<i64>, String> {
    Ok(read_header(path)?.context_length)
}
