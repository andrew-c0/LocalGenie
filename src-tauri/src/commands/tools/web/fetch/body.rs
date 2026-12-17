//! The kind of a page body: what its content type declares, the cap on the bytes read, and the text
//! of a text body.

use crate::commands::tools::limits::{FETCH_MAX_BYTES, PDF_MAX_BYTES};
use crate::commands::tools::web::feeds;
use crate::commands::tools::web::pdf;
use reqwest::header::CONTENT_TYPE;
use reqwest::Response;

/// How the body of an accepted page is read.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub(super) enum BodyKind {
    Html,
    Text,
    Feed,
    Pdf,
}

/// What the content type of a response says its body is. A missing or generic type (`Sniffed`) is read
/// as a PDF only when the bytes are one; otherwise the refusal it carries is returned.
#[derive(Debug, Clone, PartialEq, Eq)]
pub(super) enum Declared {
    Known(BodyKind),
    Sniffed(String),
}
pub(super) fn content_type(response: &Response) -> Option<String> {
    response
        .headers()
        .get(CONTENT_TYPE)
        .and_then(|value| value.to_str().ok())
        .map(str::to_owned)
}
/// What the content type says the body is, or the refusal that names the type. Text, feeds and PDFs are
/// read; a missing or generic type is sniffed once the body is read.
pub(super) fn declared_kind(content_type: Option<&str>) -> Result<Declared, String> {
    let mime = content_type
        .unwrap_or_default()
        .split(';')
        .next()
        .unwrap_or_default()
        .trim()
        .to_ascii_lowercase();
    match mime.as_str() {
        "" => Ok(Declared::Sniffed(
            "The page has no content type, so it cannot be read as text.".into(),
        )),
        "application/octet-stream" => Ok(Declared::Sniffed(unsupported_type(&mime))),
        "application/pdf" => Ok(Declared::Known(BodyKind::Pdf)),
        "text/html" | "application/xhtml+xml" => Ok(Declared::Known(BodyKind::Html)),
        "text/plain" | "text/markdown" | "application/json" | "application/xml" | "text/xml" => {
            Ok(Declared::Known(BodyKind::Text))
        }
        feed if feeds::is_feed_type(feed) => Ok(Declared::Known(BodyKind::Feed)),
        other => Err(unsupported_type(other)),
    }
}

/// The refusal of a content type that is not read.
fn unsupported_type(mime: &str) -> String {
    format!(
        "This page is of type {mime}. web_fetch reads text pages only: HTML, plain text, Markdown, JSON, XML, RSS or Atom feeds, and PDF files."
    )
}

/// The most bytes read for a body: a PDF, or one that may be a PDF, gets the PDF cap; any other body the
/// page cap.
pub(super) fn body_cap(declared: &Declared) -> usize {
    match declared {
        Declared::Known(BodyKind::Pdf) | Declared::Sniffed(_) => PDF_MAX_BYTES,
        Declared::Known(_) => FETCH_MAX_BYTES,
    }
}

/// The kind of a body: the declared kind, or for a sniffed type a PDF when the bytes start as one.
/// Otherwise the refusal the type carries.
pub(super) fn resolve_kind(declared: Declared, bytes: &[u8]) -> Result<BodyKind, String> {
    match declared {
        Declared::Known(kind) => Ok(kind),
        Declared::Sniffed(refusal) => {
            if pdf::is_pdf(bytes) {
                Ok(BodyKind::Pdf)
            } else {
                Err(refusal)
            }
        }
    }
}

/// Text files keep their words; only the line endings and the ends are tidied.
pub(super) fn plain_text(raw: &str) -> String {
    raw.replace("\r\n", "\n").trim().to_string()
}
