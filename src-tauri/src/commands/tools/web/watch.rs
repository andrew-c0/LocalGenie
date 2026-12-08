//! What changed on a page since the previous run of a scheduled Dispatch watch. A page is compared by its
//! lines: its declared data (`key: value`), then its text, each normalised (white space collapsed, blank
//! lines dropped). Lines are compared as multisets, so a line that moves is not a change. Storage is in
//! `watch_store`; this module compares, caps and words the result.
use super::render::PageText;
use crate::commands::tools::limits::{
    WATCH_BLOCK_MAX_CHARS, WATCH_BLOCK_SHARE_PERCENT, WATCH_LINE_MAX_CHARS,
};
use crate::commands::tools::output::shorten_chars;
use chrono::{DateTime, Local, Utc};
use std::collections::HashMap;

const FIRST_CHECK: &str =
    "First check of this page for this schedule. The next run will show what changed.";
/// Characters kept back for the footer that counts the changed lines the block leaves out.
const FOOTER_RESERVE_CHARS: usize = 40;
/// Characters of a long line kept before its first differing character.
const FOCUS_LEAD_CHARS: usize = 20;
const ELLIPSIS: &str = "...";
const WHEN_FORMAT: &str = "%Y-%m-%d %H:%M";

/// What one read of a page found, against the read of the previous run. `since` is when that read was
/// made (Unix epoch milliseconds).
#[derive(Debug, Clone, PartialEq, Eq)]
pub(super) enum Comparison {
    /// No earlier read of this page for this schedule.
    First,
    /// The same lines as the earlier read.
    Same { since: i64 },
    /// Lines that the page gained (`added`) and lost (`removed`) since the earlier read.
    Changed {
        since: i64,
        added: Vec<String>,
        removed: Vec<String>,
    },
}

impl Comparison {
    /// The block `web_fetch` shows before the text of a first window, within `max_chars`, the result budget.
    pub(super) fn block(&self, max_chars: usize) -> String {
        match self {
            Self::First => FIRST_CHECK.to_owned(),
            Self::Same { since } => {
                format!("No changes since the last check ({}).", local_time(*since))
            }
            Self::Changed {
                since,
                added,
                removed,
            } => changed_block(*since, added, removed, max_chars),
        }
    }
}

/// The comparison of `current`, the lines of this read, with the baseline: the lines of the earlier read and
/// its time. No baseline is a first check.
pub(super) fn compare(baseline: Option<(Vec<String>, i64)>, current: &[String]) -> Comparison {
    let Some((previous, since)) = baseline else {
        return Comparison::First;
    };
    let (added, removed) = diff(&previous, current);
    if added.is_empty() && removed.is_empty() {
        Comparison::Same { since }
    } else {
        Comparison::Changed {
            since,
            added,
            removed,
        }
    }
}

/// The lines a page is compared by: its declared data, then its text, normalised.
pub(super) fn page_lines(page: &PageText) -> Vec<String> {
    let data = page.data.lines();
    normalised(data.iter().map(String::as_str).chain(page.text.lines()))
}

/// Each line with its white space collapsed; blank lines are dropped.
fn normalised<'a>(lines: impl Iterator<Item = &'a str>) -> Vec<String> {
    lines
        .map(|line| line.split_whitespace().collect::<Vec<_>>().join(" "))
        .filter(|line| !line.is_empty())
        .collect()
}

/// The lines that fit in `max_chars` characters once joined by newlines, in order. A line longer than the
/// whole cap is kept shortened; the first line that does not fit ends the list.
pub(super) fn cap_lines(lines: Vec<String>, max_chars: usize) -> Vec<String> {
    let mut used = 0;
    let mut kept = Vec::new();
    for line in lines {
        let line = shorten_chars(&line, max_chars.saturating_sub(1));
        let cost = line.chars().count() + 1;
        if used + cost > max_chars {
            break;
        }
        used += cost;
        kept.push(line);
    }
    kept
}

/// The text the lines are stored as: joined by newlines.
pub(super) fn stored_text(lines: &[String]) -> String {
    lines.join("\n")
}

/// The lines of a stored text, as `stored_text` wrote them.
pub(super) fn stored_lines(text: &str) -> Vec<String> {
    text.split('\n')
        .filter(|line| !line.is_empty())
        .map(str::to_owned)
        .collect()
}

/// The lines of `current` that `previous` lacks (added) and the lines of `previous` that `current` lacks
/// (removed), as multisets: a repeated line counts as many times as it occurs.
fn diff(previous: &[String], current: &[String]) -> (Vec<String>, Vec<String>) {
    let mut unmatched: HashMap<&str, usize> = HashMap::new();
    for line in previous {
        *unmatched.entry(line.as_str()).or_default() += 1;
    }
    let mut added = Vec::new();
    for line in current {
        match unmatched.get_mut(line.as_str()) {
            Some(count) if *count > 0 => *count -= 1,
            _ => added.push(line.clone()),
        }
    }
    let mut removed = Vec::new();
    for line in previous {
        if let Some(count) = unmatched.get_mut(line.as_str()) {
            if *count > 0 {
                *count -= 1;
                removed.push(line.clone());
            }
        }
    }
    (added, removed)
}

