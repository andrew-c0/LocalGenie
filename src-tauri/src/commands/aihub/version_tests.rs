use super::fetch::FetchError;
use super::version::{highest_available, probe_candidates, version_from_probes};

#[test]
fn highest_available_picks_the_max_version() {
    let found = vec!["0.65.2", "0.66.1", "0.65.4", "not-a-version", "0.65.10"]
        .into_iter()
        .map(String::from)
        .collect::<Vec<_>>();
    assert_eq!(highest_available("0.65.0", &found), "0.66.1");
    // Numeric, not textual, ordering: 0.65.10 beats 0.65.9.
    let patches = vec!["0.65.9".to_string(), "0.65.10".to_string()];
    assert_eq!(highest_available("0.65.0", &patches), "0.65.10");
}

#[test]
fn highest_available_falls_back_when_nothing_answers() {
    assert_eq!(highest_available("0.65.0", &[]), "0.65.0");
    assert_eq!(highest_available("0.65.0", &["junk".to_string()]), "0.65.0");
}

#[test]
fn probe_window_is_bounded_and_covers_the_next_minors() {
    let candidates = probe_candidates("0.65.0");
    assert!(candidates.len() <= 30);
    assert_eq!(candidates.first().map(String::as_str), Some("0.65.1"));
    assert!(candidates.contains(&"0.65.5".to_string()));
    assert!(candidates.contains(&"0.66.0".to_string()));
    assert!(candidates.contains(&"0.67.9".to_string()));
    assert!(!candidates.contains(&"0.65.0".to_string()));
}

fn probe_down() -> Result<(String, bool), FetchError> {
    Err(FetchError::Unreachable("dns error".into()))
}

fn probe_answer(version: &str, exists: bool) -> Result<(String, bool), FetchError> {
    Ok((version.to_string(), exists))
}

#[test]
fn version_probes_with_no_answer_are_an_error_not_a_fallback() {
    let probes = vec![probe_down(), probe_down()];
    let err = version_from_probes("0.65.0", &probes).expect_err("network is down");
    assert!(matches!(err, FetchError::Unreachable(_)));
}

#[test]
fn version_falls_back_when_the_server_answers_with_no_newer_release() {
    // A 403 is an answer: the bucket has no newer manifest, so the fallback is the legitimate result.
    let probes = vec![probe_answer("0.65.1", false), probe_down()];
    assert_eq!(
        version_from_probes("0.65.0", &probes).as_deref(),
        Ok("0.65.0")
    );
}

#[test]
fn version_is_the_highest_probe_that_answered_200() {
    let probes = vec![
        probe_answer("0.65.3", true),
        probe_down(),
        probe_answer("0.65.5", true),
        probe_answer("0.65.2", false),
    ];
    assert_eq!(
        version_from_probes("0.65.0", &probes).as_deref(),
        Ok("0.65.5")
    );
}
