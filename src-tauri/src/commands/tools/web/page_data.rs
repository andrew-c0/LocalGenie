//! The data a page declares for search engines, read from the HTML `web_fetch` converts: the
//! description and Open Graph tags, the article and price meta tags, and the JSON-LD items of the
//! schema.org `Product`, `Article`, `NewsArticle` and `Event` types. Its block heads the first window
//! of a page, so the model reads a price or a date before the text. A JSON-LD block that is not JSON
//! is skipped, and so is any item type not listed here (a `BreadcrumbList`, say).
use super::html_text::collapse_whitespace;
use crate::commands::tools::output::shorten_chars;
use dom_query::Document;
use serde_json::{Map, Value};

/// The first line of the block.
const BLOCK_HEADING: &str = "Page data (declared by the site):";

/// Most characters of the whole block.
const BLOCK_MAX_CHARS: usize = 800;

/// The block may take at most one part in this many of the window, so the page text keeps its room.
const BLOCK_SHARE_DIVISOR: usize = 4;

/// Most characters of one value. A longer one is cut with `...`.
const VALUE_MAX_CHARS: usize = 200;

/// The schema.org address prefixes a value may carry (`https://schema.org/InStock`).
const SCHEMA_PREFIXES: [&str; 2] = ["https://schema.org/", "http://schema.org/"];

/// The `type` of a JSON-LD block, compared without case.
const JSON_LD_TYPE: &str = "application/ld+json";

/// The meta tags read, as (selector, key), in the order they are listed. The description comes from
/// the page's own tag and from Open Graph; the duplicate value is dropped.
const META_TAGS: [(&str, &str); 7] = [
    ("meta[property='og:title']", "title"),
    ("meta[name='description']", "description"),
    ("meta[property='og:description']", "description"),
    ("meta[property='article:published_time']", "published"),
    ("meta[property='article:modified_time']", "modified"),
    ("meta[property='product:price:amount']", "price"),
    ("meta[property='product:price:currency']", "currency"),
];

/// What a page declares: its `key: value` fields in priority order, and whether it declares itself a
/// product (an `og:type` of `product`, or a JSON-LD `Product`).
#[derive(Debug, Clone, Default, PartialEq, Eq)]
pub(super) struct PageData {
    is_product: bool,
    fields: Vec<(&'static str, String)>,
}

impl PageData {
    /// The data a document declares: its meta tags first, then its JSON-LD items in document order.
    pub(super) fn from_document(document: &Document) -> Self {
        let mut data = Self::default();
        data.add_meta_tags(document);
        for item in json_ld_items(document) {
            data.add_item(&item);
        }
        data
    }

    /// Whether the page declares itself a product.
    pub(super) fn is_product(&self) -> bool {
        self.is_product
    }

    /// Every field as one `key: value` line, in order, with no cap. A scheduled watch compares these.
    pub(super) fn lines(&self) -> Vec<String> {
        self.fields
            .iter()
            .map(|(key, value)| format!("{key}: {value}"))
            .collect()
    }

    /// The block of the fields: the heading, then one `key: value` line each, in order. It stops
    /// before the first line that would take it past its cap, the lesser of `BLOCK_MAX_CHARS` and
    /// a quarter of `max_chars`. `None` when no field fits.
    pub(super) fn block(&self, max_chars: usize) -> Option<String> {
        let limit = BLOCK_MAX_CHARS.min(max_chars / BLOCK_SHARE_DIVISOR);
        let mut text = BLOCK_HEADING.to_string();
        let mut used = BLOCK_HEADING.chars().count();
        let mut lines = 0;
        for (key, value) in &self.fields {
            let line = format!("\n{key}: {value}");
            let line_chars = line.chars().count();
            if used + line_chars > limit {
                break;
            }
            used += line_chars;
            text.push_str(&line);
            lines += 1;
        }
        (lines > 0).then_some(text)
    }

    /// Adds `raw` under `key`: whitespace collapsed and capped, and skipped when it is empty or
    /// already shown under any key.
    fn add(&mut self, key: &'static str, raw: &str) {
        let value = shorten_chars(&collapse_whitespace(raw), VALUE_MAX_CHARS);
        if value.is_empty() || self.fields.iter().any(|(_, shown)| *shown == value) {
            return;
        }
        self.fields.push((key, value));
    }

    /// Adds each text value of a JSON value under `key`.
    fn add_values(&mut self, key: &'static str, value: Option<&Value>) {
        for text in plain_values(value) {
            self.add(key, &text);
        }
    }

    fn add_meta_tags(&mut self, document: &Document) {
        for (selector, key) in META_TAGS {
            if let Some(content) = document.select(selector).attr("content") {
                self.add(key, &content);
            }
        }
        if let Some(kind) = document.select("meta[property='og:type']").attr("content") {
            self.add("type", &kind);
            self.is_product |= is_product_type(&kind);
        }
    }

