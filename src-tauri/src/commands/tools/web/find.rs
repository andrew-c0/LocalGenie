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
mod tests;
