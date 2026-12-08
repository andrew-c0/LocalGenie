//! The `find` argument of `web_fetch`: the passages of a page's text that hold a word or a phrase.
//! Each passage has up to two non-blank lines of context on each side. A context line longer than
//! 200 characters is left out, and it stops the context on its side; the matching line itself is
//! always kept. Overlapping passages are merged, and each is headed by the character offset it
//! starts at, which `start` reads from. Matching ignores case and diacritics. Each character is
//! folded on its own (`ș` and `ş` both fold to `s`, `ă`, `â` and `î` to `a` and `i`), so every
//! offset is a character offset of the page text. A whole phrase is looked for first; only when no
//! line holds it are the lines that hold every word used. The document links the passages show
//! (`links`) are listed after them as `File links:`, within the same budget.
use super::links::{self, FileLink};
use std::ops::Range;

/// Non-blank lines of context kept on each side of a matching line.
const CONTEXT_LINES: usize = 2;

/// Longest context line, in characters, that is kept. A longer line is left out, with the lines
/// beyond it on its side.
const CONTEXT_MAX_CHARS: usize = 200;

/// Most of the budget the `File links:` list may take from the passages: the passages are searched
/// again with the list's room (at most `budget / LIST_SHARE_DIVISOR`) left out, so they never give
/// way to a list entirely.
const LIST_SHARE_DIVISOR: usize = 2;

/// Characters between two passages in the body.
const PASSAGE_SEPARATOR: &str = "\n\n";

/// What a search found: no match at all, or the passages that fit the budget. `remaining` counts the
/// matching lines a call from `next` finds, and `next` is the character offset that call starts from.
#[derive(Debug, PartialEq, Eq)]
pub(super) enum Search {
    NoMatch,
    Passages {
        body: String,
        remaining: usize,
        next: usize,
    },
}

/// Searches `text` from the character `from` for `find`, and returns the passages that fit in
/// `budget` characters, then the `File links:` list of the document links those passages show, if it
/// fits. A passage longer than the budget is cut to a window round its match. The passages give way
/// to the list: they are searched again with room for the whole list, and the list is written in
/// the room they leave, so the body never exceeds `budget`.
pub(super) fn search(
    text: &str,
    find: &str,
    from: usize,
    budget: usize,
    files: &[FileLink],
) -> Search {
    let Some(first) = passages_within(text, find, from, budget) else {
        return Search::NoMatch;
    };
    let shown = links::files_shown_in(&first.body, files);
    let list_room = links::list_block_len(&shown).min(budget / LIST_SHARE_DIVISOR);
    let found = if list_room == 0 {
        first
    } else {
        passages_within(text, find, from, budget - list_room).unwrap_or(first)
    };
    let room = budget.saturating_sub(found.body.chars().count());
    let list = links::list_block(&links::files_shown_in(&found.body, files), room);
    Search::Passages {
        body: format!("{}{list}", found.body),
        remaining: found.remaining,
        next: found.next,
    }
}

/// The passages of one search within `budget` characters, before the document list is added: the
/// body, the matches left after it and the offset the next call starts from. `None` when nothing
/// matches.
struct Found {
    body: String,
    remaining: usize,
    next: usize,
}

fn passages_within(text: &str, find: &str, from: usize, budget: usize) -> Option<Found> {
    let lines = lines_of(text);
    let query = Query::new(find);
    let passages = passages_of(&lines, &matching_lines(&lines, &query, from), from);
    if passages.is_empty() {
        return None;
    }
    let mut body = String::new();
    let mut used = 0;
    let mut next = from;
    for passage in &passages {
        let header = passage_header(passage.head);
        let separator = if body.is_empty() {
            0
        } else {
            PASSAGE_SEPARATOR.len()
        };
        let cost = separator + header.chars().count() + passage.length();
        if used + cost <= budget {
            if !body.is_empty() {
                body.push_str(PASSAGE_SEPARATOR);
            }
            body.push_str(&header);
            body.push_str(&passage_text(&lines, passage));
            used += cost;
            next = passage.end;
            continue;
        }
        if body.is_empty() {
            let window = match_window(
                passage,
                budget.saturating_sub(passage_header(passage.anchor).chars().count()),
            );
            body = format!(
                "{}{}",
                passage_header(window.start),
                passage_text(&lines, passage)
                    .chars()
                    .skip(window.start - passage.head)
                    .take(window.len())
                    .collect::<String>()
            );
            next = window.end;
        }
        break;
    }
    // The matches left are the ones a call from `next` finds, so the count is what that call returns.
    let remaining = matching_lines(&lines, &query, next).len();
    Some(Found {
        body,
        remaining,
        next,
    })
}