    /// Reads one JSON-LD item by its types. An item may carry several types.
    fn add_item(&mut self, item: &Map<String, Value>) {
        let types = type_names(item);
        if types.contains(&"Product") {
            self.is_product = true;
            self.add_product(item);
        }
        if types
            .iter()
            .any(|kind| matches!(*kind, "Article" | "NewsArticle"))
        {
            self.add_article(item);
        }
        if types.contains(&"Event") {
            self.add_event(item);
        }
    }

    fn add_product(&mut self, item: &Map<String, Value>) {
        self.add_values("product", item.get("name"));
        self.add_values("brand", item.get("brand"));
        self.add_rating(item);
        for offer in objects_of(item.get("offers")) {
            self.add_values(
                "price",
                offer.get("price").or_else(|| offer.get("lowPrice")),
            );
            self.add_values("currency", offer.get("priceCurrency"));
            for availability in plain_values(offer.get("availability")) {
                self.add("availability", without_schema_prefix(&availability));
            }
        }
    }

    /// The rating of a product, with its vote count when the page gives one.
    fn add_rating(&mut self, item: &Map<String, Value>) {
        let Some(rating) = item.get("aggregateRating").and_then(Value::as_object) else {
            return;
        };
        let Some(value) = plain_values(rating.get("ratingValue")).into_iter().next() else {
            return;
        };
        let votes = plain_values(
            rating
                .get("reviewCount")
                .or_else(|| rating.get("ratingCount")),
        )
        .into_iter()
        .next();
        match votes {
            Some(votes) => self.add("rating", &format!("{value} ({votes} reviews)")),
            None => self.add("rating", &value),
        }
    }

    fn add_article(&mut self, item: &Map<String, Value>) {
        self.add_values("headline", item.get("headline"));
        self.add_values("published", item.get("datePublished"));
        self.add_values("modified", item.get("dateModified"));
        self.add_values("author", item.get("author"));
    }

    fn add_event(&mut self, item: &Map<String, Value>) {
        self.add_values("event", item.get("name"));
        self.add_values("starts", item.get("startDate"));
        self.add_values("location", item.get("location"));
    }
}

/// The objects of every JSON-LD block of a document. An array and an `@graph` are opened, so each
/// item comes out on its own. A block that is not valid JSON is skipped.
fn json_ld_items(document: &Document) -> Vec<Map<String, Value>> {
    let mut items = Vec::new();
    for script in document.select("script[type]").iter() {
        let is_json_ld = script
            .attr("type")
            .is_some_and(|kind| kind.trim().eq_ignore_ascii_case(JSON_LD_TYPE));
        if !is_json_ld {
            continue;
        }
        if let Ok(value) = serde_json::from_str::<Value>(&script.text()) {
            push_items(value, &mut items);
        }
    }
    items
}

/// Pushes the objects of a parsed JSON-LD value: an array's items, and an object's `@graph` items
/// before the object itself.
fn push_items(value: Value, items: &mut Vec<Map<String, Value>>) {
    match value {
        Value::Array(values) => {
            for value in values {
                push_items(value, items);
            }
        }
        Value::Object(mut item) => {
            if let Some(graph) = item.remove("@graph") {
                push_items(graph, items);
            }
            items.push(item);
        }
        _ => {}
    }
}

/// The type names of a JSON-LD item: `@type` as one string or as an array of strings.
fn type_names(item: &Map<String, Value>) -> Vec<&str> {
    match item.get("@type") {
        Some(Value::String(kind)) => vec![kind.as_str()],
        Some(Value::Array(kinds)) => kinds.iter().filter_map(Value::as_str).collect(),
        _ => Vec::new(),
    }
}

/// The objects a JSON-LD value holds: the value itself when it is an object, or the objects of an array.
fn objects_of(value: Option<&Value>) -> Vec<&Map<String, Value>> {
    match value {
        Some(Value::Object(object)) => vec![object],
        Some(Value::Array(values)) => values.iter().filter_map(Value::as_object).collect(),
        _ => Vec::new(),
    }
}

/// The text values of a JSON value: a string or a number as it is, an object by its `name`, and
/// each item of an array.
fn plain_values(value: Option<&Value>) -> Vec<String> {
    match value {
        Some(Value::String(text)) => vec![text.clone()],
        Some(Value::Number(number)) => vec![number.to_string()],
        Some(Value::Object(object)) => plain_values(object.get("name")),
        Some(Value::Array(values)) => values
            .iter()
            .flat_map(|value| plain_values(Some(value)))
            .collect(),
        _ => Vec::new(),
    }
}

/// `value` without its schema.org address prefix, so `https://schema.org/InStock` reads `InStock`.
fn without_schema_prefix(value: &str) -> &str {
    SCHEMA_PREFIXES
        .iter()
        .find_map(|prefix| value.strip_prefix(prefix))
        .unwrap_or(value)
}

/// Whether an `og:type` names a product: `product`, or one of its `product.` subtypes.
fn is_product_type(kind: &str) -> bool {
    let kind = kind.trim().to_ascii_lowercase();
    kind == "product" || kind.starts_with("product.")
}

#[cfg(test)]
mod tests {
    use super::*;

