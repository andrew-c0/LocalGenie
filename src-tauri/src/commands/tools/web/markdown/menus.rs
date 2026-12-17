//! The menus of a whole-page conversion: the blocks that name themselves a menu, and the blocks that are
//! nearly all links with short labels.

use super::non_space_chars;
use dom_query::{Document, Selection};

/// Blocks that can be a menu: a container of links, a list, a section or a header.
const MENU_BLOCKS: &str = "div, ul, ol, section, header";

/// Elements that make a block content and never a menu: headings, tables, quotes and code.
const MENU_CONTENT: &str = "table, h1, h2, h3, h4, h5, h6, blockquote, pre";

/// Longest paragraph, in characters, that a menu block may hold: a menu's labels are short, a
/// paragraph of text is content.
const MENU_PARAGRAPH_MAX_CHARS: usize = 80;

/// Words of a class or id that name a menu block, in lower case: `megamenu-details`, `skip-links`.
const MENU_HINTS: [&str; 4] = ["menu", "navigation", "navbar", "skip-link"];

/// Fewest links with text a block needs to be a menu by its links.
const MENU_MIN_LINKS: usize = 6;

/// Longest average link label, in characters, of a menu block. Titles of listed items are longer.
const MENU_LABEL_AVG_MAX_CHARS: usize = 30;

/// Most of a menu block's text, in percent, that may be outside its links. A dated list of titles
/// has its dates there, so it is kept.
const MENU_OUTSIDE_LINKS_MAX_PERCENT: usize = 10;

/// Removes the menus of a whole-page conversion: the blocks that declare themselves a navigation or
/// a menu, and the blocks whose text is nearly all links with short labels (skip links, department
/// lists). Content blocks never go (`is_menu`). The outermost menu goes with its inner blocks.
pub(super) fn drop_menus(document: &Document) {
    for block in document.select(MENU_BLOCKS).iter() {
        if is_menu(&block) {
            block.remove();
        }
    }
}

/// Whether a block is a menu: it holds no heading, table, quote or long paragraph, and either names
/// itself a menu or holds enough links with short labels, with little text beside them.
fn is_menu(block: &Selection) -> bool {
    if block.select(MENU_CONTENT).exists() || has_long_paragraph(block) {
        return false;
    }
    if declares_menu(block) {
        return true;
    }
    let text_chars = non_space_chars(&block.text());
    let labels: Vec<usize> = block
        .select("a")
        .iter()
        .map(|link| non_space_chars(&link.text()))
        .filter(|chars| *chars > 0)
        .collect();
    let link_chars: usize = labels.iter().sum();
    let outside_links = text_chars.saturating_sub(link_chars);
    labels.len() >= MENU_MIN_LINKS
        && link_chars <= labels.len() * MENU_LABEL_AVG_MAX_CHARS
        && outside_links * 100 <= text_chars * MENU_OUTSIDE_LINKS_MAX_PERCENT
}

/// Whether a block holds a paragraph longer than `MENU_PARAGRAPH_MAX_CHARS`.
fn has_long_paragraph(block: &Selection) -> bool {
    block
        .select("p")
        .iter()
        .any(|paragraph| non_space_chars(&paragraph.text()) > MENU_PARAGRAPH_MAX_CHARS)
}

/// Whether a block names itself a menu: its role is navigation or menu, or a word of its class or
/// id is one of `MENU_HINTS`.
fn declares_menu(block: &Selection) -> bool {
    let role_menu = block
        .attr("role")
        .is_some_and(|role| matches!(role.trim(), "navigation" | "menu" | "menubar"));
    let named = ["class", "id"].into_iter().any(|name| {
        block.attr(name).is_some_and(|value| {
            let value = value.to_ascii_lowercase();
            MENU_HINTS.iter().any(|hint| value.contains(hint))
        })
    });
    role_menu || named
}