/// The block of a change: a heading with the time of the earlier read, then one `+ ` line per added line
/// and one `- ` line per removed line. The block stays within the smaller of `WATCH_BLOCK_MAX_CHARS` and
/// its share of `max_chars`; the changed lines it leaves out are counted in a last line.
fn changed_block(since: i64, added: &[String], removed: &[String], max_chars: usize) -> String {
    let limit = WATCH_BLOCK_MAX_CHARS.min(max_chars * WATCH_BLOCK_SHARE_PERCENT / 100);
    let mut block = format!("Changes since the last check ({}):", local_time(since));
    let lines = change_lines(added, removed);
    let mut shown = 0;
    for line in &lines {
        if block.chars().count() + 1 + line.chars().count() + FOOTER_RESERVE_CHARS > limit {
            break;
        }
        block.push('\n');
        block.push_str(line);
        shown += 1;
    }
    let more = lines.len() - shown;
    if more > 0 {
        let noun = if more == 1 { "line" } else { "lines" };
        block.push_str(&format!("\n... and {more} more changed {noun}."));
    }
    block
}

/// The `+ ` and `- ` lines of a change. The i-th added line is shown against the i-th removed line, so a
/// long line that was edited in place shows the edit.
fn change_lines(added: &[String], removed: &[String]) -> Vec<String> {
    let added_lines = added.iter().enumerate().map(|(index, line)| {
        format!(
            "+ {}",
            shorten_around_edit(line, removed.get(index).map(String::as_str))
        )
    });
    let removed_lines = removed.iter().enumerate().map(|(index, line)| {
        format!(
            "- {}",
            shorten_around_edit(line, added.get(index).map(String::as_str))
        )
    });
    added_lines.chain(removed_lines).collect()
}

/// A line for the block. A line within `WATCH_LINE_MAX_CHARS` is kept whole. A longer one shows from a few
/// characters before the part that differs from its `counterpart`, or from its start when there is no
/// counterpart or the two lines differ from their first character.
fn shorten_around_edit(line: &str, counterpart: Option<&str>) -> String {
    let chars: Vec<char> = line.chars().collect();
    if chars.len() <= WATCH_LINE_MAX_CHARS {
        return line.to_owned();
    }
    let shared = counterpart.map_or(0, |other| {
        chars
            .iter()
            .zip(other.chars())
            .take_while(|&(mine, theirs)| *mine == theirs)
            .count()
    });
    let room = WATCH_LINE_MAX_CHARS - 2 * ELLIPSIS.len();
    let start = shared
        .saturating_sub(FOCUS_LEAD_CHARS)
        .min(chars.len() - room);
    let end = start + room;
    let mut shown = String::new();
    if start > 0 {
        shown.push_str(ELLIPSIS);
    }
    shown.extend(&chars[start..end]);
    if end < chars.len() {
        shown.push_str(ELLIPSIS);
    }
    shown
}

