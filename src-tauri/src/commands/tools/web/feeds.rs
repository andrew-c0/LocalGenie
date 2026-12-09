//! Feeds for `web_fetch`. A page that declares an RSS or Atom feed (`<link rel="alternate">`) gets a
//! `Feed:` line at the top of its first window. A feed read by its own address comes back as a list of
//! its items, newest first as the feed gives them: title, date and link of each. No XML crate is a
//! direct dependency, so the feed is read by a small scanner over its text. Every search stops at the
//! end of the text it has, and every field and item count is capped, so a malformed feed is read as far
//! as it goes and a huge one is cut.
use super::client::check_destination;
use super::html_text::{collapse_whitespace, decode_entities};
use crate::commands::tools::limits::{FEED_FIELD_MAX_CHARS, FEED_MAX_DECLARED, FEED_MAX_ITEMS};
use crate::commands::tools::output::shorten_chars;
use dom_query::Document;
use url::Url;

/// The media types of an RSS or Atom feed, without parameters and in lower case.
const FEED_TYPES: [&str; 2] = ["application/rss+xml", "application/atom+xml"];

/// The words that follow a feed address in the header line.
const FEED_LINE_SUFFIX: &str = "(lists the newest items)";

/// The line a feed with no items reads as.
const NO_ITEMS: &str = "The feed has no items.";

/// The date elements of an item, in the order they are preferred (RSS, then Atom, then Dublin Core).
const DATE_ELEMENTS: [&str; 4] = ["pubDate", "published", "updated", "dc:date"];

/// The address of each feed the page declares with `<link rel="alternate">` and an RSS or Atom type,
/// absolute, in document order, at most `FEED_MAX_DECLARED`. A feed on a private address is not listed.
pub(super) fn declared_feeds(document: &Document, base: &Url) -> Vec<String> {
    document
        .select("link")
        .iter()
        .filter(|link| {
            link.attr("rel")
                .is_some_and(|rel| has_token(&rel, "alternate"))
                && link.attr("type").is_some_and(|kind| is_feed_type(&kind))
        })
        .filter_map(|link| link.attr("href"))
        .filter_map(|href| base.join(href.trim()).ok())
        .filter(|url| check_destination(url).is_ok())
        .take(FEED_MAX_DECLARED)
        .map(|url| url.to_string())
        .collect()
}

/// Whether a media type (with or without parameters, in any case) is an RSS or Atom feed.
pub(super) fn is_feed_type(content_type: &str) -> bool {
    let essence = content_type
        .split(';')
        .next()
        .unwrap_or_default()
        .trim()
        .to_ascii_lowercase();
    FEED_TYPES.contains(&essence.as_str())
}

/// The header lines that name a page's feeds, one line per feed (`Feed: <address> (lists the newest
/// items)`), kept within `room` characters. A feed whose line does not fit is left out; an address is
/// never cut.
pub(super) fn header_lines(feeds: &[String], room: usize) -> String {
    let mut lines = String::new();
    for feed in feeds {
        let line = format!("Feed: {feed} {FEED_LINE_SUFFIX}\n");
        if lines.chars().count() + line.chars().count() <= room {
            lines.push_str(&line);
        }
    }
    lines
}

/// The text of a feed: its title, a blank line, then one line per item (`- Title (date) link`). A text
/// that is not a feed (no title and no items) comes back as it was given.
pub(super) fn feed_text(raw: &str) -> String {
    let feed = parse_feed(raw);
    if feed.title.is_empty() && feed.items.is_empty() {
        return raw.to_string();
    }
    render_feed(&feed)
}

/// A feed's title, its first items (up to `FEED_MAX_ITEMS`) and how many more it had.
#[derive(Debug, Default, PartialEq, Eq)]
struct Feed {
    title: String,
    items: Vec<FeedItem>,
    left_out: usize,
}

/// One item of a feed, with each field as text: its title, its date as the feed wrote it, its link.
#[derive(Debug, Default, PartialEq, Eq)]
struct FeedItem {
    title: String,
    date: String,
    link: String,
}

/// The byte range of one `item` or `entry` in a document, from its opening tag to the end of its closing
/// tag (or to the end of the document when it has none).
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
struct Span {
    start: usize,
    end: usize,
}

fn parse_feed(xml: &str) -> Feed {
    let first_item = next_item(xml, 0).map_or(xml.len(), |span| span.start);
    let title = element_body(&xml[..first_item], "title").map_or(String::new(), display_text);
    let mut feed = Feed {
        title,
        ..Feed::default()
    };
    let mut from = 0;
    while let Some(span) = next_item(xml, from) {
        from = span.end;
        if feed.items.len() < FEED_MAX_ITEMS {
            feed.items.push(read_item(&xml[span.start..span.end]));
        } else {
            feed.left_out += 1;
        }
    }
    feed
}

