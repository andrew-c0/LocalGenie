//! Cleanup of the page before its Markdown is written: noise, exponents, links and images, and the
//! items with no text.

use super::{escape_html, is_hidden};
use crate::commands::tools::web::html_text::collapse_whitespace;
use dom_query::{Document, Selection};
use url::Url;

/// Page furniture that is never content: Wikipedia's edit-section links, its citation markers (the
/// `reference` superscripts) and text that only prints.
const NOISE_SELECTOR: &str = ".mw-editsection, sup.reference, sup.noprint, span.noprint";

/// Fewest characters of alt text a standalone image needs to be written as `(Image: alt)`. A shorter
/// alt text (a logo, a bullet) is dropped.
const MIN_IMAGE_ALT_CHARS: usize = 8;

/// Removes the edit-section links, the citation markers and a bracketed `[edit]` link left without
/// its section. Superscripts that stay (an exponent such as `km²`) are written as plain text by
/// `write_exponents`.
pub(super) fn drop_page_noise(document: &Document) {
    document.select(NOISE_SELECTOR).remove();
    for marker in document.select("sup").iter() {
        if is_citation_marker(&marker) {
            marker.remove();
        }
    }
    for link in document.select("a").iter() {
        if link.text().trim() == "edit" && link.parent().text().trim() == "[edit]" {
            link.parent().remove();
        }
    }
}

/// Whether a superscript is a citation marker: its text is bracketed (`[12]`, `[note 3]`, `[a]`),
/// or it links to a fragment of the page (`#cite_note-1`).
fn is_citation_marker(marker: &Selection) -> bool {
    let text = marker.text();
    let text = text.trim();
    let bracketed = text.len() > 2 && text.starts_with('[') && text.ends_with(']');
    let fragment_link = marker.select("a[href]").nodes().iter().any(|link| {
        link.attr("href")
            .is_some_and(|href| href.trim().starts_with('#'))
    });
    bracketed || fragment_link
}

/// Writes each superscript that is kept (no link inside it) as plain text. A superscript with a
/// decimal separator reads as it is (a price's cents, `36<sup>,01</sup>`, reads `36,01`). Any other
/// has its digits and signs written as Unicode superscripts: `km<sup>2</sup>` reads `km²`,
/// `10<sup>3</sup>` reads `10³`. Other characters stay as they are.
pub(super) fn write_exponents(document: &Document) {
    for superscript in document.select("sup").iter() {
        if !superscript.select("a[href]").exists() {
            let raw = superscript.text();
            let text = if raw.contains([',', '.']) {
                raw.to_string()
            } else {
                superscript_text(&raw)
            };
            superscript.replace_with_html(escape_html(&text));
        }
    }
}

/// The Unicode superscript form of the digits and signs in `text`. Other characters are kept.
fn superscript_text(text: &str) -> String {
    text.chars()
        .map(|ch| match ch {
            '0' => '⁰',
            '1' => '¹',
            '2' => '²',
            '3' => '³',
            '4' => '⁴',
            '5' => '⁵',
            '6' => '⁶',
            '7' => '⁷',
            '8' => '⁸',
            '9' => '⁹',
            '+' => '⁺',
            '-' => '⁻',
            other => other,
        })
        .collect()
}

/// Links get absolute addresses, and their tooltip (`title`) is dropped, so a link reads
/// `[text](address)`. A link that leads nowhere (a script, mail or a fragment) keeps only its text.
/// A link with no text of its own (a badge, a linked picture) is removed with its image.
pub(super) fn resolve_links(document: &Document, base: &Url) {
    for link in document.select("a").iter() {
        if !has_text(&link) {
            link.remove();
        }
    }
    for link in document.select("a[href]").nodes() {
        let href = link.attr("href").unwrap_or_default();
        link.remove_attr("title");
        match absolute_url(base, &href) {
            Some(url) => link.set_attr("href", &url),
            None => link.remove_attr("href"),
        }
    }
}

/// An image is never written as an address. A standalone one with an alt text of at least
/// `MIN_IMAGE_ALT_CHARS` characters becomes the text `(Image: alt)`; any other image is dropped.
pub(super) fn resolve_images(document: &Document) {
    for image in document.select("img").iter() {
        let alt = collapse_whitespace(&image.attr("alt").unwrap_or_default());
        if alt.chars().count() >= MIN_IMAGE_ALT_CHARS {
            image.replace_with_html(escape_html(&format!("(Image: {alt})")));
        } else {
            image.remove();
        }
    }
}

/// Removes the list items with no visible text (whitespace, or only an image that was dropped), so
/// no bare `-` line remains.
pub(super) fn drop_empty_items(document: &Document) {
    for item in document.select("li").iter() {
        if !has_text(&item) {
            item.remove();
        }
    }
}

/// Whether an element holds any visible text: whitespace and hidden characters do not count.
fn has_text(element: &Selection) -> bool {
    element
        .text()
        .chars()
        .any(|ch| !ch.is_whitespace() && !is_hidden(ch))
}

/// The absolute http or https address of `reference`, resolved against `base`. `None` for an
/// empty reference, a fragment of this page, or any other scheme (javascript, mailto, data).
fn absolute_url(base: &Url, reference: &str) -> Option<String> {
    let reference = reference.trim();
    if reference.is_empty() || reference.starts_with('#') {
        return None;
    }
    let url = base.join(reference).ok()?;
    matches!(url.scheme(), "http" | "https").then(|| url.into())
}
