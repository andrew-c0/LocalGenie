use super::body::*;
use super::output::*;
use super::retry::*;

use super::*;
use crate::commands::database::init_database;
use crate::commands::database::test_support::TempDb;
use crate::commands::tools::limits::CONTENT_MAX_CHARS;
use crate::commands::tools::limits::{
    FETCH_MAX_BYTES, PAGE_RETRY_TIMEOUT_SECS, PDF_MAX_BYTES, WEB_FETCH_READ_SECS,
};
use crate::commands::tools::web::client::web_client;
use crate::commands::tools::web::client::{WebError, OFFLINE_PREFIX};
use crate::commands::tools::web::links;
use crate::commands::tools::web::markdown::read_html_page;
use crate::commands::tools::web::page_data::PageData;
use crate::commands::tools::web::render::{unrendered_note, RENDERED_NOTE};
use crate::commands::tools::web::robots::RobotsPolicy;
use crate::entities::WebWatch;
use dom_query::Document;
use sea_orm::{ConnectionTrait, DatabaseBackend, DatabaseConnection, EntityTrait, Statement};
use std::time::Duration;

fn check_input(input: &str) -> Result<Url, String> {
    parse_public_url(input)
}

fn window(text: &str, start: usize) -> Result<ToolOutput, String> {
    sized_window(text, start, CONTENT_MAX_CHARS)
}

fn sized_window(text: &str, start: usize, max_chars: usize) -> Result<ToolOutput, String> {
    page_output_at(
        "https://example.com/p",
        StatusCode::OK,
        &PageText::plain(text.to_string()),
        start,
        max_chars,
    )
}

/// The output of a plain read from `start` (no `find`) of `page`.
fn page_output_at(
    source: &str,
    status: StatusCode,
    page: &PageText,
    start: usize,
    max_chars: usize,
) -> Result<ToolOutput, String> {
    page_output(
        source,
        status,
        page,
        PageRead { start, find: None },
        max_chars,
        None,
    )
}

/// The output of a `find` read of `text` from `start`, at the default size.
fn found(text: &str, find: &str, start: usize) -> Result<ToolOutput, String> {
    page_output(
        "https://example.com/p",
        StatusCode::OK,
        &PageText::plain(text.to_string()),
        PageRead {
            start,
            find: Some(find),
        },
        CONTENT_MAX_CHARS,
        None,
    )
}

/// The page data of an HTML head or body, as `read_html_page` reads it.
fn declared(html: &str) -> PageData {
    PageData::from_document(&Document::from(html))
}

fn body_after_header(content: &str) -> &str {
    content.split_once("\n\n").map_or("", |(_, body)| body)
}

#[test]
fn only_http_and_https_addresses_are_read() {
    assert!(check_input("https://example.com/a?b=c").is_ok());
    assert!(check_input("http://example.org").is_ok());
    for input in [
        "ftp://example.com/x",
        "file:///C:/secret.txt",
        "javascript:alert(1)",
    ] {
        let refusal = check_input(input).expect_err(input);
        assert!(
            refusal.starts_with("Only http and https"),
            "{input}: {refusal}"
        );
    }
}

#[test]
fn addresses_with_credentials_are_refused() {
    for input in [
        "https://user:pass@example.com/",
        "https://user@example.com/",
        "https://:pass@example.com/",
    ] {
        let refusal = check_input(input).expect_err(input);
        assert!(refusal.contains("username or password"), "{input}");
    }
}

#[test]
fn private_and_metadata_addresses_are_refused_before_any_request() {
    for input in [
        "http://127.0.0.1:8080/",
        "http://[::1]/",
        "http://169.254.169.254/latest/meta-data/",
        "http://192.168.1.10/router",
        "http://100.64.1.1/",
        "http://[fd00::5]/",
        "http://[::ffff:10.1.1.1]/",
    ] {
        let refusal = check_input(input).expect_err(input);
        assert_eq!(refusal, client::NON_PUBLIC_ADDRESS, "{input}");
    }
}

#[test]
fn an_address_that_is_not_a_url_is_a_readable_failure() {
    let refusal = check_input("not a url").expect_err("invalid");
    assert!(refusal.starts_with("The address is not a valid URL"));
}

/// The kind a declared content type gives, for the tests that need a known one.
fn known(content_type: Option<&str>) -> Result<BodyKind, String> {
    match declared_kind(content_type)? {
        Declared::Known(kind) => Ok(kind),
        Declared::Sniffed(refusal) => Err(refusal),
    }
}

#[test]
fn html_text_and_plain_text_content_types_are_accepted() {
    assert_eq!(known(Some("text/html; charset=utf-8")), Ok(BodyKind::Html));
    assert_eq!(known(Some("Text/HTML")), Ok(BodyKind::Html));
    assert_eq!(known(Some("application/xhtml+xml")), Ok(BodyKind::Html));
    for mime in [
        "text/plain",
        "text/markdown",
        "application/json",
        "application/xml",
        "text/xml",
    ] {
        assert_eq!(known(Some(mime)), Ok(BodyKind::Text), "{mime}");
    }
}

#[test]
fn other_content_types_are_refused_by_name() {
    let refusal = known(Some("image/png")).expect_err("image");
    assert!(refusal.contains("image/png"), "{refusal}");
    assert!(refusal.contains("PDF files"), "{refusal}");
}

#[test]
fn a_pdf_content_type_is_read_as_a_pdf() {
    assert_eq!(
        known(Some("application/pdf; name=x.pdf")),
        Ok(BodyKind::Pdf)
    );
    assert_eq!(known(Some("Application/PDF")), Ok(BodyKind::Pdf));
}