fn render_feed(feed: &Feed) -> String {
    let mut lines = Vec::new();
    if !feed.title.is_empty() {
        lines.push(feed.title.clone());
        lines.push(String::new());
    }
    if feed.items.is_empty() {
        lines.push(NO_ITEMS.to_string());
    }
    lines.extend(feed.items.iter().map(item_line));
    if feed.left_out > 0 {
        lines.push(format!("... {} more items not listed.", feed.left_out));
    }
    lines.join("\n")
}

/// One item as a line: its title, then its date in brackets and its link when they are known.
fn item_line(item: &FeedItem) -> String {
    let title = if item.title.is_empty() {
        "(untitled)"
    } else {
        item.title.as_str()
    };
    let date = if item.date.is_empty() {
        String::new()
    } else {
        format!(" ({})", item.date)
    };
    let link = if item.link.is_empty() {
        String::new()
    } else {
        format!(" {}", item.link)
    };
    format!("- {title}{date}{link}")
}

fn read_item(block: &str) -> FeedItem {
    let title = element_body(block, "title").map_or(String::new(), display_text);
    let date = DATE_ELEMENTS
        .iter()
        .find_map(|name| {
            element_body(block, name)
                .map(display_text)
                .filter(|date| !date.is_empty())
        })
        .unwrap_or_default();
    FeedItem {
        title,
        date,
        link: item_link(block),
    }
}

/// The link of an item. An Atom `<link href>` counts when its relation is `alternate` or not given; an
/// RSS `<link>` counts by its text. The first link that counts is taken.
fn item_link(block: &str) -> String {
    let mut from = 0;
    let mut text_link = String::new();
    while let Some((start, open_end)) = next_open(block, from, "link") {
        let tag = &block[start..open_end];
        if let Some(href) = attribute(tag, "href") {
            if attribute(tag, "rel").is_none_or(|rel| has_token(rel, "alternate")) {
                return display_text(href);
            }
        } else if text_link.is_empty() && !tag.ends_with("/>") {
            text_link = display_text(body_after(block, open_end, "link"));
        }
        from = open_end;
    }
    text_link
}

/// Whether a space-separated attribute value has `token` in it, in any case.
fn has_token(value: &str, token: &str) -> bool {
    value
        .split_ascii_whitespace()
        .any(|word| word.eq_ignore_ascii_case(token))
}

/// Text for display: the CDATA markers and tags go, the entities are decoded, the white space is
/// collapsed and the result is cut to `FEED_FIELD_MAX_CHARS`.
fn display_text(raw: &str) -> String {
    let unwrapped = raw.replace("<![CDATA[", "").replace("]]>", "");
    let decoded = decode_entities(&strip_tags(&unwrapped));
    shorten_chars(&collapse_whitespace(&decoded), FEED_FIELD_MAX_CHARS)
}

/// The text without its tags. A `<` that does not start a tag (no letter, slash or bang after it, or no
/// closing `>`) stays as it is.
fn strip_tags(text: &str) -> String {
    let mut kept = String::with_capacity(text.len());
    let mut rest = text;
    while let Some(open) = rest.find('<') {
        kept.push_str(&rest[..open]);
        let tag = &rest[open..];
        let starts_tag = tag
            .chars()
            .nth(1)
            .is_some_and(|next| next.is_ascii_alphabetic() || next == '/' || next == '!');
        match tag.find('>') {
            Some(close) if starts_tag => rest = &tag[close + 1..],
            _ => {
                kept.push('<');
                rest = &tag[1..];
            }
        }
    }
    kept.push_str(rest);
    kept
}

/// The position of `needle` in `text` at or after `from`, ignoring ASCII case. `needle` is ASCII, so the
/// position is always a character boundary.
fn find_ci(text: &str, from: usize, needle: &str) -> Option<usize> {
    if needle.is_empty() {
        return None;
    }
    let tail = text.as_bytes().get(from..)?;
    tail.windows(needle.len())
        .position(|window| window.eq_ignore_ascii_case(needle.as_bytes()))
        .map(|at| at + from)
}

/// The next `<name ...>` or `<name/>` tag at or after `from`, as its start and the position after its
/// `>`. The name must end at the tag: `<linked>` is not `<link`.
fn next_open(text: &str, from: usize, name: &str) -> Option<(usize, usize)> {
    let needle = format!("<{name}");
    let mut at = from;
    loop {
        let found = find_ci(text, at, &needle)?;
        let after = found + needle.len();
        let ends_name = matches!(
            text.as_bytes().get(after),
            Some(b'>' | b'/' | b' ' | b'\t' | b'\r' | b'\n')
        );
        if ends_name {
            let close = text[after..].find('>')?;
            return Some((found, after + close + 1));
        }
        at = after;
    }
}