    fn data(html: &str) -> PageData {
        PageData::from_document(&Document::from(html))
    }

    /// A page whose head holds one JSON-LD block.
    fn with_json_ld(json: &str) -> String {
        format!(
            r#"<html><head><script type="application/ld+json">{json}</script></head><body></body></html>"#
        )
    }

    /// The fields as `key: value` lines, in order.
    fn lines(data: &PageData) -> Vec<String> {
        data.fields
            .iter()
            .map(|(key, value)| format!("{key}: {value}"))
            .collect()
    }

    #[test]
    fn meta_tags_are_read_in_order_and_a_repeated_value_is_dropped() {
        let html = r#"<html><head>
            <meta property="og:type" content="article">
            <meta property="article:modified_time" content="2026-03-02T09:00:00Z">
            <meta property="article:published_time" content="2026-03-01T08:00:00Z">
            <meta property="og:description" content="The river  and its   banks.">
            <meta name="description" content="The river and its banks.">
            <meta property="og:title" content="River report">
            <meta property="product:price:amount" content="19.90">
            <meta property="product:price:currency" content="RON">
            </head><body></body></html>"#;
        assert_eq!(
            lines(&data(html)),
            [
                "title: River report",
                "description: The river and its banks.",
                "published: 2026-03-01T08:00:00Z",
                "modified: 2026-03-02T09:00:00Z",
                "price: 19.90",
                "currency: RON",
                "type: article",
            ]
        );
        assert!(!data(html).is_product());
    }

    #[test]
    fn an_og_type_of_product_marks_a_product_and_its_subtypes_do_too() {
        for kind in ["product", "Product", "product.item"] {
            let html = format!(r#"<meta property="og:type" content="{kind}">"#);
            assert!(data(&html).is_product(), "{kind}");
        }
        assert!(!data(r#"<meta property="og:type" content="article">"#).is_product());
        assert!(!data(r#"<meta property="og:type" content="productivity">"#).is_product());
    }

    #[test]
    fn a_json_ld_product_gives_its_price_currency_availability_brand_and_rating() {
        let json = r#"{"@context": "https://schema.org", "@type": "Product",
            "name": "GroundStudio Carbon V3",
            "brand": {"@type": "Brand", "name": "GroundStudio"},
            "aggregateRating": {"@type": "AggregateRating", "ratingValue": "4.5", "reviewCount": 12},
            "offers": {"@type": "Offer", "price": 36.01, "priceCurrency": "RON",
                "availability": "https://schema.org/InStock"}}"#;
        let data = data(&with_json_ld(json));
        assert!(data.is_product());
        assert_eq!(
            lines(&data),
            [
                "product: GroundStudio Carbon V3",
                "brand: GroundStudio",
                "rating: 4.5 (12 reviews)",
                "price: 36.01",
                "currency: RON",
                "availability: InStock",
            ]
        );
    }

    #[test]
    fn an_offers_array_and_an_aggregate_offer_both_give_their_prices() {
        let json = r#"{"@type": "Product", "offers": [
            {"@type": "Offer", "price": "10", "priceCurrency": "RON", "availability": "http://schema.org/OutOfStock"},
            {"@type": "AggregateOffer", "lowPrice": "12.5", "highPrice": "20", "priceCurrency": "RON"}]}"#;
        assert_eq!(
            lines(&data(&with_json_ld(json))),
            [
                "price: 10",
                "currency: RON",
                "availability: OutOfStock",
                "price: 12.5",
            ]
        );
    }

    #[test]
    fn a_news_article_gives_its_headline_dates_and_authors() {
        let json = r#"{"@type": "NewsArticle", "headline": "Tides rise",
            "datePublished": "2026-02-10", "dateModified": "2026-02-11",
            "author": [{"@type": "Person", "name": "A. Writer"}, "B. Editor"]}"#;
        let data = data(&with_json_ld(json));
        assert!(!data.is_product());
        assert_eq!(
            lines(&data),
            [
                "headline: Tides rise",
                "published: 2026-02-10",
                "modified: 2026-02-11",
                "author: A. Writer",
                "author: B. Editor",
            ]
        );
    }

    #[test]
    fn an_event_gives_its_name_start_and_location() {
        let json = r#"{"@type": "Event", "name": "Harbour Fair", "startDate": "2026-07-04T10:00",
            "location": {"@type": "Place", "name": "Hall 4"}}"#;
        assert_eq!(
            lines(&data(&with_json_ld(json))),
            [
                "event: Harbour Fair",
                "starts: 2026-07-04T10:00",
                "location: Hall 4",
            ]
        );
    }

