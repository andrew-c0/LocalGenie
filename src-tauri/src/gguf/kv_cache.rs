//! KV-cache size estimate from the metadata the header reader collects.

use super::GgufHeader;

/// Bytes per cached element for the KV cache, assuming an f16 cache (keys and values).
const KV_BYTES_PER_ELEMENT: u64 = 2;

impl GgufHeader {
    /// KV-cache size in bytes for `n_ctx` tokens, assuming an f16 cache. This is the memory the
    /// cache reserves for the whole window, not what the conversation has filled so far.
    /// `None` when the header lacks the layer count or head sizes, or the numbers do not fit.
    pub fn kv_cache_bytes(&self, n_ctx: u64) -> Option<u64> {
        // Latent attention stores a compressed cache whose layout this formula does not describe.
        if self.kv_lora_rank.is_some() {
            return None;
        }
        let block_count = u64::try_from(self.block_count?).ok()?;
        let key_width = match self.key_length {
            Some(width) => width,
            None => self.embedding_length?.checked_div(self.head_count?)?,
        };
        let value_width = self.value_length.unwrap_or(key_width);
        let bytes_per_head_token = u64::try_from(key_width.checked_add(value_width)?)
            .ok()?
            .checked_mul(KV_BYTES_PER_ELEMENT)?;

        let mut total = 0_u64;
        for (layer, kv_heads) in self
            .kv_heads_per_layer(block_count)?
            .into_iter()
            .enumerate()
        {
            if kv_heads == 0 {
                continue;
            }
            let tokens = match self.window_for(layer)? {
                Some(window) => n_ctx.min(window),
                None => n_ctx,
            };
            let layer_bytes = kv_heads
                .checked_mul(bytes_per_head_token)?
                .checked_mul(tokens)?;
            total = total.checked_add(layer_bytes)?;
        }
        Some(total)
    }

    /// KV heads of each layer. Zero means the layer keeps no cache (a recurrent layer).
    fn kv_heads_per_layer(&self, block_count: u64) -> Option<Vec<u64>> {
        if let Some(per_layer) = &self.head_count_kv_per_layer {
            if per_layer.len() as u64 != block_count {
                return None;
            }
            return per_layer
                .iter()
                .map(|heads| u64::try_from(*heads).ok())
                .collect();
        }
        // A missing KV head count means one KV head per query head, as llama.cpp assumes.
        let kv_heads = u64::try_from(self.head_count_kv.or(self.head_count)?).ok()?;
        // Hybrid models (attention mixed with recurrent layers) keep a cache only in every Nth layer.
        let interval = self
            .full_attention_interval
            .filter(|interval| *interval > 1)
            .map(u64::try_from)
            .transpose()
            .ok()?;
        Some(
            (0..block_count)
                .map(|layer| match interval {
                    Some(n) if (layer + 1) % n != 0 => 0,
                    _ => kv_heads,
                })
                .collect(),
        )
    }

    /// Sliding window of a layer: `Some(Some(window))` for a sliding-window layer, `Some(None)` for a
    /// full-context layer. `None` when a window is set without a per-layer pattern, since the layer kinds are unknown.
    fn window_for(&self, layer: usize) -> Option<Option<u64>> {
        let Some(window) = self.sliding_window else {
            return Some(None);
        };
        let window = u64::try_from(window).ok()?;
        let pattern = self.sliding_window_pattern.as_ref()?;
        Some(if *pattern.get(layer)? {
            Some(window)
        } else {
            None
        })
    }
}
