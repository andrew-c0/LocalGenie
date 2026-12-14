//! Runtime versions that the GenieX installer leaves in files beside `geniex.exe`. Used only when
//! `geniex version` prints a runtime label with an empty value.

use std::fs;
use std::path::Path;

/// Largest file read. The files checked are a few MB each.
const MAX_RUNTIME_FILE_BYTES: u64 = 64 * 1024 * 1024;

/// Text that comes right before the QAIRT version in `qairt/htp-files/QnnHtp.dll`.
const QAIRT_MARKER: &[u8] = b"AISW_VERSION: ";

/// Versions read from the install files. Each is None when its file is missing, too large or
/// unclear.
#[derive(Debug, Default, PartialEq, Eq)]
pub(super) struct RuntimeFallbacks {
    pub qairt: Option<String>,
    pub llama_cpp: Option<String>,
}

/// Reads both fallbacks from the files under `install_dir`. Blocking: call from `spawn_blocking`.
pub(super) fn read_runtime_fallbacks(install_dir: &Path) -> RuntimeFallbacks {
    RuntimeFallbacks {
        qairt: qairt_fallback(install_dir),
        llama_cpp: llama_cpp_fallback(install_dir),
    }
}

fn qairt_fallback(install_dir: &Path) -> Option<String> {
    let dll = read_bounded(&install_dir.join("qairt").join("htp-files").join("QnnHtp.dll"))?;
    qairt_version_from_bytes(&dll)
}

fn llama_cpp_fallback(install_dir: &Path) -> Option<String> {
    let llama_cpp = install_dir.join("llama_cpp");
    let ggml_base = read_bounded(&llama_cpp.join("ggml-base.dll"))?;
    let llama_common = read_bounded(&llama_cpp.join("llama-common.dll"))?;
    llama_cpp_hash_from_bytes(&ggml_base, &llama_common)
}

/// The bytes of a regular file no larger than `MAX_RUNTIME_FILE_BYTES`, or None.
fn read_bounded(path: &Path) -> Option<Vec<u8>> {
    let metadata = fs::metadata(path).ok()?;
    if !metadata.is_file() || metadata.len() > MAX_RUNTIME_FILE_BYTES {
        return None;
    }
    fs::read(path).ok()
}

/// The dotted version written after `AISW_VERSION: `, such as `2.51.0`.
pub(super) fn qairt_version_from_bytes(bytes: &[u8]) -> Option<String> {
    let start = find(bytes, QAIRT_MARKER)? + QAIRT_MARKER.len();
    let raw: String = bytes[start..]
        .iter()
        .take_while(|&&b| b.is_ascii_digit() || b == b'.')
        .map(|&b| char::from(b))
        .collect();
    let version = raw.trim_end_matches('.');
    (version.contains('.') && version.bytes().any(|b| b.is_ascii_digit()))
        .then(|| version.to_string())
}

/// The llama.cpp commit hash, without any `-dirty` suffix. Accepted only when `ggml-base.dll`
/// holds exactly one hash candidate and `llama-common.dll` contains that same hash. Otherwise None.
pub(super) fn llama_cpp_hash_from_bytes(ggml_base: &[u8], llama_common: &[u8]) -> Option<String> {
    let candidates = commit_hash_candidates(ggml_base);
    let [hash] = candidates.as_slice() else {
        return None;
    };
    find(llama_common, hash.as_bytes()).map(|_| hash.to_string())
}

/// Distinct hash candidates: the NUL-separated strings of `ggml_base` that are well-formed hashes.
fn commit_hash_candidates(ggml_base: &[u8]) -> Vec<&str> {
    let mut hashes: Vec<&str> = ggml_base
        .split(|&b| b == 0)
        .filter_map(|text| std::str::from_utf8(text).ok())
        .filter_map(commit_hash)
        .collect();
    hashes.sort_unstable();
    hashes.dedup();
    hashes
}