/// The note that says how many matches remain and which call gives them.
pub(super) fn more_note(find: &str, remaining: usize, next: usize) -> String {
    let count = if remaining == 1 {
        "1 more match".to_string()
    } else {
        format!("{remaining} more matches")
    };
    format!(
        "\nNote: {count} for \"{find}\". Call again with find=\"{find}\" and start={next} to read on."
    )
}

/// The answer when nothing matches: the query, the offset the search began from (named when it is
/// not the start), and the length of the page.
pub(super) fn no_match_text(find: &str, from: usize, total: usize) -> String {
    let scope = if from == 0 {
        String::new()
    } else {
        format!(" from character {from} on")
    };
    format!("No text{scope} matches \"{find}\". The page has {total} characters.")
}

/// A line of the page text: where it starts, in characters, and its text. Its end is the offset
/// of the line break after it.
struct Line<'a> {
    start: usize,
    text: &'a str,
    chars: usize,
}

impl Line<'_> {
    fn end(&self) -> usize {
        self.start + self.chars
    }

    fn is_blank(&self) -> bool {
        self.text.trim().is_empty()
    }
}

/// The lines of `text`, split at each line break, with their offsets.
fn lines_of(text: &str) -> Vec<Line<'_>> {
    let mut start = 0;
    text.split('\n')
        .map(|line| {
            let chars = line.chars().count();
            let found = Line {
                start,
                text: line,
                chars,
            };
            start += chars + 1;
            found
        })
        .collect()
}

/// A line folded for matching: each kept character with the offset it came from. Whitespace runs
/// become one space, combining marks go, and only the characters from `from` on are kept.
struct Folded {
    chars: Vec<char>,
    at: Vec<usize>,
}

fn fold_line(line: &Line, from: usize) -> Folded {
    let mut folded = Folded {
        chars: Vec::new(),
        at: Vec::new(),
    };
    for (index, ch) in line.text.chars().enumerate() {
        let offset = line.start + index;
        if offset < from {
            continue;
        }
        let kept = if ch.is_whitespace() {
            Some(' ')
        } else {
            fold_char(ch)
        };
        let Some(kept) = kept else { continue };
        if kept == ' ' && folded.chars.last().is_none_or(|last| *last == ' ') {
            continue;
        }
        folded.chars.push(kept);
        folded.at.push(offset);
    }
    folded
}

/// The folded form of one character: lower case, without its diacritic. `None` for a combining
/// mark, which has no letter of its own.
fn fold_char(ch: char) -> Option<char> {
    if ('\u{300}'..='\u{36F}').contains(&ch) {
        return None;
    }
    let lower = ch.to_lowercase().next()?;
    Some(strip_diacritic(lower))
}

fn strip_diacritic(ch: char) -> char {
    match ch {
        'à' | 'á' | 'â' | 'ã' | 'ä' | 'å' | 'ā' | 'ă' | 'ą' => 'a',
        'ç' | 'ć' | 'č' => 'c',
        'ď' | 'đ' => 'd',
        'è' | 'é' | 'ê' | 'ë' | 'ē' | 'ė' | 'ę' | 'ě' => 'e',
        'ğ' => 'g',
        'ì' | 'í' | 'î' | 'ï' | 'ī' | 'į' | 'ı' => 'i',
        'ł' | 'ĺ' | 'ľ' => 'l',
        'ñ' | 'ń' | 'ň' => 'n',
        'ò' | 'ó' | 'ô' | 'õ' | 'ö' | 'ō' | 'ő' | 'ø' => 'o',
        'ŕ' | 'ř' => 'r',
        'ś' | 'š' | 'ş' | 'ș' => 's',
        'ť' | 'ţ' | 'ț' => 't',
        'ù' | 'ú' | 'û' | 'ü' | 'ū' | 'ů' | 'ű' | 'ų' => 'u',
        'ý' | 'ÿ' => 'y',
        'ź' | 'ż' | 'ž' => 'z',
        other => other,
    }
}

