//! The keyword check of a reply: whole words, ignoring case, with the rule `all` or `any`.

/// Keyword result for one reply. All fields are None when the prompt has no keywords.
#[derive(Debug, Clone, Copy, PartialEq)]
pub(super) struct KeywordResult {
    pub(super) passed: Option<bool>,
    pub(super) matched: Option<i32>,
    pub(super) expected: Option<i32>,
}

/// Checks the reply against the keywords: whole words, ignoring case. `all` needs every keyword,
/// `any` needs one.
pub(super) fn evaluate_keywords(output: &str, keywords: &[String], rule: &str) -> KeywordResult {
    if keywords.is_empty() {
        return KeywordResult {
            passed: None,
            matched: None,
            expected: None,
        };
    }
    let haystack = output.to_lowercase();
    let matched = keywords
        .iter()
        .filter(|k| contains_word(&haystack, &k.to_lowercase()))
        .count();
    let expected = keywords.len();
    let passed = if rule == "all" {
        matched == expected
    } else {
        matched > 0
    };
    KeywordResult {
        passed: Some(passed),
        matched: Some(matched as i32),
        expected: Some(expected as i32),
    }
}

/// True when `needle` appears in `haystack` with no letter or digit on either side.
fn contains_word(haystack: &str, needle: &str) -> bool {
    if needle.is_empty() {
        return false;
    }
    let mut start = 0;
    while let Some(offset) = haystack[start..].find(needle) {
        let at = start + offset;
        let end = at + needle.len();
        let before_ok = haystack[..at]
            .chars()
            .next_back()
            .is_none_or(|c| !c.is_alphanumeric());
        let after_ok = haystack[end..]
            .chars()
            .next()
            .is_none_or(|c| !c.is_alphanumeric());
        if before_ok && after_ok {
            return true;
        }
        start = at + needle.chars().next().map_or(1, char::len_utf8);
    }
    false
}
