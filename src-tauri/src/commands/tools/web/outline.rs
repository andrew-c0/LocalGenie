//! The section outline of a long page for `web_fetch`: its Markdown headings, each with the `start`
//! offset a read from that heading begins at. The offsets count characters of the page text, the same
//! text the windows, `find` and the links compaction use. A line inside a fenced code block is not a
//! heading.
use crate::commands::tools::limits::{OUTLINE_HEADING_MAX_CHARS, OUTLINE_MIN_HEADINGS};
use crate::commands::tools::output::shorten_chars;

/// The first line of the outline block.
const OUTLINE_TITLE: &str = "Sections (start offsets):";

/// Most leading spaces a Markdown heading may have.
const HEADING_MAX_INDENT: usize = 3;

/// Deepest Markdown heading level.
const HEADING_MAX_LEVEL: usize = 6;

/// A heading of the page: its level (1 to 6), its text and the character offset its line starts at.
#[derive(Debug, Clone, PartialEq, Eq)]
pub(super) struct Heading {
    level: usize,
    text: String,
    offset: usize,
}

/// The Markdown headings of `text`, in order, each with the offset of its line. A line between two
/// fence lines (``` or ~~~) is code and is not read.
pub(super) fn headings(text: &str) -> Vec<Heading> {
    let mut found = Vec::new();
    let mut offset = 0;
    let mut in_fence = false;
    for line in text.split('\n') {
        let trimmed = line.trim_start();
        if trimmed.starts_with("```") || trimmed.starts_with("~~~") {
            in_fence = !in_fence;
        } else if !in_fence {
            if let Some((level, title)) = heading_of(line) {
                found.push(Heading {
                    level,
                    text: title.to_string(),
                    offset,
                });
            }
        }
        offset += line.chars().count() + 1;
    }
    found
}

/// The level and text of a line that is an ATX heading (`## Title`), or `None`. The hashes must be
/// followed by a space or the end of the line, and a closing run of hashes is not part of the text.
fn heading_of(line: &str) -> Option<(usize, &str)> {
    let indent = line.len() - line.trim_start_matches(' ').len();
    if indent > HEADING_MAX_INDENT {
        return None;
    }
    let rest = &line[indent..];
    let level = rest.bytes().take_while(|byte| *byte == b'#').count();
    if !(1..=HEADING_MAX_LEVEL).contains(&level) {
        return None;
    }
    let after_hashes = &rest[level..];
    if !(after_hashes.is_empty() || after_hashes.starts_with([' ', '\t'])) {
        return None;
    }
    let title = without_closing_hashes(after_hashes.trim());
    (!title.is_empty()).then_some((level, title))
}

/// The heading text without a closing run of hashes (`Title ##` is `Title`; `C#` keeps its hash).
fn without_closing_hashes(title: &str) -> &str {
    let kept = title.trim_end_matches('#');
    if kept.len() < title.len() && (kept.is_empty() || kept.ends_with(' ')) {
        kept.trim_end()
    } else {
        title
    }
}

/// The outline block of `headings` within `cap` characters: its first line, then one line per heading
/// (`<offset>: <heading>`), then a line that counts the headings left out, when there are any. When
/// the headings do not all fit, only the top-level ones (the lowest level present) are listed. `None`
/// when the page has fewer than `OUTLINE_MIN_HEADINGS` headings or the block does not fit at all.
pub(super) fn outline_block(headings: &[Heading], cap: usize) -> Option<String> {
    if headings.len() < OUTLINE_MIN_HEADINGS {
        return None;
    }
    let lines: Vec<String> = headings.iter().map(entry_line).collect();
    let (block, shown) = fitting_listing(&lines, headings.len(), cap)?;
    if shown == lines.len() {
        return Some(block);
    }
    let top = headings.iter().map(|heading| heading.level).min()?;
    let top_lines: Vec<String> = headings
        .iter()
        .filter(|heading| heading.level == top)
        .map(entry_line)
        .collect();
    fitting_listing(&top_lines, headings.len(), cap).map(|(block, _)| block)
}

/// The longest prefix of `lines` whose block fits in `cap`, with the block and how many lines it shows.
/// `total` is the number of headings the page has, so the note counts the ones left out.
fn fitting_listing(lines: &[String], total: usize, cap: usize) -> Option<(String, usize)> {
    let mut best = None;
    for shown in 0..=lines.len() {
        let block = block_of(&lines[..shown], total - shown);
        if block.chars().count() > cap {
            break;
        }
        best = Some((block, shown));
    }
    best
}

/// The block for `lines`, with the count of `left_out` headings that are not in it, when there are any.
fn block_of(lines: &[String], left_out: usize) -> String {
    let mut block = String::from(OUTLINE_TITLE);
    for line in lines {
        block.push('\n');
        block.push_str(line);
    }
    if left_out > 0 {
        block.push_str(&format!("\n... {left_out} more headings not listed."));
    }
    block
}