/// The query, folded: its whole phrase and its words.
struct Query {
    phrase: Vec<char>,
    words: Vec<Vec<char>>,
}

impl Query {
    fn new(find: &str) -> Self {
        let whole = Line {
            start: 0,
            text: find,
            chars: find.chars().count(),
        };
        let mut phrase = fold_line(&whole, 0).chars;
        if phrase.last() == Some(&' ') {
            phrase.pop();
        }
        let words = find
            .split_whitespace()
            .map(|word| {
                let line = Line {
                    start: 0,
                    text: word,
                    chars: word.chars().count(),
                };
                fold_line(&line, 0).chars
            })
            .filter(|word| !word.is_empty())
            .collect();
        Self { phrase, words }
    }
}

/// A line that matches, with the offset of its first match: where its passage is anchored.
struct MatchLine {
    line: usize,
    anchor: usize,
}

/// The matching lines from `from` on. The whole phrase is looked for in every line first; only when
/// no line holds it are the lines that hold every word returned.
fn matching_lines(lines: &[Line], query: &Query, from: usize) -> Vec<MatchLine> {
    let phrase = phrase_lines(lines, query, from);
    if phrase.is_empty() {
        word_lines(lines, query, from)
    } else {
        phrase
    }
}

fn phrase_lines(lines: &[Line], query: &Query, from: usize) -> Vec<MatchLine> {
    if query.phrase.is_empty() {
        return Vec::new();
    }
    lines
        .iter()
        .enumerate()
        .filter_map(|(index, line)| {
            let folded = fold_line(line, from);
            let at = first_occurrence(&folded.chars, &query.phrase)?;
            Some(MatchLine {
                line: index,
                anchor: folded.at[at],
            })
        })
        .collect()
}

fn word_lines(lines: &[Line], query: &Query, from: usize) -> Vec<MatchLine> {
    if query.words.is_empty() {
        return Vec::new();
    }
    lines
        .iter()
        .enumerate()
        .filter_map(|(index, line)| {
            let folded = fold_line(line, from);
            let anchors = query
                .words
                .iter()
                .map(|word| first_occurrence(&folded.chars, word).map(|at| folded.at[at]))
                .collect::<Option<Vec<usize>>>()?;
            Some(MatchLine {
                line: index,
                anchor: anchors.into_iter().min()?,
            })
        })
        .collect()
}

fn first_occurrence(haystack: &[char], needle: &[char]) -> Option<usize> {
    if needle.is_empty() || needle.len() > haystack.len() {
        return None;
    }
    haystack
        .windows(needle.len())
        .position(|window| window == needle)
}

/// Matching lines and their context, as one passage: the lines from `first` to `last` (raw line
/// indexes), the offset it is anchored at, and the offsets it starts and ends at.
struct Passage {
    first: usize,
    last: usize,
    anchor: usize,
    head: usize,
    end: usize,
}

impl Passage {
    fn length(&self) -> usize {
        self.end - self.head
    }
}

/// The passages of the hits: each hit with its context, merged where the contexts meet. The
/// passage starts at its first line, or at `from` when that line starts before it.
fn passages_of(lines: &[Line], hits: &[MatchLine], from: usize) -> Vec<Passage> {
    let content: Vec<usize> = lines
        .iter()
        .enumerate()
        .filter(|(_, line)| !line.is_blank())
        .map(|(index, _)| index)
        .collect();
    // Each span is (first, last) in positions of `content`, with the anchor of its first hit.
    let mut spans: Vec<(usize, usize, usize)> = Vec::new();
    for hit in hits {
        let Ok(position) = content.binary_search(&hit.line) else {
            continue;
        };
        let first = context_before(lines, &content, position);
        let last = context_after(lines, &content, position);
        match spans.last_mut() {
            Some(span) if first <= span.1 + 1 => span.1 = span.1.max(last),
            _ => spans.push((first, last, hit.anchor)),
        }
    }
    spans
        .into_iter()
        .map(|(first, last, anchor)| {
            let first_line = content[first];
            let last_line = content[last];
            Passage {
                first: first_line,
                last: last_line,
                anchor,
                head: lines[first_line].start.max(from),
                end: lines[last_line].end(),
            }
        })
        .collect()
}