/// The hash part of a commit string when it is 7 to 12 lowercase hex characters with at least one
/// digit and one letter, optionally followed by `-dirty`.
fn commit_hash(text: &str) -> Option<&str> {
    let hash = text.strip_suffix("-dirty").unwrap_or(text);
    let well_formed = (7..=12).contains(&hash.len())
        && hash.bytes().all(is_lower_hex)
        && hash.bytes().any(|b| b.is_ascii_digit())
        && hash.bytes().any(|b| (b'a'..=b'f').contains(&b));
    well_formed.then_some(hash)
}

fn is_lower_hex(b: u8) -> bool {
    b.is_ascii_digit() || (b'a'..=b'f').contains(&b)
}

/// Byte offset of the first `needle` in `haystack`. An empty needle never matches.
fn find(haystack: &[u8], needle: &[u8]) -> Option<usize> {
    if needle.is_empty() {
        return None;
    }
    haystack
        .windows(needle.len())
        .position(|window| window == needle)
}

#[cfg(test)]
mod tests {
    use super::*;

    const COMMON: &[u8] = b"\x00llama.cpp build 56354d9\x00";

    #[test]
    fn reads_qairt_version_after_marker() {
        let bytes = b"\x00\x00AISW_VERSION: 2.51.0\x00more";
        assert_eq!(qairt_version_from_bytes(bytes), Some("2.51.0".to_string()));
    }

    #[test]
    fn qairt_needs_marker_and_a_dotted_version() {
        assert_eq!(qairt_version_from_bytes(b"2.51.0 without marker"), None);
        assert_eq!(qairt_version_from_bytes(b"AISW_VERSION: \x00"), None);
        assert_eq!(qairt_version_from_bytes(b"AISW_VERSION: 2\x00"), None);
        assert_eq!(
            qairt_version_from_bytes(b"AISW_VERSION: 2.51.0.\x00"),
            Some("2.51.0".to_string())
        );
    }

    #[test]
    fn llama_cpp_hash_drops_dirty_suffix_and_ignores_other_strings() {
        let ggml = b"\x00ggml 0.9\x0056354d9-dirty\x00\x00000102030405\x00eaedeeefe\x00";
        assert_eq!(
            llama_cpp_hash_from_bytes(ggml, COMMON),
            Some("56354d9".to_string())
        );
    }

    #[test]
    fn two_distinct_candidates_are_rejected() {
        let ggml = b"\x0056354d9-dirty\x00a1b2c3d\x00";
        assert_eq!(llama_cpp_hash_from_bytes(ggml, COMMON), None);
    }

    #[test]
    fn repeated_candidate_is_accepted() {
        let ggml = b"\x0056354d9\x0056354d9-dirty\x00";
        assert_eq!(
            llama_cpp_hash_from_bytes(ggml, COMMON),
            Some("56354d9".to_string())
        );
    }

    #[test]
    fn hash_must_also_appear_in_llama_common() {
        let ggml = b"\x0056354d9-dirty\x00";
        assert_eq!(llama_cpp_hash_from_bytes(ggml, b"\x00other\x00"), None);
    }

    #[test]
    fn candidate_must_be_a_whole_string() {
        let ggml = b"\x00build56354d9-dirty\x00";
        assert_eq!(llama_cpp_hash_from_bytes(ggml, COMMON), None);
    }

    #[test]
    fn commit_hash_checks_length_case_and_mix() {
        assert_eq!(commit_hash("abcdef1"), Some("abcdef1"));
        assert_eq!(commit_hash("abcdef123456-dirty"), Some("abcdef123456"));
        assert_eq!(commit_hash("abcdef"), None);
        assert_eq!(commit_hash("abcdef1234567"), None);
        assert_eq!(commit_hash("abcdefab"), None);
        assert_eq!(commit_hash("1234567"), None);
        assert_eq!(commit_hash("56354D9"), None);
        assert_eq!(commit_hash("-dirty"), None);
    }

    #[test]
    fn missing_install_dir_gives_no_fallbacks() {
        let missing = Path::new("this-dir-does-not-exist-geniex");
        assert_eq!(read_runtime_fallbacks(missing), RuntimeFallbacks::default());
    }
}
