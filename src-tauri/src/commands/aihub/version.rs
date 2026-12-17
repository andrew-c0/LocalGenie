//! Catalog version discovery: which release the session reads, found by probing the bucket for the
//! release manifests. Probes that get no answer are reported as errors, never as a fallback.

use super::cache::AihubCache;
use super::fetch::{
    has_answer, manifest_url, network_down_error, run_in_batches, transport_error, FetchError,
};

/// Fallback catalog release, used when no probed version is found (network down, bucket error).
/// Bump it when a new AI Hub release is adopted.
pub(super) const AIHUB_FALLBACK_VERSION: &str = "0.65.0";

/// Probe window, relative to the fallback: the next `PROBE_PATCHES` patch versions of the fallback,
/// then patch versions `0..PROBE_PATCHES_PER_MINOR` of the next `PROBE_MINORS` minor versions.
/// 5 + 2 * 10 = 25 HEAD requests at most.
pub(super) const PROBE_PATCHES: u32 = 5;
pub(super) const PROBE_MINORS: u32 = 2;
pub(super) const PROBE_PATCHES_PER_MINOR: u32 = 10;
/// Probes in flight at once, and the timeout for each one.
pub(super) const PROBE_CONCURRENCY: usize = 8;
pub(super) const PROBE_TIMEOUT_SECS: u64 = 5;

/// Catalog version for this session. The first successful call probes the bucket and caches the
/// result in `cache.version`; later calls reuse it. A call that gets no answer from the AI Hub caches
/// nothing, so the next call probes again.
///
/// Heuristic, not an API: the bucket answers HEAD 200 for a release manifest that exists and 403
/// for one that does not (listing is denied, so a missing object is reported as 403). The probe
/// checks the candidates in `probe_candidates` and keeps the highest that answered 200. See
/// `version_from_probes` for the fallback rule.
pub(super) async fn resolve_version(
    client: &reqwest::Client,
    cache: &AihubCache,
) -> Result<String, FetchError> {
    cache
        .version
        .get_or_try_init(|| async {
            let probes = run_in_batches(
                probe_candidates(AIHUB_FALLBACK_VERSION),
                PROBE_CONCURRENCY,
                |version: String| async move {
                    let exists = probe_exists(client, &version).await;
                    exists.map(|exists| (version, exists))
                },
                has_answer,
            )
            .await;
            version_from_probes(AIHUB_FALLBACK_VERSION, &probes)
        })
        .await
        .cloned()
}

/// HEAD on a candidate's manifest: `Ok(true)` when it exists (200), `Ok(false)` when the bucket
/// refuses it (403 for a missing object), and `Err` when the request got no answer.
pub(super) async fn probe_exists(
    client: &reqwest::Client,
    version: &str,
) -> Result<bool, FetchError> {
    let resp = client
        .head(manifest_url(version))
        .timeout(std::time::Duration::from_secs(PROBE_TIMEOUT_SECS))
        .send()
        .await
        .map_err(transport_error)?;
    Ok(resp.status().is_success())
}

/// `x.y.z` as numbers. Anything else is `None`.
pub(super) fn parse_version(v: &str) -> Option<(u32, u32, u32)> {
    let nums: Vec<u32> = v
        .split('.')
        .map(|p| p.parse::<u32>())
        .collect::<Result<_, _>>()
        .ok()?;
    match nums.as_slice() {
        [a, b, c] => Some((*a, *b, *c)),
        _ => None,
    }
}

/// Versions to probe: the next `PROBE_PATCHES` patches of the fallback, then patches
/// `0..PROBE_PATCHES_PER_MINOR` of the next `PROBE_MINORS` minor versions.
pub(super) fn probe_candidates(fallback: &str) -> Vec<String> {
    let Some((major, minor, patch)) = parse_version(fallback) else {
        return Vec::new();
    };
    let mut out: Vec<String> = (1..=PROBE_PATCHES)
        .map(|p| format!("{major}.{minor}.{}", patch + p))
        .collect();
    for m in 1..=PROBE_MINORS {
        for p in 0..PROBE_PATCHES_PER_MINOR {
            out.push(format!("{major}.{}.{p}", minor + m));
        }
    }
    out
}

/// The highest of `fallback` and the versions that answered 200. Versions that do not parse
/// are ignored. Pure, so the selection rule is testable without the network.
pub(super) fn highest_available(fallback: &str, available: &[String]) -> String {
    let mut best = fallback.to_string();
    let mut best_key = parse_version(fallback);
    for v in available {
        let Some(key) = parse_version(v) else {
            continue;
        };
        if best_key.is_none_or(|b| key > b) {
            best = v.clone();
            best_key = Some(key);
        }
    }
    best
}

/// The catalog version from the probe results. A server that answered for at least one probe gives
/// a legitimate result even when no version is newer: the highest that answered 200, or the fallback.
/// When no probe got an answer, the network is down and the error is returned, so nothing is cached.
pub(super) fn version_from_probes(
    fallback: &str,
    probes: &[Result<(String, bool), FetchError>],
) -> Result<String, FetchError> {
    if let Some(err) = network_down_error(probes) {
        return Err(err);
    }
    let found: Vec<String> = probes
        .iter()
        .filter_map(|probe| match probe {
            Ok((version, true)) => Some(version.clone()),
            _ => None,
        })
        .collect();
    Ok(highest_available(fallback, &found))
}