/// The first position in `content` of the context before the line at `position`: up to
/// `CONTEXT_LINES` lines, stopping before a line that is too long for context.
fn context_before(lines: &[Line], content: &[usize], position: usize) -> usize {
    let mut first = position;
    while position - first < CONTEXT_LINES && first > 0 && fits_context(lines, content[first - 1]) {
        first -= 1;
    }
    first
}

/// The last position in `content` of the context after the line at `position`: up to
/// `CONTEXT_LINES` lines, stopping before a line that is too long for context.
fn context_after(lines: &[Line], content: &[usize], position: usize) -> usize {
    let mut last = position;
    while last - position < CONTEXT_LINES
        && last + 1 < content.len()
        && fits_context(lines, content[last + 1])
    {
        last += 1;
    }
    last
}

/// Whether a line may be shown as context: it is not longer than `CONTEXT_MAX_CHARS`.
fn fits_context(lines: &[Line], line: usize) -> bool {
    lines[line].chars <= CONTEXT_MAX_CHARS
}

/// The text of a passage: its lines joined, from its head to its end.
fn passage_text(lines: &[Line], passage: &Passage) -> String {
    let base = lines[passage.first].start;
    let joined = lines[passage.first..=passage.last]
        .iter()
        .map(|line| line.text)
        .collect::<Vec<&str>>()
        .join("\n");
    joined
        .chars()
        .skip(passage.head - base)
        .take(passage.length())
        .collect()
}

fn passage_header(at: usize) -> String {
    format!("[at {at}]\n")
}