/// One heading as an outline line: its offset, then its text cut to the heading limit.
fn entry_line(heading: &Heading) -> String {
    format!(
        "{}: {}",
        heading.offset,
        shorten_chars(&heading.text, OUTLINE_HEADING_MAX_CHARS)
    )
}

#[cfg(test)]
mod tests {
    use super::*;

    fn offsets_point_at_their_lines(text: &str, found: &[Heading]) {
        for heading in found {
            let line: String = text.chars().skip(heading.offset).collect();
            let marker = format!("{} {}", "#".repeat(heading.level), heading.text);
            assert!(
                line.starts_with(&marker),
                "{line:?} does not start with {marker:?}"
            );
        }
    }

    #[test]
    fn headings_are_read_with_the_offset_of_their_line() {
        let text = "Intro line\n\n# One\nbody\n## Two\n\u{e9}t\u{e9}\n### Three ###\nend";
        let found = headings(text);
        let texts: Vec<(usize, &str)> = found.iter().map(|h| (h.level, h.text.as_str())).collect();
        assert_eq!(texts, [(1, "One"), (2, "Two"), (3, "Three")]);
        offsets_point_at_their_lines(text, &found);
    }

    #[test]
    fn a_line_inside_a_code_fence_is_not_a_heading() {
        let text = "# Real\n```\n# not a heading\n```\n~~~\n## also not\n~~~\n## Real two\n";
        let texts: Vec<String> = headings(text).into_iter().map(|h| h.text).collect();
        assert_eq!(texts, ["Real", "Real two"]);
    }

    #[test]
    fn only_atx_headings_with_a_space_and_at_most_six_hashes_count() {
        assert_eq!(heading_of("#No space"), None);
        assert_eq!(heading_of("####### seven"), None);
        assert_eq!(heading_of("    # four spaces"), None);
        assert_eq!(heading_of("#"), None);
        assert_eq!(heading_of("  ## indented"), Some((2, "indented")));
        assert_eq!(heading_of("# Title ##"), Some((1, "Title")));
        assert_eq!(heading_of("# C#"), Some((1, "C#")));
        assert_eq!(heading_of("###### deepest"), Some((6, "deepest")));
    }

    #[test]
    fn a_page_with_fewer_than_three_headings_has_no_outline() {
        let text = "# One\ntext\n## Two\ntext";
        assert_eq!(outline_block(&headings(text), 600), None);
    }

    #[test]
    fn the_outline_lists_each_heading_with_its_offset() {
        let text = "Intro\n# One\nbody text\n## Sub\nmore\n# Two\nend";
        let found = headings(text);
        let block = outline_block(&found, 600).expect("outline");
        let expected = format!(
            "Sections (start offsets):\n{}: One\n{}: Sub\n{}: Two",
            found[0].offset, found[1].offset, found[2].offset
        );
        assert_eq!(block, expected);
        offsets_point_at_their_lines(text, &found);
    }

    #[test]
    fn a_long_heading_is_cut_to_the_heading_limit() {
        let long = format!("# {}", "word ".repeat(40));
        let text = format!("{long}\n# A\n# B\n");
        let block = outline_block(&headings(&text), 600).expect("outline");
        let line = block.lines().nth(1).expect("first heading");
        assert!(line.ends_with("..."), "{line}");
        assert!(
            line.chars().count() <= 4 + OUTLINE_HEADING_MAX_CHARS,
            "{line}"
        );
    }

    #[test]
    fn when_the_headings_do_not_fit_the_top_level_ones_are_listed_and_the_rest_counted() {
        let mut text = String::from("# Top\n");
        for n in 0..30 {
            text.push_str(&format!("## Section {n}\ntext\n"));
        }
        let block = outline_block(&headings(&text), 200).expect("outline");
        assert!(block.chars().count() <= 200, "{block}");
        assert!(block.contains(": Top\n"), "{block}");
        assert!(!block.contains("Section 0"), "{block}");
        assert!(
            block.ends_with("\n... 30 more headings not listed."),
            "{block}"
        );
    }

    #[test]
    fn a_block_that_cannot_fit_at_all_gives_no_outline() {
        let text = "# One\n# Two\n# Three\n";
        assert_eq!(outline_block(&headings(text), 10), None);
    }

    #[test]
    fn the_outline_never_exceeds_its_cap() {
        let mut text = String::new();
        for n in 0..300 {
            text.push_str(&format!("# Heading number {n}\ntext\n"));
        }
        for cap in [100, 300, 600] {
            let block = outline_block(&headings(&text), cap).expect("outline");
            assert!(block.chars().count() <= cap, "{cap}: {block}");
        }
    }
}