#[test]
fn a_missing_or_generic_content_type_is_sniffed_for_a_pdf() {
    let missing = declared_kind(None).expect("sniffed");
    assert_eq!(
        missing,
        Declared::Sniffed("The page has no content type, so it cannot be read as text.".into())
    );
    let generic = declared_kind(Some("application/octet-stream")).expect("sniffed");
    assert!(
        matches!(generic, Declared::Sniffed(ref refusal) if refusal.contains("application/octet-stream"))
    );
    assert!(matches!(
        declared_kind(Some("  ; charset=x")),
        Ok(Declared::Sniffed(_))
    ));
    assert_eq!(
        resolve_kind(missing.clone(), b"%PDF-1.4\n"),
        Ok(BodyKind::Pdf)
    );
    assert_eq!(
        resolve_kind(generic.clone(), b"  %PDF-1.7"),
        Ok(BodyKind::Pdf)
    );
    let refusal = resolve_kind(missing, b"<html>").expect_err("not a pdf");
    assert!(refusal.contains("no content type"), "{refusal}");
    let generic_refusal = resolve_kind(generic, b"\x00\x01binary").expect_err("binary");
    assert!(
        generic_refusal.contains("application/octet-stream"),
        "{generic_refusal}"
    );
}

#[test]
fn a_pdf_is_read_up_to_the_pdf_cap_and_other_bodies_up_to_the_page_cap() {
    assert_eq!(body_cap(&Declared::Known(BodyKind::Pdf)), PDF_MAX_BYTES);
    assert_eq!(body_cap(&Declared::Sniffed(String::new())), PDF_MAX_BYTES);
    assert_eq!(body_cap(&Declared::Known(BodyKind::Html)), FETCH_MAX_BYTES);
}

#[tokio::test]
async fn a_pdf_body_that_was_cut_is_refused_as_too_large() {
    let cut = client::Body {
        bytes: b"%PDF-1.4 partial".to_vec(),
        cut: true,
    };
    let url = Url::parse("https://example.com/a.pdf").expect("url");
    let refusal = pdf_page(&url, StatusCode::OK, cut)
        .await
        .expect_err("too large");
    assert_eq!(refusal, pdf::too_large_text());
}

#[test]
fn the_header_names_the_source_and_the_status() {
    let output = page_output_at(
        "https://example.com/final",
        StatusCode::OK,
        &PageText::plain("Hello".into()),
        0,
        CONTENT_MAX_CHARS,
    )
    .expect("page");
    assert_eq!(
        output.content,
        "Source: https://example.com/final\nStatus: 200 OK\n\nHello"
    );
    assert!(!output.truncated);
}

#[test]
fn a_rendered_page_says_so_in_the_header_under_the_status() {
    let page = PageText {
        notes: vec![RENDERED_NOTE.to_string()],
        ..PageText::plain("Hello".into())
    };
    let output = page_output_at(
        "https://example.com/app",
        StatusCode::OK,
        &page,
        0,
        CONTENT_MAX_CHARS,
    )
    .expect("rendered");
    assert_eq!(
        output.content,
        "Source: https://example.com/app\nStatus: 200 OK\nNote: the page was rendered with JavaScript.\n\nHello"
    );
}

#[test]
fn a_page_that_could_not_be_rendered_keeps_its_static_text_and_names_the_reason() {
    let page = PageText {
        notes: vec![unrendered_note("timed out after 20 seconds")],
        ..PageText::plain("# Shell".into())
    };
    let output = page_output_at(
        "https://example.com/app",
        StatusCode::OK,
        &page,
        0,
        CONTENT_MAX_CHARS,
    )
    .expect("static");
    assert!(output.content.contains(
        "\nNote: the page needs JavaScript and could not be rendered (timed out after 20 seconds).\n\n# Shell"
    ));
    assert!(!output.content.contains("rendered with JavaScript."));
}

#[test]
fn a_custom_window_size_cuts_there_and_continues_from_the_cut() {
    let text: String = (0..6000)
        .map(|index| char::from(b'a' + u8::try_from(index % 26).unwrap_or(0)))
        .collect();
    let first = sized_window(&text, 0, 1500).expect("first");
    assert!(first.truncated);
    assert!(first.content.chars().count() <= 1500);
    let next = next_start_in_note(&first.content);
    assert!(first
        .content
        .contains(&format!("showing characters 1-{next} of 6000")));

    let second = sized_window(&text, next, 1500).expect("second");
    let expected: String = text.chars().skip(next).take(20).collect();
    assert!(body_after_header(&second.content).starts_with(&expected));
    assert!(second
        .content
        .contains(&format!("showing characters {}-", next + 1)));
}

#[test]
fn a_small_window_with_a_long_source_still_leaves_room_for_text() {
    let long = format!("https://example.com/{}", "p".repeat(5000));
    let text = "t".repeat(20_000);
    let output =
        page_output_at(&long, StatusCode::OK, &PageText::plain(text), 0, 1000).expect("window");
    assert!(output.truncated);
    assert!(output.content.chars().count() <= 1000);
    let body = body_after_header(&output.content);
    assert!(body.starts_with("ttt"), "{}", output.content);
    assert!(next_start_in_note(&output.content) > 0);
}

#[test]
fn a_long_page_is_cut_with_a_note_that_says_where_to_continue() {
    let text = "w".repeat(CONTENT_MAX_CHARS * 2);
    let output = window(&text, 0).expect("page");
    assert!(output.truncated);
    assert!(output.content.chars().count() <= CONTENT_MAX_CHARS);
    assert!(output.content.contains("[truncated: showing characters 1-"));
    assert!(output.content.contains("call again with start="));
}

#[test]
fn start_reads_on_from_the_given_character() {
    let text: String = (0..20_000)
        .map(|index| char::from(b'a' + u8::try_from(index % 26).unwrap_or(0)))
        .collect();
    let first = window(&text, 0).expect("first");
    let next_start = first
        .content
        .rsplit("start=")
        .next()
        .and_then(|rest| rest.split(' ').next())
        .and_then(|digits| digits.parse::<usize>().ok())
        .expect("next start in the note");

    let second = window(&text, next_start).expect("second");
    let expected: String = text.chars().skip(next_start).take(10).collect();
    assert!(body_after_header(&second.content).starts_with(&expected));
    assert!(second
        .content
        .contains(&format!("showing characters {}-", next_start + 1)));
}