    #[test]
    fn graphs_arrays_and_type_lists_are_all_read() {
        let json = r#"[{"@context": "https://schema.org", "@graph": [
                {"@type": ["Product", "Thing"], "name": "Lamp"},
                {"@type": "NewsArticle", "headline": "Lamp news"}]},
            {"@type": "Event", "name": "Lamp fair"}]"#;
        let data = data(&with_json_ld(json));
        assert!(data.is_product());
        assert_eq!(
            lines(&data),
            ["product: Lamp", "headline: Lamp news", "event: Lamp fair",]
        );
    }

    #[test]
    fn breadcrumbs_and_unknown_types_are_ignored() {
        let json = r#"[{"@type": "BreadcrumbList", "name": "Home",
                "itemListElement": [{"@type": "ListItem", "name": "Shop"}]},
            {"@type": "Recipe", "name": "Cake"}]"#;
        let data = data(&with_json_ld(json));
        assert!(data.fields.is_empty());
        assert!(!data.is_product());
    }

    #[test]
    fn a_block_that_is_not_json_is_skipped_and_the_next_one_is_read() {
        let html = r#"<html><head>
            <script type="application/ld+json">{"@type": "Product", "name": </script>
            <script type="application/ld+json">not json at all</script>
            <script type="application/ld+json">{"@type": "Event", "name": "Still here"}</script>
            </head></html>"#;
        let data = data(html);
        assert_eq!(lines(&data), ["event: Still here"]);
        assert!(!data.is_product());
    }

    #[test]
    fn a_script_of_another_type_is_not_read_as_json_ld() {
        let html =
            r#"<script type="text/javascript">{"@type": "Product", "name": "Nope"}</script>"#;
        assert!(data(html).fields.is_empty());
    }

    #[test]
    fn a_value_shown_once_is_not_shown_again_under_another_key() {
        let html = r#"<html><head><meta property="og:title" content="Lamp">
            <script type="application/ld+json">{"@type": "Product", "name": "Lamp", "brand": "Lamp"}</script>
            </head></html>"#;
        assert_eq!(lines(&data(html)), ["title: Lamp"]);
    }

    #[test]
    fn a_long_value_is_capped_with_an_ellipsis() {
        let long = "word ".repeat(100);
        let html = format!(r#"<meta name="description" content="{long}">"#);
        let data = data(&html);
        let value = &data.fields[0].1;
        assert_eq!(value.chars().count(), VALUE_MAX_CHARS);
        assert!(value.ends_with("..."), "{value}");
        assert!(!value.contains("  "), "{value}");
    }

    #[test]
    fn the_block_has_its_heading_and_one_line_per_field() {
        let json = r#"{"@type": "Product", "offers": {"price": "36.01", "priceCurrency": "RON"}}"#;
        let block = data(&with_json_ld(json)).block(8000).expect("block");
        assert_eq!(
            block,
            "Page data (declared by the site):\nprice: 36.01\ncurrency: RON"
        );
    }

    #[test]
    fn the_block_is_capped_at_its_maximum_and_keeps_whole_lines() {
        let authors: Vec<String> = (1..=12)
            .map(|n| format!(r#"{{"name": "Author {n} {}"}}"#, "x".repeat(120)))
            .collect();
        let json = format!(
            r#"{{"@type": "Article", "author": [{}]}}"#,
            authors.join(",")
        );
        let block = data(&with_json_ld(&json)).block(8000).expect("block");
        assert!(block.chars().count() <= BLOCK_MAX_CHARS, "{}", block.len());
        let lines: Vec<&str> = block.lines().collect();
        assert!(lines.len() > 2 && lines.len() < 14, "{block}");
        assert!(lines[1..]
            .iter()
            .all(|line| line.starts_with("author: Author ")));
    }

    #[test]
    fn the_block_is_a_quarter_of_a_small_window_or_none() {
        let html = r#"<meta property="product:price:amount" content="36.01">"#;
        let page = data(html);
        let block = page.block(400).expect("fits a quarter of 400");
        assert!(block.chars().count() <= 100, "{block}");
        assert!(
            page.block(100).is_none(),
            "a quarter of 100 is too small for the heading"
        );
    }

    #[test]
    fn a_page_that_declares_nothing_has_no_block() {
        let data = data("<html><body><p>Just text.</p></body></html>");
        assert!(data.fields.is_empty());
        assert!(data.block(8000).is_none());
    }
}