/// A time of an epoch millisecond count, in local time, as the block shows it.
fn local_time(epoch_ms: i64) -> String {
    DateTime::<Utc>::from_timestamp_millis(epoch_ms).map_or_else(
        || "unknown time".to_owned(),
        |time| time.with_timezone(&Local).format(WHEN_FORMAT).to_string(),
    )
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::commands::tools::web::page_data::PageData;
    use dom_query::Document;

    const SINCE: i64 = 1_700_000_000_000;

    fn lines(items: &[&str]) -> Vec<String> {
        items.iter().map(|item| (*item).to_owned()).collect()
    }

    #[test]
    fn a_first_read_is_a_first_check_in_one_line() {
        let comparison = compare(None, &lines(&["Price 10"]));
        assert_eq!(comparison, Comparison::First);
        let block = comparison.block(8000);
        assert_eq!(block, FIRST_CHECK);
        assert!(!block.contains('\n'));
    }

    #[test]
    fn the_same_lines_say_no_change_with_the_time_of_the_last_check() {
        let comparison = compare(Some((lines(&["a", "b"]), SINCE)), &lines(&["b", "a"]));
        assert_eq!(comparison, Comparison::Same { since: SINCE });
        let block = comparison.block(8000);
        let prefix = "No changes since the last check (";
        assert!(block.starts_with(prefix), "{block}");
        assert_eq!(block, format!("{prefix}{}).", local_time(SINCE)));
        assert_eq!(local_time(SINCE).len(), "2023-11-14 22:13".len());
    }

    #[test]
    fn added_and_removed_lines_are_listed_with_plus_and_minus() {
        let comparison = compare(
            Some((lines(&["Price 10", "Keep"]), SINCE)),
            &lines(&["Price 12", "Keep", "New"]),
        );
        assert_eq!(
            comparison,
            Comparison::Changed {
                since: SINCE,
                added: lines(&["Price 12", "New"]),
                removed: lines(&["Price 10"]),
            }
        );
        assert_eq!(
            comparison.block(8000),
            format!(
                "Changes since the last check ({}):\n+ Price 12\n+ New\n- Price 10",
                local_time(SINCE)
            )
        );
    }

    #[test]
    fn a_moved_line_is_not_a_change_but_a_repeated_one_is_counted() {
        assert_eq!(
            compare(
                Some((lines(&["a", "b", "c"]), SINCE)),
                &lines(&["c", "a", "b"])
            ),
            Comparison::Same { since: SINCE }
        );
        assert_eq!(
            compare(Some((lines(&["x", "x", "y"]), SINCE)), &lines(&["x", "y"])),
            Comparison::Changed {
                since: SINCE,
                added: vec![],
                removed: lines(&["x"]),
            }
        );
    }

    #[test]
    fn lines_are_normalised_and_blank_lines_are_dropped() {
        let page = PageText::plain("  Hello   world \n\n  \nBye".into());
        assert_eq!(page_lines(&page), lines(&["Hello world", "Bye"]));
    }

    #[test]
    fn the_declared_data_comes_before_the_text_as_key_value_lines() {
        let document = Document::from(r#"<meta property="product:price:amount" content="19.90">"#);
        let page = PageText {
            data: PageData::from_document(&document),
            ..PageText::plain("Lamp".into())
        };
        assert_eq!(page_lines(&page), lines(&["price: 19.90", "Lamp"]));
    }

    #[test]
    fn the_block_is_capped_and_counts_the_lines_it_leaves_out() {
        let added: Vec<String> = (0..200)
            .map(|n| format!("line number {n} with some words in it"))
            .collect();
        let block = changed_block(SINCE, &added, &[], 8000);
        assert!(block.chars().count() <= 1500, "{}", block.chars().count());
        let shown = block.lines().filter(|line| line.starts_with("+ ")).count();
        let more: usize = block
            .rsplit("... and ")
            .next()
            .and_then(|rest| rest.split(' ').next())
            .and_then(|count| count.parse().ok())
            .expect("the count of lines left out");
        assert_eq!(shown + more, 200);
        assert!(block.ends_with(" more changed lines."), "{block}");
    }

    #[test]
    fn a_small_budget_takes_at_most_forty_percent() {
        let added: Vec<String> = (0..50).map(|n| format!("changed line {n}")).collect();
        let block = changed_block(SINCE, &added, &[], 1000);
        assert!(block.chars().count() <= 400, "{block}");
        assert!(block.contains("+ changed line 0"));
    }

    #[test]
    fn a_single_left_out_line_is_named_in_the_singular() {
        // Two lines of 200 characters: the first fits the 400-character limit of a 1000 budget, the second does not.
        let added = vec![
            "w".repeat(WATCH_LINE_MAX_CHARS),
            "v".repeat(WATCH_LINE_MAX_CHARS),
        ];
        let block = changed_block(SINCE, &added, &[], 1000);
        assert!(block.ends_with("\n... and 1 more changed line."), "{block}");
        assert_eq!(
            block.lines().filter(|line| line.starts_with("+ ")).count(),
            1
        );
    }

    #[test]
    fn a_long_edited_line_is_shortened_around_the_edit() {
        let before = format!("{}10{}", "a".repeat(600), "b".repeat(600));
        let after = format!("{}12{}", "a".repeat(600), "b".repeat(600));
        let block = changed_block(SINCE, &[after], &[before], 8000);
        let added_line = block
            .lines()
            .find(|line| line.starts_with("+ "))
            .expect("added line");
        assert!(added_line.starts_with("+ ..."), "{added_line}");
        assert!(added_line.contains("a12b"), "{added_line}");
        assert!(added_line.chars().count() <= WATCH_LINE_MAX_CHARS + 2);
    }

    #[test]
    fn a_long_line_without_a_counterpart_is_shortened_from_its_start() {
        let long = format!("{}end", "z".repeat(800));
        let block = changed_block(SINCE, &[long], &[], 8000);
        let added_line = block
            .lines()
            .find(|line| line.starts_with("+ "))
            .expect("added line");
        assert!(added_line.starts_with("+ zzz"), "{added_line}");
        assert!(added_line.ends_with("..."), "{added_line}");
        assert!(!added_line.contains("end"));
    }

    #[test]
    fn cap_lines_keeps_whole_lines_within_the_cap() {
        let kept = cap_lines(lines(&["aaaaaaaaaa", "bbbbbbbbbb", "cccccccccc"]), 25);
        assert_eq!(kept, lines(&["aaaaaaaaaa", "bbbbbbbbbb"]));
        let single = cap_lines(vec!["x".repeat(500)], 100);
        assert_eq!(single.len(), 1);
        assert!(stored_text(&single).chars().count() < 100);
    }

    #[test]
    fn stored_text_reads_back_as_the_same_lines() {
        let original = lines(&["Price 10", "Keep"]);
        assert_eq!(stored_lines(&stored_text(&original)), original);
        assert!(stored_lines("").is_empty());
    }
}