/// The window of at most `budget` characters of a passage that holds its match: it starts a
/// quarter of the budget before the match when the passage allows, and never leaves the passage.
fn match_window(passage: &Passage, budget: usize) -> Range<usize> {
    let latest_start = passage.end.saturating_sub(budget).max(passage.head);
    let start = passage
        .anchor
        .saturating_sub(budget / 4)
        .clamp(passage.head, latest_start);
    start..(start + budget).min(passage.end)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn body_of(search: Search) -> (String, usize, usize) {
        match search {
            Search::Passages {
                body,
                remaining,
                next,
            } => (body, remaining, next),
            Search::NoMatch => panic!("expected passages"),
        }
    }

    fn page_lines(count: usize) -> String {
        (1..=count)
            .map(|n| format!("Line {n} of the page"))
            .collect::<Vec<_>>()
            .join("\n")
    }

    /// `search` of a page with no document links.
    fn search(text: &str, find: &str, from: usize, budget: usize) -> Search {
        super::search(text, find, from, budget, &[])
    }

    fn long_line(marker: &str, chars: usize) -> String {
        format!("{marker}{}", "x".repeat(chars - marker.chars().count()))
    }

    /// `count` entries, each one line of a long listing with a document link, as the markdown reads.
    fn listing(count: usize) -> String {
        (1..=count)
            .map(|n| {
                let url = format!(
                    "https://www.primaria-iasi.ro/dm_iasi/portal.nsf/atasament/{n:032x}/$FILE/Licitatie%20Decebal.pdf?Open"
                );
                format!(
                    "- Licitatie Decebal nr. {n}, [anunt {n}]({url}) {}",
                    "text ".repeat(70)
                )
            })
            .collect::<Vec<_>>()
            .join("\n")
    }

    #[test]
    fn a_long_context_line_is_left_out_and_stops_the_context_on_its_side() {
        let text = format!(
            "far before\n{}\nnear before\nTARGET\nnear after\n{}\nfar after",
            long_line("L", 210),
            long_line("M", 250)
        );
        let (body, _, _) = body_of(search(&text, "target", 0, 2000));
        assert!(body.contains("near before"), "{body}");
        assert!(body.contains("near after"), "{body}");
        assert!(!body.contains("far before"), "{body}");
        assert!(!body.contains("LLL"), "{body}");
        assert!(!body.contains("MMM"), "{body}");
        assert!(!body.contains("far after"), "{body}");
    }

    #[test]
    fn a_context_line_of_exactly_the_limit_is_kept() {
        let text = format!("{}\nTARGET\n", long_line("E", 200));
        let (body, _, _) = body_of(search(&text, "target", 0, 2000));
        assert!(body.contains(&long_line("E", 200)), "{body}");
    }

    #[test]
    fn a_matching_line_longer_than_the_context_limit_is_kept_whole() {
        let text = format!("before\n{}\nafter\n", long_line("TARGET ", 400));
        let (body, _, _) = body_of(search(&text, "target", 0, 2000));
        assert!(body.contains(&long_line("TARGET ", 400)), "{body}");
        assert!(body.contains("before") && body.contains("after"), "{body}");
    }

    #[test]
    fn six_long_entries_fit_a_4000_budget_with_their_file_links() {
        let (compact, files) = links::compact(&listing(6));
        assert_eq!(files.len(), 6);
        let Search::Passages {
            body, remaining, ..
        } = super::search(&compact, "licitatie", 0, 4000, &files)
        else {
            panic!("expected passages");
        };
        assert_eq!(remaining, 0, "{body}");
        assert!(
            body.chars().count() <= 4000,
            "{} chars",
            body.chars().count()
        );
        for n in 1..=6 {
            assert!(body.contains(&format!("nr. {n},")), "entry {n}: {body}");
        }
        assert!(body.contains("\n\nFile links:\n"), "{body}");
        for file in &files {
            assert!(
                body.contains(&format!("file:{} = {}", file.id, file.url)),
                "{body}"
            );
        }
        assert!(body.ends_with(&format!("= {}", files[5].url)), "{body}");
    }

    #[test]
    fn the_file_links_list_names_only_the_addresses_the_passages_show() {
        let text = format!(
            "first [a](https://example.org/atasament/{}/one.pdf?Open)\n{}\nsecond [b](https://example.org/atasament/{}/two.pdf?Open)\n{}",
            "1".repeat(40),
            "filler line\n".repeat(10),
            "2".repeat(40),
            "more\n".repeat(10),
        );
        let (compact, files) = links::compact(&text);
        assert_eq!(files.len(), 2);
        let Search::Passages {
            body, remaining, ..
        } = super::search(&compact, "first", 0, 2000, &files)
        else {
            panic!("expected passages");
        };
        assert_eq!(remaining, 0, "{body}");
        assert!(body.contains(&files[0].url), "{body}");
        assert!(!body.contains(&files[1].url), "{body}");
    }

    #[test]
    fn a_file_link_list_never_takes_the_passages_away_and_never_exceeds_the_budget() {
        let text = listing(12);
        let (compact, files) = links::compact(&text);
        for budget in [200, 500, 1000, 2000, 4000] {
            let Search::Passages { body, .. } =
                super::search(&compact, "licitatie", 0, budget, &files)
            else {
                panic!("expected passages");
            };
            assert!(
                body.chars().count() <= budget,
                "{budget}: {} chars",
                body.chars().count()
            );
            if budget >= 2000 {
                assert!(body.contains("[at "), "{budget}: {body}");
            }
        }
    }

    #[test]
    fn a_marker_given_as_the_find_term_matches_its_line_as_plain_text() {
        let text = format!(
            "- [anunt](https://example.org/atasament/{}/anunt.pdf?Open)\nother line",
            "3".repeat(40)
        );
        let (compact, files) = links::compact(&text);
        let find = links::marker(&files[0].id);
        let (body, _, _) = match super::search(&compact, &find, 0, 2000, &files) {
            Search::Passages {
                body,
                remaining,
                next,
            } => (body, remaining, next),
            Search::NoMatch => panic!("expected passages"),
        };
        assert!(body.starts_with("[at 0]\n- [anunt](file:"), "{body}");
    }

    #[test]
    fn matching_ignores_case_and_diacritics_both_ways() {
        let text = "Prețul final este de 36 Lei.\nAlt rând fără nimic.";
        for find in ["pret", "PRET", "preț", "Preţ"] {
            let (body, _, _) = body_of(search(text, find, 0, 1000));
            assert!(body.contains("Prețul final"), "{find}: {body}");
        }
        let plain = "Pret mic.\nAltceva.";
        let (body, _, _) = body_of(search(plain, "preț", 0, 1000));
        assert!(body.contains("Pret mic"), "{body}");
    }

    #[test]
    fn romanian_letters_match_their_plain_forms() {
        let text = "Șoseaua și țara, ăsta, îmbrăcat, â.\nRest.";
        for find in ["soseaua", "ŞOSEAUA", "tara", "asta", "imbracat", "ta"] {
            let (body, _, _) = body_of(search(text, find, 0, 1000));
            assert!(body.contains("Șoseaua"), "{find}: {body}");
        }
    }

    #[test]
    fn a_combining_mark_in_the_page_does_not_break_the_match() {
        // "pre" + combining acute + "t" + combining breve on the next letter.
        let text = "Cu\u{301} pret\u{306}a mare.\nAltceva";
        let (body, _, _) = body_of(search(text, "pret", 0, 1000));
        assert!(body.contains("mare"), "{body}");
    }

    #[test]
    fn a_passage_is_headed_by_the_offset_it_starts_at() {
        let text = format!("{}\nTarget here.\n{}", page_lines(5), page_lines(5));
        let (body, remaining, next) = body_of(search(&text, "target", 0, 1000));
        let head = text.find("Line 4").expect("line 4");
        let expected = "Line 4 of the page\nLine 5 of the page\nTarget here.\nLine 1 of the page\nLine 2 of the page";
        assert_eq!(body, format!("[at {head}]\n{expected}"));
        assert_eq!(remaining, 0);
        assert_eq!(next, head + expected.chars().count());
    }

    #[test]
    fn each_side_keeps_two_non_blank_lines_of_context() {
        let text = "one\ntwo\nthree\nfour\nTARGET\nsix\nseven\neight\nnine";
        let (body, _, _) = body_of(search(text, "target", 0, 1000));
        assert_eq!(body, "[at 8]\nthree\nfour\nTARGET\nsix\nseven");
    }

    #[test]
    fn blank_lines_do_not_count_as_context() {
        let text =
            "x0\n\n\n\n\n\n\n\nx1\n\n\n\n\n\nTARGET\n\n\n\n\n\ny1\n\n\n\n\n\nz1\n\n\n\n\n\nw1";
        let (body, _, _) = body_of(search(text, "target", 0, 1000));
        assert!(body.contains("x0") && body.contains("x1"), "{body}");
        assert!(body.contains("y1") && body.contains("z1"), "{body}");
        assert!(!body.contains("w1"), "{body}");
    }

    #[test]
    fn overlapping_contexts_merge_into_one_passage() {
        let text = format!(
            "{}\nHit alpha\nmid\nHit beta\n{}",
            page_lines(2),
            page_lines(2)
        );
        let (body, remaining, _) = body_of(search(&text, "hit", 0, 1000));
        assert_eq!(body.matches("[at ").count(), 1, "{body}");
        assert!(body.contains("Hit alpha") && body.contains("Hit beta"));
        assert_eq!(remaining, 0);
    }

    #[test]
    fn distant_matches_are_separate_passages() {
        let filler = "filler line\n".repeat(10);
        let text = format!("Match one\n{filler}Match two\n");
        let (body, _, _) = body_of(search(&text, "match", 0, 1000));
        assert_eq!(body.matches("[at ").count(), 2, "{body}");
        assert!(body.contains("\n\n[at "), "{body}");
    }

    #[test]
    fn the_whole_phrase_is_looked_for_before_the_words() {
        let text = format!(
            "the red fox\n{}red and then a fox jumps\n",
            "filler\n".repeat(5)
        );
        let (body, _, _) = body_of(search(&text, "red fox", 0, 1000));
        assert!(body.starts_with("[at 0]\nthe red fox"), "{body}");
        assert!(!body.contains("then a fox"), "{body}");
    }

    #[test]
    fn when_no_line_has_the_phrase_the_lines_with_all_words_match() {
        let text = "fox then red\nnothing here\nred is near the fox\n";
        let (body, _, _) = body_of(search(text, "red fox", 0, 1000));
        assert!(body.contains("fox then red"), "{body}");
        assert!(body.contains("red is near the fox"), "{body}");
        assert_eq!(body.matches("[at ").count(), 1, "{body}");
    }

    #[test]
    fn no_match_is_none_and_the_no_match_text_names_the_length() {
        assert_eq!(search("alpha beta", "gamma", 0, 1000), Search::NoMatch);
        assert_eq!(
            no_match_text("gamma", 0, 4321),
            "No text matches \"gamma\". The page has 4321 characters."
        );
        assert_eq!(
            no_match_text("gamma", 900, 4321),
            "No text from character 900 on matches \"gamma\". The page has 4321 characters."
        );
    }

    #[test]
    fn a_blank_or_diacritic_only_find_matches_nothing() {
        assert_eq!(search("abc", "", 0, 1000), Search::NoMatch);
        assert_eq!(search("abc", "\u{301}", 0, 1000), Search::NoMatch);
    }

    #[test]
    fn search_from_a_position_ignores_the_text_before_it() {
        let text = "match early\nfiller\nmatch late\n";
        let from = text.find("match late").expect("late");
        let (body, _, _) = body_of(search(text, "match", from, 1000));
        assert!(
            body.starts_with(&format!("[at {from}]\nmatch late")),
            "{body}"
        );
        assert!(!body.contains("early"), "{body}");
    }

    #[test]
    fn more_passages_than_fit_are_counted_and_the_cursor_gives_the_next_one() {
        let filler = "filler line of text\n".repeat(8);
        let text: String = (0..5).map(|n| format!("match {n}\n{filler}")).collect();
        let (body, remaining, next) = body_of(search(&text, "match", 0, 120));
        assert!(body.chars().count() <= 120, "{body}");
        assert!(remaining >= 3, "{remaining}: {body}");
        let (later, later_remaining, _) = body_of(search(&text, "match", next, 120));
        assert!(
            later.contains("match 1") || later.contains("match 2"),
            "{later}"
        );
        assert!(later_remaining < remaining);
    }

    #[test]
    fn a_very_long_line_is_cut_round_its_match_within_the_budget() {
        let line = format!("{}needle{}", "a ".repeat(4000), "b ".repeat(4000));
        let budget = 300;
        let (body, remaining, next) = body_of(search(&line, "needle", 0, budget));
        assert!(
            body.chars().count() <= budget,
            "{} chars",
            body.chars().count()
        );
        assert!(body.contains("needle"), "{body}");
        assert!(body.starts_with("[at "), "{body}");
        // The one match is inside the window, so the call from the cut finds nothing more.
        assert_eq!(remaining, 0);
        assert!(next > 0);
        assert_eq!(search(&line, "needle", next, budget), Search::NoMatch);
    }

    #[test]
    fn a_second_match_on_a_cut_line_is_counted_and_found_by_the_next_call() {
        let line = format!("first {}second {}", "a ".repeat(3000), "b ".repeat(3000));
        let (body, remaining, next) = body_of(search(&line, "first", 0, 300));
        assert!(body.contains("first"), "{body}");
        assert_eq!(remaining, 0);
        let (later, later_remaining, _) = body_of(search(&line, "second", next, 300));
        assert!(later.contains("second"), "{later}");
        assert_eq!(later_remaining, 0);
        let (cut, count, _) = body_of(search(&line, "a", 0, 300));
        assert!(cut.chars().count() <= 300);
        assert!(count > 0);
    }

    #[test]
    fn a_long_line_cut_round_a_match_keeps_its_match_inside_the_window() {
        let line = format!("{}needle", "x".repeat(5000));
        let (body, _, _) = body_of(search(&line, "needle", 0, 400));
        assert!(body.chars().count() <= 400);
        assert!(body.ends_with("needle"), "{body}");
    }

    #[test]
    fn the_more_note_says_how_many_remain_and_the_call_to_make() {
        assert_eq!(
            more_note("pret", 3, 4567),
            "\nNote: 3 more matches for \"pret\". Call again with find=\"pret\" and start=4567 to read on."
        );
        assert_eq!(
            more_note("pret", 1, 9),
            "\nNote: 1 more match for \"pret\". Call again with find=\"pret\" and start=9 to read on."
        );
    }

    #[test]
    fn the_more_note_never_uses_the_reading_progress_wording() {
        let note = more_note("x", 2, 10);
        assert!(!note.contains("[truncated: showing characters"), "{note}");
    }

    #[test]
    fn a_passage_is_not_repeated_by_the_next_call() {
        let filler = "filler line of text\n".repeat(8);
        let text: String = (0..4).map(|n| format!("match {n}\n{filler}")).collect();
        let mut from = 0;
        let mut seen = Vec::new();
        for _ in 0..10 {
            match search(&text, "match", from, 150) {
                Search::NoMatch => break,
                Search::Passages {
                    body,
                    remaining,
                    next,
                } => {
                    for n in 0..4 {
                        if body.contains(&format!("match {n}\n")) {
                            seen.push(n);
                        }
                    }
                    if remaining == 0 {
                        break;
                    }
                    from = next;
                }
            }
        }
        assert_eq!(seen, vec![0, 1, 2, 3]);
    }
}