#[test]
fn the_last_window_is_not_marked_as_cut() {
    let text = "x".repeat(100);
    let output = window(&text, 90).expect("tail");
    assert!(!output.truncated);
    assert!(body_after_header(&output.content).ends_with(&"x".repeat(10)));
    assert!(!output.content.contains("[truncated"));
}

#[test]
fn a_start_past_the_end_is_a_readable_failure() {
    let refusal = window("short", 5).expect_err("past end");
    assert!(refusal.starts_with("start is past the end of the page, which has 5 characters"));
    assert!(window("", 0).is_ok());
    assert!(window("", 1).is_err());
}

#[test]
fn a_page_with_no_text_says_so() {
    let output = window("", 0).expect("empty");
    assert!(output.content.ends_with(NO_TEXT));
}

#[test]
fn a_body_cut_at_the_byte_cap_is_marked_in_the_header() {
    let page = PageText {
        cut: true,
        ..PageText::plain("text".into())
    };
    let output = page_output_at(
        "https://example.com/big",
        StatusCode::OK,
        &page,
        0,
        CONTENT_MAX_CHARS,
    )
    .expect("cut");
    assert!(output.truncated);
    assert!(output
        .content
        .contains("Note: only the first 2 MiB of the page was read."));
}

#[test]
fn a_very_long_source_address_cannot_crowd_out_the_text() {
    let long = format!("https://example.com/{}", "p".repeat(5000));
    let text = "t".repeat(CONTENT_MAX_CHARS * 2);
    let output = page_output_at(
        &long,
        StatusCode::OK,
        &PageText::plain(text),
        0,
        CONTENT_MAX_CHARS,
    )
    .expect("long source");
    assert!(output.content.chars().count() <= CONTENT_MAX_CHARS);
    assert!(output
        .content
        .starts_with("Source: https://example.com/ppp"));
    assert!(output.content.contains("...\nStatus: 200 OK"));
}

#[test]
fn plain_text_keeps_its_words_and_line_breaks() {
    assert_eq!(plain_text("  {\r\n  \"a\": 1\r\n}\n "), "{\n  \"a\": 1\n}");
}

fn next_start_in_note(content: &str) -> usize {
    content
        .rsplit("start=")
        .next()
        .and_then(|rest| rest.split(' ').next())
        .and_then(|digits| digits.trim_end_matches(']').parse::<usize>().ok())
        .expect("next start in the note")
}

#[tokio::test]
async fn a_long_page_reads_on_through_its_markdown_windows() {
    let paragraphs: String = (1..=400)
        .map(|n| format!("<p>Paragraph {n} has a <a href=\"/p/{n}\">link</a> and words.</p>"))
        .collect();
    let html = format!(
        "<html><head><title>Long</title></head><body><main>{paragraphs}</main></body></html>"
    );
    let base = Url::parse("https://example.com/long").expect("base");
    let text = read_html_page(html, base).await.text;
    assert!(text.starts_with("# Long\n\nParagraph 1 "), "{text}");

    let first = window(&text, 0).expect("first window");
    assert!(first.truncated);
    assert!(first.content.contains("[link](https://example.com/p/1)"));
    let next = next_start_in_note(&first.content);
    let second = window(&text, next).expect("second window");
    let expected: String = text.chars().skip(next).take(40).collect();
    assert!(body_after_header(&second.content).starts_with(expected.as_str()));
}

#[tokio::test]
async fn a_page_with_only_script_text_says_it_has_no_readable_text() {
    let base = Url::parse("https://example.com/js").expect("base");
    let text = read_html_page("<script>var app = render();</script>".into(), base)
        .await
        .text;
    let output = window(&text, 0).expect("page");
    assert!(output.content.ends_with(NO_TEXT), "{}", output.content);
}

#[tokio::test]
async fn a_product_page_shows_its_price_in_the_page_data_and_in_the_text() {
    let html = r#"<html><head><title>GroundStudio Carbon V3</title>
            <meta property="og:type" content="product">
            <script type="application/ld+json">{"@type": "Product", "name": "GroundStudio Carbon V3",
                "offers": {"@type": "Offer", "price": "36.01", "priceCurrency": "RON",
                "availability": "https://schema.org/InStock"}}</script></head><body>
            <article><h1>GroundStudio Carbon V3</h1><p>Carbon frame road bike with hydraulic disc brakes and tubeless wheels for long rides.</p></article>
            <form class="main-product-form"><p class="product-new-price">36<sup><small class="mf-decimal">&#44;</small>01</sup> <span>Lei</span></p></form>
            </body></html>"#;
    let page = read_html_page(
        html.into(),
        Url::parse("https://example.com/p/1").expect("url"),
    )
    .await;
    let output = page_output_at(
        "https://example.com/p/1",
        StatusCode::OK,
        &PageText::from(page),
        0,
        CONTENT_MAX_CHARS,
    )
    .expect("product");
    let data_at = output
        .content
        .find("price: 36.01")
        .expect("price in the data");
    let text_at = output.content.find("36,01 Lei").expect("price in the text");
    assert!(data_at < text_at, "{}", output.content);
    assert!(
        output.content.contains("availability: InStock"),
        "{}",
        output.content
    );
}

fn product_page_text() -> PageText {
    let text = "Lamp text sentence. ".repeat(600);
    PageText {
        data: declared(
            r#"<meta property="og:type" content="product"><meta property="product:price:amount" content="19.90">"#,
        ),
        ..PageText::plain(text)
    }
}

#[test]
fn the_page_data_heads_the_first_window_and_later_windows_do_not_repeat_it() {
    let page = product_page_text();
    let first = page_output_at(
        "https://example.com/lamp",
        StatusCode::OK,
        &page,
        0,
        CONTENT_MAX_CHARS,
    )
    .expect("first");
    assert!(
        first.content.contains(
            "Page data (declared by the site):\nprice: 19.90\ntype: product\n\nLamp text"
        ),
        "{}",
        first.content
    );
    assert!(first.truncated);

    let next = next_start_in_note(&first.content);
    let second = page_output_at(
        "https://example.com/lamp",
        StatusCode::OK,
        &page,
        next,
        CONTENT_MAX_CHARS,
    )
    .expect("second");
    assert!(!second.content.contains("Page data"), "{}", second.content);
    let expected: String = "Lamp text sentence. "
        .repeat(600)
        .chars()
        .skip(next)
        .take(20)
        .collect();
    assert!(body_after_header(&second.content).starts_with(&expected));
}

