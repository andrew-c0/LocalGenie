//! The article of a page: whether Readability's main content is long enough, and keeps its share
//! of the page's text, so it is used instead of the whole page.

use super::non_space_chars;
use dom_query::Document;

/// Fewest characters of text the main content needs to be used. A shorter one is a miss.
const MIN_MAIN_CHARS: usize = 200;

/// Share of the whole page's visible text, in percent, that the Readability article must keep. An
/// article that keeps less is replaced by the whole-page conversion, so the text outside it is kept.
const ARTICLE_MIN_SHARE_PERCENT: usize = 25;

/// The part of a page that is converted: the Readability article when it is long enough and keeps
/// its share of the page (`Article`), or the whole page (`WholePage`).
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub(super) enum ContentScope {
    Article,
    WholePage,
}

/// The title without its site name. A trailing ` · Site` or ` - Site` is cut only when the title
/// already starts with that name: `GitHub - owner/repo: text · GitHub` becomes
/// `GitHub - owner/repo: text`, while `Rust - Wikipedia` keeps its site.
pub(super) fn without_site_name(title: &str) -> &str {
    for separator in [" · ", " - "] {
        let Some((rest, site)) = title.rsplit_once(separator) else {
            continue;
        };
        let site = site.trim();
        if site.is_empty() || rest.trim().is_empty() || !title.starts_with(site) {
            continue;
        }
        return rest.trim_end();
    }
    title
}

/// Whether a page's text is long enough to be its readable content (`MIN_MAIN_CHARS`).
pub(in crate::commands::tools::web) fn enough_text(text: &str) -> bool {
    text.trim().chars().count() >= MIN_MAIN_CHARS
}

/// Whether the Readability article is the page's content: long enough, and it keeps its share of the
/// page's text.
pub(super) fn usable_article(article_text: &str, page: &Document) -> bool {
    enough_text(article_text) && !article_keeps_too_little(article_text, page)
}

/// Whether the article keeps less than `ARTICLE_MIN_SHARE_PERCENT` of the whole page's visible text.
pub(super) fn article_keeps_too_little(article_text: &str, page: &Document) -> bool {
    let page_chars = non_space_chars(&page.select("body").text());
    non_space_chars(article_text) * 100 < page_chars * ARTICLE_MIN_SHARE_PERCENT
}
