//! The Markdown of an HTML page for `web_fetch`. The main content comes from Readability (a port of
//! Mozilla's algorithm); a page without one, a page that declares itself a product, and a page whose
//! article keeps too little of its text is converted whole, with its page furniture removed. A form
//! is kept as a plain block with its controls removed, so a price in an order form is read. The data
//! tables Readability dropped are appended to the main content. Links get absolute addresses against
//! the page's final URL. An image is never written as an address: a standalone one with a caption-like
//! alt text becomes `(Image: alt)`, the rest are dropped. Edit links and citation markers go, empty
//! list items go, and the text is tidied. Long links to other documents (PDFs included) are shortened
//! to markers (`links`). When nothing readable comes out, the plain-text reader of `html_text` is used
//! instead. The data the page declares for search engines is read from the same HTML (`page_data`).

mod addresses;
mod article;
mod cleanup;
mod menus;
mod tables;
#[cfg(test)]
mod tests;

pub(super) use addresses::address_end;
pub(super) use article::enough_text;

use super::feeds::declared_feeds;
use super::html_text::{collapse_whitespace, html_to_text};
use super::links::{self, FileLink};
use super::page_data::PageData;
use addresses::unescape_addresses;
use article::{usable_article, without_site_name, ContentScope};
use cleanup::{drop_empty_items, drop_page_noise, resolve_images, resolve_links, write_exponents};
use dom_query::Document;
use dom_smoothie::Readability;
use menus::drop_menus;
use tables::{flatten_unwritable_tables, with_lost_tables};
use url::Url;

/// Elements whose content is never shown in the whole-page conversion. A form is not among them.
const FURNITURE: [&str; 8] = [
    "script", "style", "noscript", "svg", "head", "nav", "footer", "aside",
];

/// Form controls with no text to read: fields, menus and their options, text boxes. Their content
/// goes; the rest of a form stays.
const FORM_CONTROLS: &str = "input, select, option, textarea";

/// Most blank lines kept in a row.
const MAX_BLANK_LINES: usize = 2;

/// What an HTML page reads as: its Markdown (with its document links shortened to markers), the
/// addresses behind those markers, and the data it declares for search engines.
#[derive(Debug, Default, PartialEq, Eq)]
pub(super) struct HtmlPage {
    pub(super) text: String,
    pub(super) files: Vec<FileLink>,
    pub(super) data: PageData,
    pub(super) feeds: Vec<String>,
}

/// The Markdown of an HTML page read from `base`, its final address, with the data the page
/// declares. The parsing runs on the blocking pool, so a large page does not hold up the async
/// runtime. If the blocking task fails (it panicked), the result is empty and the caller reports
/// that the page has no readable text.
pub(super) async fn read_html_page(html: String, base: Url) -> HtmlPage {
    tokio::task::spawn_blocking(move || read_html(&html, &base))
        .await
        .unwrap_or_default()
}

/// Reads one HTML document. Its declared data comes from the document as it is; its text comes from
/// the document with its forms prepared. The plain-text reader is the fallback.
fn read_html(html: &str, base: &Url) -> HtmlPage {
    let document = Document::from(html);
    let data = PageData::from_document(&document);
    let feeds = declared_feeds(&document, base);
    let scope = if data.is_product() {
        ContentScope::WholePage
    } else {
        ContentScope::Article
    };
    prepare_forms(&document);
    let markdown =
        page_markdown(&document.html(), base, scope).unwrap_or_else(|| html_to_text(html));
    // `html_to_text` scans the raw text, not a parsed tree, so it is not a second parse of the page.
    // The document links are shortened here, once, so every read, `start` offset, `find` and watch
    // comparison of the page works on the same text.
    let (text, files) = links::compact(&markdown);
    HtmlPage {
        text,
        files,
        data,
        feeds,
    }
}

/// Each form becomes a plain `div` and its controls go, so the text a form holds (a price, a stock
/// count, a caption) reads with the rest of the page.
fn prepare_forms(document: &Document) {
    document.select(FORM_CONTROLS).remove();
    for form in document.select("form").iter() {
        let inner = form.inner_html();
        form.replace_with_html(format!("<div>{inner}</div>"));
    }
}

/// The Markdown of the page with its title first, from the part of it `scope` names. `None` when the
/// page has no readable text, so the caller can fall back to the plain-text reader. The page's address
/// is not repeated here: the tool output names it in its own header.
fn page_markdown(html: &str, base: &Url, scope: ContentScope) -> Option<String> {
    // One parse serves both readers: the whole-page reader gets a copy of the tree, which Readability
    // is free to change while it parses.
    let document = Document::from(html);
    let page = whole_page(document.clone());
    let mut readability = Readability::with_document(document, Some(base.as_str()), None).ok()?;
    let raw_title = collapse_whitespace(&readability.get_article_title());
    let title = without_site_name(&raw_title);
    let article = match scope {
        ContentScope::Article => readability.parse().ok(),
        ContentScope::WholePage => None,
    };
    let main = article
        .filter(|article| usable_article(&article.text_content, &page))
        .map(|article| with_lost_tables(Document::from(article.content), &page))
        .and_then(|main| body_markdown(main, base));
    let body = match main {
        Some(body) => body,
        None => {
            drop_menus(&page);
            body_markdown(page, base)?
        }
    };
    let markdown = if title.is_empty() {
        body
    } else {
        format!("# {title}\n\n{body}")
    };
    let tidy = tidy(&markdown);
    (!tidy.is_empty()).then_some(tidy)
}

/// The characters of a text that are not whitespace.
pub(super) fn non_space_chars(text: &str) -> usize {
    text.chars().filter(|ch| !ch.is_whitespace()).count()
}

/// The whole page as a document, without its scripts, styles and page furniture.
fn whole_page(document: Document) -> Document {
    for name in FURNITURE {
        document.select(name).remove();
    }
    document
}

/// The Markdown of a document, after its noise, tables, links and images are prepared. `None` when
/// the Markdown is empty.
fn body_markdown(document: Document, base: &Url) -> Option<String> {
    drop_page_noise(&document);
    write_exponents(&document);
    flatten_unwritable_tables(&document);
    resolve_links(&document, base);
    resolve_images(&document);
    drop_empty_items(&document);
    let markdown = unescape_addresses(&document.md(None));
    (!markdown.trim().is_empty()).then_some(markdown)
}

/// Escapes the three characters that would start markup in text written as HTML.
pub(super) fn escape_html(text: &str) -> String {
    text.replace('&', "&amp;")
        .replace('<', "&lt;")
        .replace('>', "&gt;")
}

/// Zero-width characters and control characters, except the line break and the tab.
pub(super) fn is_hidden(ch: char) -> bool {
    matches!(ch, '\u{200B}'..='\u{200D}' | '\u{2060}' | '\u{FEFF}')
        || (ch.is_control() && ch != '\n' && ch != '\t')
}

/// Drops the hidden characters and the trailing spaces of each line, keeps at most
/// `MAX_BLANK_LINES` blank lines in a row, and trims the ends.
fn tidy(markdown: &str) -> String {
    let mut out = String::with_capacity(markdown.len());
    let mut blank_run = 0;
    for raw_line in markdown.lines() {
        let visible: String = raw_line.chars().filter(|&ch| !is_hidden(ch)).collect();
        let line = visible.trim_end();
        if line.is_empty() {
            blank_run += 1;
            if blank_run > MAX_BLANK_LINES {
                continue;
            }
        } else {
            blank_run = 0;
        }
        out.push_str(line);
        out.push('\n');
    }
    out.trim().to_string()
}