/// The text between the end of an opening tag (`open_end`) and the closing `</name>`, or to the end of
/// the text when the element never closes.
fn body_after<'a>(text: &'a str, open_end: usize, name: &str) -> &'a str {
    let close = format!("</{name}>");
    let end = find_ci(text, open_end, &close).unwrap_or(text.len());
    &text[open_end..end]
}

/// The body of the first `<name>` element of `text`; an empty element (`<name/>`) has an empty body.
fn element_body<'a>(text: &'a str, name: &str) -> Option<&'a str> {
    let (_, open_end) = next_open(text, 0, name)?;
    if text[..open_end].ends_with("/>") {
        return Some("");
    }
    Some(body_after(text, open_end, name))
}

/// The value of attribute `name` in an opening tag, in either quote style. A name only counts after a
/// white space, so `data-href` is not `href`.
fn attribute<'a>(tag: &'a str, name: &str) -> Option<&'a str> {
    let mut from = 0;
    while let Some(at) = find_ci(tag, from, name) {
        from = at + name.len();
        let after_space = at == 0 || tag.as_bytes()[at - 1].is_ascii_whitespace();
        if !after_space {
            continue;
        }
        let Some(after_equals) = tag[from..].trim_start().strip_prefix('=') else {
            continue;
        };
        let value = after_equals.trim_start();
        let Some(quote) = value
            .chars()
            .next()
            .filter(|quote| *quote == '"' || *quote == '\'')
        else {
            continue;
        };
        let inner = &value[quote.len_utf8()..];
        return inner.find(quote).map(|close| &inner[..close]);
    }
    None
}