#[test]
fn a_page_with_no_declared_data_has_no_block_in_its_header() {
    let output = page_output_at(
        "https://example.com/plain",
        StatusCode::OK,
        &PageText::plain("Plain text.".into()),
        0,
        CONTENT_MAX_CHARS,
    )
    .expect("plain");
    assert_eq!(
        output.content,
        "Source: https://example.com/plain\nStatus: 200 OK\n\nPlain text."
    );
}

#[test]
fn the_page_data_block_takes_at_most_a_quarter_of_a_small_window() {
    let data = declared(&format!(
        r#"<meta name="description" content="{}">"#,
        "description words ".repeat(40)
    ));
    let page = PageText {
        data,
        ..PageText::plain("Body text.".repeat(200))
    };
    let output = page_output_at("https://example.com/x", StatusCode::OK, &page, 0, 1000)
        .expect("small window");
    assert!(output.content.chars().count() <= 1000, "{}", output.content);
    let block = output
        .content
        .split_once("Page data (declared by the site):\n")
        .and_then(|(_, rest)| rest.split_once("\n\n"))
        .map(|(block, _)| block)
        .expect("block");
    assert!(block.chars().count() <= 250, "{block}");
    assert!(output.content.contains("Body text."), "{}", output.content);
}

#[test]
fn a_find_read_heads_its_passages_and_keeps_the_page_data_at_the_top_from_zero() {
    let page = PageText {
        data: declared(r#"<meta property="product:price:amount" content="19.90">"#),
        ..PageText::plain("Intro line.\nThe lamp costs 19.90 Lei.\nEnd line.".into())
    };
    let output = page_output(
        "https://example.com/lamp",
        StatusCode::OK,
        &page,
        PageRead {
            start: 0,
            find: Some("LAMP"),
        },
        CONTENT_MAX_CHARS,
        None,
    )
    .expect("find");
    assert!(
        output
            .content
            .ends_with("price: 19.90\n\n[at 0]\nIntro line.\nThe lamp costs 19.90 Lei.\nEnd line."),
        "{}",
        output.content
    );
    assert!(!output.truncated);
}

#[test]
fn a_find_read_from_a_later_start_has_no_page_data_block() {
    let page = PageText {
        data: declared(r#"<meta property="product:price:amount" content="19.90">"#),
        ..PageText::plain("Intro.\nThe lamp here.".into())
    };
    let output = page_output(
        "https://example.com/lamp",
        StatusCode::OK,
        &page,
        PageRead {
            start: 3,
            find: Some("lamp"),
        },
        CONTENT_MAX_CHARS,
        None,
    )
    .expect("find");
    assert!(!output.content.contains("Page data"), "{}", output.content);
    assert!(
        output.content.ends_with("[at 3]\nro.\nThe lamp here."),
        "{}",
        output.content
    );
}

/// A page of `count` entries, each a link to a PDF, as the Markdown reader shortens them.
fn document_page(count: usize) -> PageText {
    let markdown: String = (1..=count)
        .map(|n| {
            format!(
                "- [Anunt {n}](https://www.primaria-iasi.ro/dm_iasi/portal.nsf/atasament/{n:032x}/$FILE/Licitatie%20Decebal.pdf?Open)\n"
            )
        })
        .collect();
    let (text, files) = links::compact(&markdown);
    PageText {
        text,
        files,
        ..PageText::plain(String::new())
    }
}

#[test]
fn a_plain_window_that_shows_a_document_link_names_the_links_line_under_the_status() {
    let output = page_output_at(
        "https://example.com/p",
        StatusCode::OK,
        &document_page(2),
        0,
        CONTENT_MAX_CHARS,
    )
    .expect("window");
    let lines: Vec<&str> = output.content.lines().collect();
    assert_eq!(lines[2], links::LINKS_NOTE, "{}", output.content);
    assert!(
        output.content.contains("- [Anunt 1](file:"),
        "{}",
        output.content
    );
    assert!(
        !output.content.contains("primaria-iasi"),
        "{}",
        output.content
    );
}

#[test]
fn a_plain_window_without_a_document_link_has_no_links_line() {
    let output = window("Just some text.", 0).expect("window");
    assert!(
        !output.content.contains(links::LINKS_NOTE),
        "{}",
        output.content
    );
}

#[test]
fn a_plain_window_keeps_its_truncation_note_last_with_the_links_line_at_the_top() {
    let output = page_output_at(
        "https://example.com/p",
        StatusCode::OK,
        &document_page(60),
        0,
        1500,
    )
    .expect("window");
    assert!(
        output.content.contains(links::LINKS_NOTE),
        "{}",
        output.content
    );
    assert!(output.content.chars().count() <= 1500, "{}", output.content);
    assert!(
        output.content.ends_with("to read on]"),
        "{}",
        output.content
    );
    assert!(output.content.contains("[truncated: showing characters 1-"));
}

#[test]
fn a_find_read_lists_the_addresses_within_the_budget_and_the_note_stays_last() {
    let output = page_output(
        "https://example.com/p",
        StatusCode::OK,
        &document_page(40),
        PageRead {
            start: 0,
            find: Some("anunt"),
        },
        4000,
        None,
    )
    .expect("find");
    assert!(output.content.chars().count() <= 4000, "{}", output.content);
    assert!(
        output.content.contains("\n\nFile links:\nfile:"),
        "{}",
        output.content
    );
    assert!(
        !output.content.contains(links::LINKS_NOTE),
        "{}",
        output.content
    );
    assert!(!output.content.contains("\nNote:"), "{}", output.content);
}

#[test]
fn a_find_read_with_more_matches_than_fit_keeps_the_next_call_note_last() {
    let output = page_output(
        "https://example.com/p",
        StatusCode::OK,
        &document_page(60),
        PageRead {
            start: 0,
            find: Some("anunt"),
        },
        1500,
        None,
    )
    .expect("find");
    assert!(output.content.chars().count() <= 1500, "{}", output.content);
    let list = output.content.rfind("File links:").expect("list");
    let note = output.content.rfind("\nNote: ").expect("note");
    assert!(list < note, "{}", output.content);
    assert!(
        output.content.ends_with(" to read on."),
        "{}",
        output.content
    );
}

#[test]
fn a_find_read_with_no_document_link_has_no_list() {
    let output = found("A plain needle line.\nAnother.", "needle", 0).expect("find");
    assert!(
        !output.content.contains("File links:"),
        "{}",
        output.content
    );
}

#[test]
fn a_find_with_no_match_says_so_and_gives_the_length() {
    let output = found("alpha beta", "gamma", 0).expect("no match");
    assert_eq!(
        output.content.lines().last(),
        Some("No text matches \"gamma\". The page has 10 characters.")
    );
    assert!(!output.truncated);
    let later = found("alpha beta", "alpha", 4).expect("no match after 4");
    assert!(later
        .content
        .ends_with("No text from character 4 on matches \"alpha\". The page has 10 characters."));
}

#[test]
fn a_find_read_past_the_end_is_refused_like_a_window() {
    let refusal = found("short", "x", 5).expect_err("past end");
    assert!(refusal.starts_with("start is past the end of the page, which has 5 characters"));
}

#[test]
fn a_find_with_more_passages_than_fit_names_the_next_call_not_the_reading_progress() {
    let text: String = (0..120)
        .map(|n| format!("Entry {n} mentions the needle in a line of its own, with filler words to make it longer.\n\n"))
        .collect();
    let output = found(&text, "needle", 0).expect("find");
    assert!(output.truncated);
    assert!(
        output.content.chars().count() <= CONTENT_MAX_CHARS,
        "{}",
        output.content
    );
    let note = output.content.rsplit("\nNote: ").next().expect("note");
    assert!(note.starts_with(|c: char| c.is_ascii_digit()), "{note}");
    assert!(note.contains(" more match"), "{note}");
    assert!(
        note.contains("\"needle\". Call again with find=\"needle\" and start="),
        "{note}"
    );
    assert!(
        !output.content.contains("[truncated: showing characters"),
        "{}",
        output.content
    );
}

#[test]
fn only_a_read_that_reads_on_may_use_the_cache() {
    assert!(!PageRead::default().reads_on());
    assert!(PageRead {
        start: 1,
        find: None
    }
    .reads_on());
    assert!(PageRead {
        start: 0,
        find: Some("x")
    }
    .reads_on());
}

const WATCHED: &str = "https://example.com/watched";

async fn open_db(name: &str) -> (TempDb, DatabaseConnection) {
    let tmp = TempDb::new(name);
    let db = init_database(&tmp.url()).await.expect("migrations apply");
    (tmp, db)
}

/// The watch of schedule `s1` in run `run`.
fn watch_of<'a>(db: &'a DatabaseConnection, run: &'a str) -> WatchRun<'a> {
    WatchRun {
        db,
        scope: "s1",
        run,
    }
}

fn watched_page(text: &str) -> PageText {
    PageText::plain(text.to_string())
}

/// The text stored for `WATCHED` under schedule `s1`.
async fn stored_text(db: &DatabaseConnection) -> String {
    WebWatch::find_by_id(("s1".to_string(), WATCHED.to_string()))
        .one(db)
        .await
        .expect("query")
        .expect("stored row")
        .current_text
}

#[tokio::test]
async fn a_first_watched_read_shows_the_first_check_after_the_page_data() {
    let (_tmp, db) = open_db("fetch-watch-first").await;
    let page = PageText {
        data: declared(r#"<meta property="product:price:amount" content="19.90">"#),
        ..PageText::plain("Lamp text.".into())
    };
    let change = watch_change(Some(watch_of(&db, "run-1")), WATCHED, &page).await;
    let output = page_output(
        WATCHED,
        StatusCode::OK,
        &page,
        PageRead::default(),
        CONTENT_MAX_CHARS,
        change.as_ref(),
    )
    .expect("first");
    let block = Comparison::First.block(CONTENT_MAX_CHARS);
    assert_eq!(
        output.content,
        format!(
            "Source: {WATCHED}\nStatus: 200 OK\n\nPage data (declared by the site):\nprice: 19.90\n\n{block}\n\nLamp text."
        )
    );
}

#[tokio::test]
async fn a_second_run_lists_the_lines_that_changed_before_the_text() {
    let (_tmp, db) = open_db("fetch-watch-changed").await;
    let first = watched_page("Price 10\nKeep the rest.");
    watch_change(Some(watch_of(&db, "run-1")), WATCHED, &first).await;
    let second = watched_page("Price 12\nKeep the rest.");
    let change = watch_change(Some(watch_of(&db, "run-2")), WATCHED, &second).await;
    let output = page_output(
        WATCHED,
        StatusCode::OK,
        &second,
        PageRead::default(),
        CONTENT_MAX_CHARS,
        change.as_ref(),
    )
    .expect("changed");
    assert!(
        output
            .content
            .contains("\n\nChanges since the last check ("),
        "{}",
        output.content
    );
    assert!(
        output
            .content
            .ends_with("):\n+ Price 12\n- Price 10\n\nPrice 12\nKeep the rest."),
        "{}",
        output.content
    );
}

#[tokio::test]
async fn a_read_from_a_later_start_or_with_find_stores_the_page_and_shows_no_block() {
    let (_tmp, db) = open_db("fetch-watch-offsets").await;
    let text = format!("{}tail marker", "filler words ".repeat(400));
    let page = watched_page(&text);
    let change = watch_change(Some(watch_of(&db, "run-1")), WATCHED, &page).await;
    let later = PageRead {
        start: 1000,
        find: None,
    };
    let with_change = page_output(WATCHED, StatusCode::OK, &page, later, 1500, change.as_ref())
        .expect("later window");
    let without =
        page_output(WATCHED, StatusCode::OK, &page, later, 1500, None).expect("later window");
    assert_eq!(with_change.content, without.content);
    let found = page_output(
        WATCHED,
        StatusCode::OK,
        &page,
        PageRead {
            start: 0,
            find: Some("tail"),
        },
        CONTENT_MAX_CHARS,
        change.as_ref(),
    )
    .expect("find");
    assert!(!found.content.contains("First check"), "{}", found.content);
    assert!(stored_text(&db).await.ends_with("tail marker"));
}

#[tokio::test]
async fn a_read_on_from_the_cache_stores_the_whole_page() {
    let (_tmp, db) = open_db("fetch-watch-cache").await;
    let url = "https://cache-watch.example.com/long";
    let text = format!("{}tail marker", "filler words ".repeat(400));
    let key = PageKey::new(&Url::parse(url).expect("url"), false, RobotsPolicy::Honour);
    page_cache::remember(
        key,
        FetchedPage {
            source: url.to_string(),
            status: StatusCode::OK,
            page: watched_page(&text),
        },
        Instant::now(),
    );
    let client = web_client().expect("client");
    let robots = RobotsCache::new();
    let options = FetchOptions {
        watch: Some(watch_of(&db, "run-1")),
        ..FetchOptions::default()
    };
    let output = fetch_page(
        url,
        PageRead {
            start: 1000,
            find: None,
        },
        1500,
        &client,
        &robots,
        options,
    )
    .await
    .expect("cached read");
    assert!(
        !output.content.contains("First check"),
        "{}",
        output.content
    );
    let row = WebWatch::find_by_id(("s1".to_string(), url.to_string()))
        .one(&db)
        .await
        .expect("query")
        .expect("stored row");
    assert!(row.current_text.ends_with("tail marker"));
}

#[tokio::test]
async fn a_read_that_watches_nothing_stores_nothing() {
    let (_tmp, db) = open_db("fetch-watch-none").await;
    let page = watched_page("Lamp text.");
    assert_eq!(watch_change(None, WATCHED, &page).await, None);
    assert_eq!(WebWatch::find().all(&db).await.expect("query").len(), 0);
}

#[tokio::test]
async fn a_storage_failure_leaves_the_change_out_and_keeps_the_read() {
    let (_tmp, db) = open_db("fetch-watch-broken").await;
    db.execute_raw(Statement::from_string(
        DatabaseBackend::Sqlite,
        "DROP TABLE web_watches".to_owned(),
    ))
    .await
    .expect("drop the table");
    let page = watched_page("Lamp text.");
    assert_eq!(
        watch_change(Some(watch_of(&db, "run-1")), WATCHED, &page).await,
        None
    );
    let output = page_output(
        WATCHED,
        StatusCode::OK,
        &page,
        PageRead::default(),
        CONTENT_MAX_CHARS,
        None,
    )
    .expect("the read still succeeds");
    assert!(output.content.ends_with("Lamp text."));
}

#[test]
fn a_retry_runs_only_when_its_full_wait_still_ends_inside_the_read_budget() {
    assert!(retry_fits(Duration::from_secs(0)));
    assert!(retry_fits(Duration::from_secs(
        WEB_FETCH_READ_SECS - PAGE_RETRY_TIMEOUT_SECS
    )));
    assert!(!retry_fits(Duration::from_secs(
        WEB_FETCH_READ_SECS - PAGE_RETRY_TIMEOUT_SECS + 1
    )));
    let fresh = PageRetry::start();
    assert!(fresh.may_retry());
    let used = PageRetry {
        started: Instant::now(),
        used: true,
    };
    assert!(!used.may_retry());
}

#[test]
fn a_timed_out_page_request_names_the_retry_in_its_text() {
    let timed_out = WebError::Unreachable(client::TOOK_TOO_LONG.into());
    assert_eq!(page_error(&timed_out, false), SLOW_SITE_TEXT);
    assert_eq!(page_error(&timed_out, true), SLOW_SITE_RETRIED_TEXT);
    assert!(SLOW_SITE_TEXT.starts_with(OFFLINE_PREFIX));
    assert!(SLOW_SITE_RETRIED_TEXT.starts_with(OFFLINE_PREFIX));
    assert!(SLOW_SITE_RETRIED_TEXT.contains("even after a retry"));
    assert!(SLOW_SITE_TEXT.ends_with("Try again later."));
}

#[test]
fn an_address_that_does_not_resolve_keeps_its_cause_under_the_offline_prefix() {
    let dns = WebError::Unreachable(
        "failed to lookup address information: No such host is known.".into(),
    );
    let text = page_error(&dns, false);
    assert_eq!(
        text,
        "Could not reach the web: failed to lookup address information: No such host is known. Check the internet connection and the address."
    );
    assert!(
        text.to_ascii_lowercase().contains("could not reach"),
        "{text}"
    );
    let no_cause = WebError::Unreachable(String::new());
    assert_eq!(
        page_error(&no_cause, false),
        "Could not reach the web: the site did not answer. Check the internet connection and the address."
    );
    let refused = WebError::Failed(client::NON_PUBLIC_ADDRESS.into());
    assert_eq!(page_error(&refused, false), client::NON_PUBLIC_ADDRESS);
}

#[test]
fn a_missing_page_says_the_address_does_not_exist_and_not_to_guess() {
    for status in [StatusCode::NOT_FOUND, StatusCode::GONE] {
        let text = status_refusal(status);
        assert!(text.contains("the address does not exist"), "{text}");
        assert!(text.ends_with("Do not guess other addresses."), "{text}");
    }
    assert_eq!(
        status_refusal(StatusCode::NOT_FOUND),
        "The page is not there (HTTP 404): the address does not exist. Do not guess other addresses."
    );
}

#[test]
fn a_refusing_site_says_not_to_use_proxies_and_to_tell_the_user() {
    for status in [
        StatusCode::UNAUTHORIZED,
        StatusCode::FORBIDDEN,
        StatusCode::TOO_MANY_REQUESTS,
    ] {
        let text = status_refusal(status);
        assert!(text.contains("refuses automated reading"), "{text}");
        assert!(
            text.contains("Do not use proxy or cache services"),
            "{text}"
        );
        assert!(text.ends_with("tell the user."), "{text}");
    }
}

#[test]
fn an_overloaded_site_is_a_server_error_not_a_refusal() {
    assert_eq!(
        status_refusal(StatusCode::SERVICE_UNAVAILABLE),
        "The site had a server error (HTTP 503). Try again later."
    );
}

#[test]
fn other_server_errors_say_to_try_later_and_other_statuses_keep_their_text() {
    assert_eq!(
        status_refusal(StatusCode::INTERNAL_SERVER_ERROR),
        "The site had a server error (HTTP 500). Try again later."
    );
    assert_eq!(
        status_refusal(StatusCode::BAD_GATEWAY),
        "The site had a server error (HTTP 502). Try again later."
    );
    assert!(status_refusal(StatusCode::IM_A_TEAPOT).starts_with("The page returned HTTP 418"));
}

#[test]
fn feed_types_are_read_as_feeds() {
    assert_eq!(
        known(Some("application/rss+xml; charset=utf-8")),
        Ok(BodyKind::Feed)
    );
    assert_eq!(known(Some("application/atom+xml")), Ok(BodyKind::Feed));
    assert_eq!(known(Some("text/xml")), Ok(BodyKind::Text));
}

/// A long page of `count` sections, each a level-2 heading under one level-1 heading, with its text.
fn sectioned_page(count: usize) -> String {
    let mut text = String::from("# Guide\n\nIntro words.\n");
    for n in 1..=count {
        text.push_str(&format!("## Part {n}\n{}\n", "Section words. ".repeat(40)));
    }
    text
}

/// The outline block of a header: its lines after the title line, up to the blank line.
fn outline_of(content: &str) -> Option<&str> {
    content
        .split_once("Sections (start offsets):\n")
        .and_then(|(_, rest)| rest.split_once("\n\n"))
        .map(|(block, _)| block)
}

#[test]
fn a_long_first_window_lists_its_sections_with_offsets_that_read_from_them() {
    let text = sectioned_page(20);
    let output = sized_window(&text, 0, CONTENT_MAX_CHARS).expect("first");
    let block = outline_of(&output.content).expect("outline block");
    assert!(block.chars().count() <= CONTENT_MAX_CHARS / 6, "{block}");
    let part_line = block
        .lines()
        .find(|line| line.ends_with(": Part 7"))
        .expect("part 7 listed");
    let (offset, _) = part_line.split_once(": ").expect("offset line");
    let offset: usize = offset.parse().expect("offset");
    let from_heading = sized_window(&text, offset, CONTENT_MAX_CHARS).expect("from heading");
    assert!(body_after_header(&from_heading.content).starts_with("## Part 7\n"));
    assert!(output.truncated);
    assert!(output.content.contains("[truncated: showing characters 1-"));
    assert!(
        output.content.ends_with("to read on]"),
        "{}",
        output.content
    );
}

#[test]
fn a_page_that_fits_one_window_or_has_few_headings_has_no_outline() {
    let short = sectioned_page(2);
    let fits = sized_window(&short, 0, CONTENT_MAX_CHARS).expect("fits");
    assert!(
        !fits.content.contains("Sections (start offsets)"),
        "{}",
        fits.content
    );

    let few = format!("# One\n{}\n## Two\n{}", "w".repeat(9000), "v".repeat(9000));
    let output = sized_window(&few, 0, CONTENT_MAX_CHARS).expect("two headings");
    assert!(
        !output.content.contains("Sections (start offsets)"),
        "{}",
        output.content
    );
}

#[test]
fn a_find_read_or_a_later_window_has_no_outline() {
    let text = sectioned_page(20);
    let later = sized_window(&text, 500, CONTENT_MAX_CHARS).expect("later");
    assert!(!later.content.contains("Sections (start offsets)"));
    let hits = found(&text, "Section words", 0).expect("find");
    assert!(!hits.content.contains("Sections (start offsets)"));
}

#[test]
fn the_feed_line_heads_the_first_window_only() {
    let page = PageText {
        feeds: vec!["https://example.com/news/feed.xml".into()],
        ..PageText::plain("Lamp text. ".repeat(900))
    };
    let first = page_output_at(
        "https://example.com/news",
        StatusCode::OK,
        &page,
        0,
        CONTENT_MAX_CHARS,
    )
    .expect("first");
    assert!(first.content.contains(
        "Status: 200 OK\nFeed: https://example.com/news/feed.xml (lists the newest items)\n\nLamp text."
    ), "{}", first.content);
    let later = page_output_at(
        "https://example.com/news",
        StatusCode::OK,
        &page,
        1000,
        CONTENT_MAX_CHARS,
    )
    .expect("later");
    assert!(!later.content.contains("Feed:"), "{}", later.content);
    let found = found_page(&page, "lamp", 0);
    assert!(!found.contains("Feed:"), "{found}");
}

/// The content of a `find` read of `page`, at the default size.
fn found_page(page: &PageText, find: &str, start: usize) -> String {
    page_output(
        "https://example.com/news",
        StatusCode::OK,
        page,
        PageRead {
            start,
            find: Some(find),
        },
        CONTENT_MAX_CHARS,
        None,
    )
    .expect("find")
    .content
}

#[test]
fn the_watch_comparison_does_not_see_the_feed_or_outline_lines() {
    let plain = PageText::plain(sectioned_page(20));
    let with_feed = PageText {
        feeds: vec!["https://example.com/feed.xml".into()],
        ..PageText::plain(sectioned_page(20))
    };
    assert_eq!(watch::page_lines(&plain), watch::page_lines(&with_feed));
    let output = page_output_at(
        "https://example.com/p",
        StatusCode::OK,
        &with_feed,
        0,
        CONTENT_MAX_CHARS,
    )
    .expect("window");
    assert!(output.content.contains("Feed:"));
    assert!(output.content.contains("Sections (start offsets)"));
    assert!(!watch::page_lines(&with_feed)
        .iter()
        .any(|line| line.starts_with("Feed:") || line.starts_with("Sections")));
}

#[test]
fn the_added_header_lines_stay_within_half_a_small_window_and_the_text_keeps_room() {
    let page = PageText {
        feeds: vec![
            format!("https://example.com/{}", "a".repeat(40)),
            format!("https://example.com/{}", "b".repeat(40)),
        ],
        ..PageText::plain(sectioned_page(20))
    };
    let window = 1200;
    let output =
        page_output_at("https://example.com/p", StatusCode::OK, &page, 0, window).expect("small");
    assert!(
        output.content.chars().count() <= window,
        "{}",
        output.content
    );
    let feed_lines: usize = output
        .content
        .lines()
        .filter(|line| line.starts_with("Feed: "))
        .map(|line| line.chars().count() + 1)
        .sum();
    // Each feed line: "Feed: " + the 60-character address + " (lists the newest items)" + a newline.
    assert_eq!(feed_lines, 2 * 92, "{}", output.content);
    // The outline with its title line and the blank line after it.
    let outline_chars = outline_of(&output.content).map_or(0, |block| {
        block.chars().count() + "Sections (start offsets):\n".chars().count() + 2
    });
    assert!(outline_chars > 0, "{}", output.content);
    assert!(
        feed_lines + outline_chars <= window / 2,
        "{}",
        output.content
    );
    assert!(
        output.content.contains("\n\n# Guide\n\nIntro words."),
        "{}",
        output.content
    );
    assert!(output.content.contains("[truncated: showing characters 1-"));
}

/// Reads two real pages through `fetch_page`. Needs the internet:
/// `cargo test live_pages -- --ignored --nocapture`.
#[tokio::test]
#[ignore = "needs the internet"]
async fn live_pages_read_as_markdown() {
    let client = web_client().expect("client");
    let robots = RobotsCache::new();
    // `LIVE_FETCH_URLS` (comma separated) replaces the default pages; `LIVE_FETCH_START` is the first
    // character of the window; `LIVE_FETCH_SHOW` is how many characters of each page are printed.
    let urls: Vec<String> = match std::env::var("LIVE_FETCH_URLS") {
        Ok(list) => list.split(',').map(|url| url.trim().to_string()).collect(),
        Err(_) => vec![
            "https://github.com/tauri-apps/tauri".to_string(),
            "https://doc.rust-lang.org/book/ch04-01-what-is-ownership.html".to_string(),
        ],
    };
    let start = std::env::var("LIVE_FETCH_START")
        .ok()
        .and_then(|value| value.parse().ok())
        .unwrap_or(0);
    let show = std::env::var("LIVE_FETCH_SHOW")
        .ok()
        .and_then(|value| value.parse().ok())
        .unwrap_or(4000);
    for url in urls {
        let head = match fetch_page(
            &url,
            PageRead { start, find: None },
            CONTENT_MAX_CHARS,
            &client,
            &robots,
            FetchOptions::default(),
        )
        .await
        {
            Ok(output) => {
                let total = output.content.chars().count();
                let shown = output.content.chars().take(show).collect::<String>();
                format!("[{total} characters in this window]\n{shown}")
            }
            Err(refusal) => refusal,
        };
        eprintln!("===== {url}\n{head}\n");
    }
}

#[tokio::test]
async fn a_refused_start_never_reaches_the_network() {
    let client = web_client().expect("client");
    let robots = RobotsCache::new();
    let refusal = fetch_page(
        "http://127.0.0.1/secret",
        PageRead::default(),
        CONTENT_MAX_CHARS,
        &client,
        &robots,
        FetchOptions::default(),
    )
    .await
    .expect_err("private");
    assert_eq!(refusal, client::NON_PUBLIC_ADDRESS);
    let scheme = fetch_page(
        "file:///etc/hosts",
        PageRead::default(),
        CONTENT_MAX_CHARS,
        &client,
        &robots,
        FetchOptions::default(),
    )
    .await
    .expect_err("file");
    assert!(scheme.starts_with("Only http and https"));
}

/// A robots.txt that disallows `/private` for every crawler, held as a fresh answer for
/// `example.com`, so no request is needed to read it.
fn disallowing_cache() -> RobotsCache {
    let cache = RobotsCache::new();
    cache
        .seed("https://example.com", "User-agent: *\nDisallow: /private\n")
        .expect("seed");
    cache
}

#[tokio::test]
async fn a_page_its_robots_txt_disallows_is_refused_by_default() {
    let client = web_client().expect("client");
    let cache = disallowing_cache();
    let refusal = fetch_page(
        "https://example.com/private/page",
        PageRead::default(),
        CONTENT_MAX_CHARS,
        &client,
        &cache,
        FetchOptions::default(),
    )
    .await
    .expect_err("robots");
    assert_eq!(refusal, ROBOTS_REFUSED);
}

#[tokio::test]
async fn a_disallowed_page_is_allowed_when_the_call_ignores_robots_txt() {
    // The fetch itself would go to the network, so the decision is tested at the policy seam:
    // the same answer that refuses under `Honour` allows under `Ignore`, which never reads it.
    let client = web_client().expect("client");
    let cache = disallowing_cache();
    let page = Url::parse("https://example.com/private/page").expect("url");
    assert_eq!(
        RobotsPolicy::Honour.permits(&cache, &client, &page).await,
        Ok(false)
    );
    assert_eq!(
        RobotsPolicy::Ignore.permits(&cache, &client, &page).await,
        Ok(true)
    );
}

#[test]
fn a_missing_ignore_flag_honours_robots_txt() {
    assert_eq!(RobotsPolicy::from_ignore_flag(None), RobotsPolicy::Honour);
    assert_eq!(
        RobotsPolicy::from_ignore_flag(Some(false)),
        RobotsPolicy::Honour
    );
    assert_eq!(
        RobotsPolicy::from_ignore_flag(Some(true)),
        RobotsPolicy::Ignore
    );
}
