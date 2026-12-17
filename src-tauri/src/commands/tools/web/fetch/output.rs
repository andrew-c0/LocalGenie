//! The text of a `web_fetch` result: the header blocks, the window of page text and its notes.

use super::PageRead;
use crate::commands::tools::limits::{
    HEADER_EXTRA_SHARE_DIVISOR, OUTLINE_MAX_CHARS, OUTLINE_SHARE_DIVISOR,
};
use crate::commands::tools::output::{shorten_chars, text_window, NOTE_RESERVE};
use crate::commands::tools::web::feeds;
use crate::commands::tools::web::find::{self, Search};
use crate::commands::tools::web::links;
use crate::commands::tools::web::outline;
use crate::commands::tools::web::render::PageText;
use crate::commands::tools::web::watch::Comparison;
use crate::commands::tools::ToolOutput;
use reqwest::StatusCode;

pub(super) const NO_TEXT: &str = "(the page has no readable text)";

/// Most characters of the `Source:` address kept in the header, so a long link cannot crowd out the text.
const SOURCE_MAX_CHARS: usize = 1000;
/// The `Source:` address may take at most a quarter of the window, so a small window keeps its text.
const SOURCE_SHARE_DIVISOR: usize = 4;

/// The blocks of a page header that depend on the read: the watch block, the feed lines and the outline
/// (the first window only), and whether the links line is shown.
#[derive(Debug, Default)]
struct HeaderBlocks {
    watch: Option<String>,
    feeds: String,
    outline: Option<String>,
    links_line: bool,
}

/// The tool output: a `Source:` and `Status:` header, the header notes (one line each), the page data
/// block when this is the first window (`start` 0), the watch block when the read is a whole first
/// window of a watched page, a blank line, then the text the read asks for, within the size budget
/// `max_chars`. The header counts against the budget, so the blocks shorten the first window's text
/// and no more: the page data takes at most a quarter of the window, the watch block at most its share.
/// A plain window that shows a document link adds the line that names the links; the room for it is
/// kept back from the text. A find read lists the addresses of its links after the passages. A window
/// that stops early says where to continue; its offsets count the page text only.
pub(super) fn page_output(
    source: &str,
    status: StatusCode,
    page: &PageText,
    read: PageRead<'_>,
    max_chars: usize,
    change: Option<&Comparison>,
) -> Result<ToolOutput, String> {
    let first_window = read.start == 0 && read.find.is_none();
    let mut blocks = HeaderBlocks {
        watch: change
            .filter(|_| first_window)
            .map(|change| change.block(max_chars)),
        ..HeaderBlocks::default()
    };
    let header_for =
        |blocks: &HeaderBlocks| page_header(source, status, page, read.start, max_chars, blocks);
    let reserve = NOTE_RESERVE + read.find.map_or(0, |find| 2 * find.chars().count());
    let links_room = if read.find.is_none() && !page.files.is_empty() {
        links::LINKS_NOTE.chars().count() + 1
    } else {
        0
    };
    let budget_after =
        |header: &str| max_chars.saturating_sub(header.chars().count() + reserve + links_room);

    // The added lines (feeds, then the outline) stay within half the window, counted with the header
    // blocks that are already there, so the page text keeps the rest.
    let half_window = max_chars / 2;
    if first_window {
        let bare = header_for(&blocks);
        let room = half_window.saturating_sub(bare.chars().count());
        let feed_room = room.min(max_chars / HEADER_EXTRA_SHARE_DIVISOR);
        blocks.feeds = feeds::header_lines(&page.feeds, feed_room);
    }
    let with_feeds = header_for(&blocks);
    if first_window && page.text.chars().count() > budget_after(&with_feeds) {
        let room = half_window.saturating_sub(with_feeds.chars().count());
        let outline_cap = OUTLINE_MAX_CHARS
            .min(max_chars / OUTLINE_SHARE_DIVISOR)
            .min(room);
        blocks.outline = outline::outline_block(&outline::headings(&page.text), outline_cap);
    }
    let plain_header = header_for(&blocks);
    let budget = budget_after(&plain_header);
    let Some((body, note)) = read_text(page, read, budget)? else {
        return Ok(ToolOutput {
            content: format!("{plain_header}{NO_TEXT}"),
            truncated: page.cut,
            attachment: None,
        });
    };
    blocks.links_line =
        read.find.is_none() && !links::files_shown_in(&body, &page.files).is_empty();
    let header = if blocks.links_line {
        header_for(&blocks)
    } else {
        plain_header
    };
    let more = !note.is_empty();
    Ok(ToolOutput {
        content: format!("{header}{body}{note}"),
        truncated: more || page.cut,
        attachment: None,
    })
}

/// The header of the tool output: the source, the status, the links line (when the window shows a
/// document link), the notes, the feed lines, a blank line and, for the first window, the page data block,
/// the watch block and the outline (the blocks in `blocks`, already limited to their share). The page
/// data block takes at most a quarter of `max_chars`, as the text does not.
fn page_header(
    source: &str,
    status: StatusCode,
    page: &PageText,
    start: usize,
    max_chars: usize,
    blocks: &HeaderBlocks,
) -> String {
    let source_limit = SOURCE_MAX_CHARS.min(max_chars / SOURCE_SHARE_DIVISOR);
    let mut header = format!(
        "Source: {}\nStatus: {status}\n",
        shorten_chars(source, source_limit)
    );
    if blocks.links_line {
        header.push_str(links::LINKS_NOTE);
        header.push('\n');
    }
    for note in &page.notes {
        header.push_str(note);
        header.push('\n');
    }
    if page.cut {
        header.push_str("Note: only the first 2 MiB of the page was read.\n");
    }
    header.push_str(&blocks.feeds);
    header.push('\n');
    if start == 0 {
        if let Some(block) = page.data.block(max_chars) {
            header.push_str(&block);
            header.push_str("\n\n");
        }
        if let Some(block) = &blocks.watch {
            header.push_str(block);
            header.push_str("\n\n");
        }
        if let Some(block) = &blocks.outline {
            header.push_str(block);
            header.push_str("\n\n");
        }
    }
    header
}

/// The body and the note of one read of the page text within `budget` characters: the plain window,
/// or the passages that match `read.find` with the list of their document links. The note says where
/// to read on, and is empty when there is nothing more. `None` when the page has no text at all.
fn read_text(
    page: &PageText,
    read: PageRead<'_>,
    budget: usize,
) -> Result<Option<(String, String)>, String> {
    let text = page.text.as_str();
    let window = text_window(text, read.start, budget, "page")?;
    if window.total == 0 {
        return Ok(None);
    }
    let Some(find) = read.find else {
        let note = window.note().unwrap_or_default();
        return Ok(Some((window.body, note)));
    };
    let total = window.total;
    match find::search(text, find, read.start, budget, &page.files) {
        Search::NoMatch => Ok(Some((
            find::no_match_text(find, read.start, total),
            String::new(),
        ))),
        Search::Passages {
            body,
            remaining,
            next,
        } => {
            let note = if remaining == 0 {
                String::new()
            } else {
                find::more_note(find, remaining, next)
            };
            Ok(Some((body, note)))
        }
    }
}