/// The next item or entry at or after `from`, from its opening tag to its closing tag.
fn next_item(xml: &str, from: usize) -> Option<Span> {
    let (start, name) = ["item", "entry"]
        .into_iter()
        .filter_map(|name| next_open(xml, from, name).map(|(start, _)| (start, name)))
        .min()?;
    let (_, open_end) = next_open(xml, start, name)?;
    let close = format!("</{name}>");
    let end = find_ci(xml, open_end, &close).map_or(xml.len(), |at| at + close.len());
    Some(Span { start, end })
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::commands::tools::web::markdown::read_html_page;

    const RSS: &str = r#"<?xml version="1.0"?>
<rss version="2.0"><channel>
  <title>Primaria &amp; Consiliul</title>
  <link>https://example.ro/</link>
  <item>
    <title>Anunt licitatie</title>
    <link>https://example.ro/anunt/1</link>
    <pubDate>Tue, 01 Dec 2026 10:00:00 GMT</pubDate>
    <description>Ignored text</description>
  </item>
  <item>
    <title><![CDATA[Taxe <b>locale</b> 2027]]></title>
    <link>https://example.ro/anunt/2?a=1&amp;b=2</link>
    <pubDate>Mon, 30 Nov 2026 08:00:00 GMT</pubDate>
  </item>
</channel></rss>"#;

    const ATOM: &str = r#"<?xml version="1.0" encoding="utf-8"?>
<feed xmlns="http://www.w3.org/2005/Atom">
  <title>Lamp news</title>
  <link rel="self" href="https://example.com/feed.atom"/>
  <entry>
    <title>New lamp &#8211; spring</title>
    <link rel="alternate" href="https://example.com/news/spring"/>
    <updated>2026-12-02T09:30:00Z</updated>
  </entry>
  <entry>
    <title>Older post</title>
    <link href="https://example.com/news/older" />
    <published>2026-11-20T09:30:00Z</published>
  </entry>
</feed>"#;

    fn base() -> Url {
        Url::parse("https://example.com/news/").expect("base")
    }

    #[test]
    fn an_rss_feed_reads_as_its_title_and_newest_first_items() {
        assert_eq!(
            feed_text(RSS),
            "Primaria & Consiliul\n\n\
             - Anunt licitatie (Tue, 01 Dec 2026 10:00:00 GMT) https://example.ro/anunt/1\n\
             - Taxe locale 2027 (Mon, 30 Nov 2026 08:00:00 GMT) https://example.ro/anunt/2?a=1&b=2"
        );
    }

    #[test]
    fn an_atom_feed_takes_the_alternate_link_and_the_updated_or_published_date() {
        assert_eq!(
            feed_text(ATOM),
            "Lamp news\n\n\
             - New lamp – spring (2026-12-02T09:30:00Z) https://example.com/news/spring\n\
             - Older post (2026-11-20T09:30:00Z) https://example.com/news/older"
        );
    }

    #[test]
    fn an_item_without_a_title_date_or_link_keeps_the_rest() {
        let xml = "<rss><channel><title>T</title><item><link>https://e.com/x</link></item><item><title>Only title</title></item></channel></rss>";
        assert_eq!(
            feed_text(xml),
            "T\n\n- (untitled) https://e.com/x\n- Only title"
        );
    }

    #[test]
    fn a_feed_with_no_items_says_so() {
        let xml = "<rss><channel><title>Quiet</title></channel></rss>";
        assert_eq!(feed_text(xml), "Quiet\n\nThe feed has no items.");
    }

    #[test]
    fn text_that_is_not_a_feed_comes_back_as_it_was() {
        assert_eq!(feed_text("just words"), "just words");
        assert_eq!(feed_text(""), "");
    }

    #[test]
    fn a_malformed_feed_is_read_as_far_as_it_goes_without_panicking() {
        for xml in [
            "<rss><channel><title>Cut",
            "<item><title>Open item",
            "<item <title>x</title>",
            "<item><link href=\"https://e.com/a",
            "<entry><title>é</title><link href='https://e.com/é'/></entry><item",
            "<<<>>> <item></item></item><entry/>",
        ] {
            let _ = feed_text(xml);
        }
        let cut = feed_text("<item><title>Open item");
        assert_eq!(cut, "- Open item");
    }

    #[test]
    fn a_feed_with_more_items_than_the_cap_counts_the_rest() {
        let items: String = (0..FEED_MAX_ITEMS + 5)
            .map(|n| format!("<item><title>Item {n}</title></item>"))
            .collect();
        let text = feed_text(&format!("<rss><channel>{items}</channel></rss>"));
        assert_eq!(text.lines().count(), FEED_MAX_ITEMS + 1, "{text}");
        assert!(text.ends_with("... 5 more items not listed."), "{text}");
    }

    #[test]
    fn feed_types_are_recognised_with_or_without_parameters_in_any_case() {
        assert!(is_feed_type("application/rss+xml"));
        assert!(is_feed_type("Application/Atom+XML; charset=utf-8"));
        assert!(!is_feed_type("text/xml"));
        assert!(!is_feed_type("text/html"));
    }

    #[test]
    fn declared_feeds_are_absolute_and_in_document_order_and_at_most_two() {
        let html = r#"<html><head>
            <link rel="stylesheet" type="text/css" href="/style.css">
            <link rel="alternate" type="text/html" href="/fr/">
            <link rel="alternate" type="application/rss+xml" title="News" href="feed.xml">
            <link rel="ALTERNATE" type="application/atom+xml; charset=utf-8" href="https://example.com/atom">
            <link rel="alternate" type="application/rss+xml" href="/third.xml">
            </head><body></body></html>"#;
        let document = Document::from(html);
        assert_eq!(
            declared_feeds(&document, &base()),
            [
                "https://example.com/news/feed.xml",
                "https://example.com/atom"
            ]
        );
    }

    #[test]
    fn a_declared_feed_on_a_private_address_is_not_listed() {
        let html =
            r#"<link rel="alternate" type="application/rss+xml" href="http://127.0.0.1/feed">"#;
        let document = Document::from(html);
        assert!(declared_feeds(&document, &base()).is_empty());
    }

    #[test]
    fn the_header_lines_name_each_feed_within_the_room_and_never_cut_an_address() {
        let feeds = vec![
            "https://example.com/feed.xml".to_string(),
            "https://example.com/atom".to_string(),
        ];
        assert_eq!(
            header_lines(&feeds, 1000),
            "Feed: https://example.com/feed.xml (lists the newest items)\n\
             Feed: https://example.com/atom (lists the newest items)\n"
        );
        let one = header_lines(&feeds, 70);
        assert_eq!(
            one,
            "Feed: https://example.com/feed.xml (lists the newest items)\n"
        );
        assert_eq!(header_lines(&feeds, 10), "");
    }

    #[tokio::test]
    async fn a_page_declares_its_feed_through_the_markdown_reader() {
        let html = r#"<html><head><title>News</title>
            <link rel="alternate" type="application/rss+xml" href="/feed.xml"></head>
            <body><p>Text of the news page.</p></body></html>"#;
        let page = read_html_page(html.into(), base()).await;
        assert_eq!(page.feeds, ["https://example.com/feed.xml"]);
    }
}
