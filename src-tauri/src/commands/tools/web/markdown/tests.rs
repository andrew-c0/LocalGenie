use super::addresses::*;
use super::article::*;
use super::tables::*;

use super::*;

fn base() -> Url {
    Url::parse("https://example.com/docs/guide/index.html").expect("base")
}

fn markdown(html: &str) -> String {
    read_html(html, &base()).text
}

/// A product page as a shop writes it: the description is the article and the order form with
/// the price sits beside it. `declaration` is the head markup that says the page is a product.
fn product_page(declaration: &str) -> String {
    let description =
        "Carbon frame road bike with hydraulic disc brakes and tubeless wheels. ".repeat(3);
    format!(
        r#"<html><head><title>GroundStudio Carbon V3</title>{declaration}</head><body>
            <article><h1>GroundStudio Carbon V3</h1><p>{description}</p></article>
            <form class="main-product-form"><p class="product-new-price">36<sup><small class="mf-decimal">&#44;</small>01</sup> <span>Lei</span></p></form>
            </body></html>"#
    )
}

/// An article with a navigation bar, a cookie banner and a footer around its text.
const ARTICLE: &str = r#"<!DOCTYPE html><html><head><title>River Tides - Science Daily</title>
        <style>.x { color: red }</style><script>var analytics = 1;</script></head>
        <body>
        <nav><ul><li><a href="/">Home</a></li><li><a href="/news">News</a></li><li><a href="/about">About</a></li></ul></nav>
        <div class="cookie-banner" id="cookie-consent">We use cookies on this site. <button>Accept cookies</button></div>
        <article>
        <h1>How tides shape the coast</h1>
        <p>Tides are the regular rise and fall of the sea, caused by the gravity of the Moon and the Sun acting on the oceans. Most coasts see two high tides and two low tides each day, although the timing shifts by about fifty minutes from one day to the next.</p>
        <p>Over long periods the rhythm of the tides carves estuaries, builds sandbars and moves sediment along the shore. Engineers study these cycles when they plan harbours, flood barriers and power stations that draw water from the sea.</p>
        </article>
        <footer><p>Copyright 2026 Science Daily. All rights reserved.</p></footer>
        </body></html>"#;

/// An index page: a short list of links in the main column, no article.
const INDEX_PAGE: &str = r#"<html><head><title>Guides</title></head><body>
        <nav><a href="/">Home</a></nav>
        <main><h2>Index of guides</h2>
        <ul><li><a href="install.html">Install the tool</a></li><li><a href="/docs/config">Configuration</a></li></ul>
        </main></body></html>"#;

fn lines_of(markdown: &str) -> Vec<&str> {
    markdown.lines().collect()
}

/// `count` rows of a comparison table with short cells, about 20 characters of text each (about
/// 2400 characters for 120 rows). Readability drops a table of short cells like this one.
fn comparison_rows(count: usize) -> String {
    (1..=count)
        .map(|n| format!("<tr><td>Language {n}</td><td>Yes</td><td>Static</td></tr>"))
        .collect()
}

/// A page whose article is short and whose big data table sits outside it, as on a comparison
/// page: Readability keeps the article and drops the table.
fn table_heavy_page() -> String {
    let intro = "Comparison of languages, with notes on typing, memory, tooling, and ecosystems. "
        .repeat(4);
    let rows = comparison_rows(120);
    format!(
        r#"<html><head><title>Comparison</title></head><body>
            <article><h1>Comparison</h1><p>{intro}</p></article>
            <div class="comparison-data"><table>{rows}</table></div>
            </body></html>"#
    )
}

#[test]
fn a_document_link_reads_as_its_marker_and_its_address_is_kept_with_the_page() {
    let html = format!(
        r#"<html><body><main><p>Anunturi pentru licitatii. {}<a href="/dm/atasament/{}/$FILE/Licitatie%20Decebal.pdf?Open">Licitatie Decebal</a></p></main></body></html>"#,
        "text ".repeat(60),
        "a".repeat(32)
    );
    let page = read_html(&html, &base());
    assert!(
        page.text.contains("[Licitatie Decebal](file:"),
        "{}",
        page.text
    );
    assert!(!page.text.contains("atasament"), "{}", page.text);
    assert_eq!(page.files.len(), 1);
    assert_eq!(
        page.files[0].url,
        format!(
            "https://example.com/dm/atasament/{}/$FILE/Licitatie%20Decebal.pdf?Open",
            "a".repeat(32)
        )
    );
}

#[test]
fn an_article_keeps_its_heading_and_text_and_drops_the_page_furniture() {
    let markdown = markdown(ARTICLE);
    assert!(
        markdown.contains("# How tides shape the coast"),
        "{markdown}"
    );
    assert!(markdown.contains("Tides are the regular rise and fall of the sea"));
    assert!(markdown.contains("Engineers study these cycles"));
    for furniture in [
        "Accept cookies",
        "We use cookies",
        "Copyright 2026",
        "Home",
        "About",
    ] {
        assert!(!markdown.contains(furniture), "{furniture} in {markdown}");
    }
}

#[test]
fn a_normal_article_is_read_by_readability_not_the_whole_page() {
    let body =
        "Planets orbit the Sun, and each one keeps a path of its own through the sky. ".repeat(4);
    let html = format!(
        r#"<html><head><title>Planets</title></head><body>
            <nav><a href="/">Home</a></nav>
            <article><h1>Planets</h1><p>{body}</p>
            <table><tr><th>Planet</th><th>Diameter</th></tr><tr><td>Mars</td><td>6779 km</td></tr><tr><td>Venus</td><td>12104 km</td></tr></table>
            </article>
            <footer>Copyright 2026</footer></body></html>"#
    );
    let markdown = markdown(&html);
    assert!(
        markdown.starts_with("# Planets\n\nPlanets orbit"),
        "{markdown}"
    );
    assert!(markdown.contains("| Mars | 6779 km |"), "{markdown}");
    for furniture in ["Home", "Copyright"] {
        assert!(!markdown.contains(furniture), "{furniture} in {markdown}");
    }
}

#[test]
fn a_table_heavy_page_keeps_its_table_rows_when_readability_drops_them() {
    let html = table_heavy_page();
    let base = base();
    let mut readability =
        Readability::new(html.as_str(), Some(base.as_str()), None).expect("readable");
    let article = readability.parse().expect("article");
    assert!(
        !article.content.contains("Language 120"),
        "the fixture no longer makes Readability drop the table"
    );
    let markdown = markdown(&html);
    assert!(markdown.contains("Comparison of languages"), "{markdown}");
    assert!(
        markdown.contains("| Language 1 | Yes | Static |"),
        "{markdown}"
    );
    assert!(
        markdown.contains("| Language 120 | Yes | Static |"),
        "{markdown}"
    );
}

#[test]
fn table_text_decides_when_the_whole_page_is_converted() {
    let rows = comparison_rows(120);
    let text = Document::from("<main><p>Some prose in the main content.</p></main>");
    let page = Document::from(format!("<body><table>{rows}</table></body>"));
    assert!(tables_lost(&page, &text));
    let kept = Document::from(format!("<main><table>{rows}</table></main>"));
    assert!(!tables_lost(&page, &kept));
    let small = "<table><tr><td>a</td></tr><tr><td>b</td></tr><tr><td>c</td></tr></table>";
    assert!(!tables_lost(&Document::from(small), &text));
}

#[test]
fn a_missing_table_is_appended_once_and_a_kept_one_is_not_repeated() {
    let kept = "<table><tr><td>k1</td></tr><tr><td>k2</td></tr><tr><td>k3</td></tr></table>";
    let lost = "<table><tr><td>l1</td></tr><tr><td>l2</td></tr><tr><td>l3</td></tr></table>";
    let main = Document::from(format!("<main><p>Prose.</p>{kept}</main>"));
    let page = Document::from(format!("<body><div>{kept}</div><div>{lost}</div></body>"));
    append_missing_tables(&main, &page);
    let markdown = body_markdown(main, &base()).expect("markdown");
    assert_eq!(markdown.matches("k1").count(), 1, "{markdown}");
    assert_eq!(markdown.matches("l3").count(), 1, "{markdown}");
    assert!(markdown.starts_with("Prose."), "{markdown}");
    assert_eq!(markdown.matches("## Tables").count(), 1, "{markdown}");
    assert!(
        markdown.contains("Tables from the page (placed after the article text)."),
        "{markdown}"
    );
}

#[test]
fn a_site_name_is_cut_from_a_title_only_when_the_title_starts_with_it() {
    assert_eq!(
        without_site_name("GitHub - tauri-apps/tauri: Tauri is a framework · GitHub"),
        "GitHub - tauri-apps/tauri: Tauri is a framework"
    );
    assert_eq!(
        without_site_name("Rust (programming language) - Wikipedia"),
        "Rust (programming language) - Wikipedia"
    );
    assert_eq!(without_site_name("GitHub"), "GitHub");
}

#[test]
fn a_title_loses_its_repeated_site_name() {
    let html = "<html><head><title>GitHub - a/b: A tool · GitHub</title></head><body><p>Text.</p></body></html>";
    assert_eq!(markdown(html), "# GitHub - a/b: A tool\n\nText.");
}

#[test]
fn a_table_with_even_rows_becomes_a_pipe_table() {
    let html = r#"<html><body><main><table>
            <tr><th>Body</th><th>Diameter</th></tr>
            <tr><td>Moon</td><td>3474 km</td></tr>
            <tr><td>Mars</td><td>6779 km</td></tr>
            </table></main></body></html>"#;
    let markdown = markdown(html);
    assert!(markdown.contains("| Body | Diameter |"), "{markdown}");
    assert!(markdown.contains("| Moon | 3474 km |"), "{markdown}");
    assert!(markdown.contains("| Mars | 6779 km |"), "{markdown}");
}

#[test]
fn an_irregular_table_becomes_one_line_per_row_and_keeps_its_links() {
    let html = r#"<main><table>
            <tr><td>Body</td><td>Note</td></tr>
            <tr><td>Moon</td><td>Orbits Earth</td></tr>
            <tr><td><a href="/sun">Sun</a></td><td>Star</td><td>extra</td></tr>
            </table></main>"#;
    let markdown = markdown(html);
    assert!(!markdown.contains("| - |"), "{markdown}");
    assert!(markdown.contains("Body; Note"), "{markdown}");
    assert!(markdown.contains("Moon; Orbits Earth"), "{markdown}");
    assert!(
        markdown.contains("[Sun](https://example.com/sun); Star; extra"),
        "{markdown}"
    );
}

#[test]
fn a_table_that_is_too_wide_becomes_row_blocks() {
    let cells: String = (1..=7).map(|n| format!("<td>c{n}</td>")).collect();
    let html = format!("<main><table><tr>{cells}</tr><tr>{cells}</tr></table></main>");
    let markdown = markdown(&html);
    assert!(!markdown.contains("| - |"), "{markdown}");
    assert!(
        markdown.contains("c1; c2; c3; c4; c5; c6; c7"),
        "{markdown}"
    );
}

#[test]
fn a_table_inside_a_table_becomes_row_blocks() {
    let html = "<main><table><tr><td>outer</td><td><table><tr><td>inner</td></tr></table></td></tr></table></main>";
    let markdown = markdown(html);
    assert!(!markdown.contains("| - |"), "{markdown}");
    assert!(markdown.contains("outer; inner"), "{markdown}");
}

#[test]
fn a_code_block_is_fenced_with_its_language() {
    let html = r#"<main><pre><code class="language-rust">fn main() {
    println!("hi");
}</code></pre></main>"#;
    let markdown = markdown(html);
    assert!(markdown.contains("```rust\nfn main() {"), "{markdown}");
    assert!(
        markdown.contains("```\n") || markdown.ends_with("```"),
        "{markdown}"
    );
}

#[test]
fn nested_lists_keep_their_levels() {
    let html = "<main><ul><li>first<ul><li>inner one</li><li>inner two</li></ul></li><li>second</li></ul><ol><li>step</li></ol></main>";
    let markdown = markdown(html);
    let lines = lines_of(&markdown);
    assert!(lines.contains(&"- first"), "{markdown}");
    assert!(
        lines.iter().any(|line| line.starts_with("    - inner one")),
        "{markdown}"
    );
    assert!(
        lines.iter().any(|line| line.starts_with("    - inner two")),
        "{markdown}"
    );
    assert!(lines.contains(&"- second"), "{markdown}");
    assert!(lines.iter().any(|line| line.contains("step")), "{markdown}");
}

#[test]
fn empty_list_items_are_dropped_and_so_is_an_item_with_only_a_dropped_image() {
    let html = r#"<main><ul><li>one</li><li>   </li><li><img src="x.png" alt="ok"></li><li><a href="/e"><img src="y.png" alt="a long badge alt"></a></li><li>two</li></ul></main>"#;
    assert_eq!(markdown(html), "- one\n- two");
}

#[test]
fn relative_and_absolute_links_are_absolute_and_odd_links_keep_only_their_text() {
    let html = r##"<main><p><a href="../api.html">relative</a> <a href="https://other.org/x">absolute</a>
            <a href="javascript:void(0)">script</a> <a href="mailto:me@example.com">mail</a>
            <a href="#top">top</a></p></main>"##;
    let markdown = markdown(html);
    assert!(
        markdown.contains("[relative](https://example.com/docs/api.html)"),
        "{markdown}"
    );
    assert!(
        markdown.contains("[absolute](https://other.org/x)"),
        "{markdown}"
    );
    for text in ["script", "mail", "top"] {
        assert!(markdown.contains(text), "{text} in {markdown}");
        assert!(
            !markdown.contains(&format!("[{text}](")),
            "{text} in {markdown}"
        );
    }
    assert!(!markdown.contains("javascript:"), "{markdown}");
    assert!(!markdown.contains("mailto:"), "{markdown}");
    assert!(!markdown.contains("](#"), "{markdown}");
}

#[test]
fn an_escaped_ampersand_in_an_address_is_read_once_and_titles_are_dropped() {
    let short = r#"<main><p><a href="/q?a=1&amp;b=2" title="Tooltip">query</a></p></main>"#;
    assert_eq!(
        markdown(short),
        "[query](https://example.com/q?a=1&b=2)",
        "short page"
    );
    let long_text = "Some words that make the article long enough to count. ".repeat(5);
    let article = format!(
        r#"<html><body><article><h1>Long</h1><p>{long_text}</p>
            <p><a href="/q?a=1&amp;b=2" title="Tooltip">query</a> and more text here.</p>
            </article></body></html>"#
    );
    let markdown = markdown(&article);
    assert!(
        markdown.contains("[query](https://example.com/q?a=1&b=2)"),
        "{markdown}"
    );
    assert!(!markdown.contains("Tooltip"), "{markdown}");
}

#[test]
fn address_entities_are_read_once_and_visible_text_is_kept() {
    assert_eq!(decode_address_entities("a&amp;quot;b&amp;c"), "a&quot;b&c");
    let markdown = "Shows &amp; in text: [x](https://a.org/?p=1&amp;q=2) and more";
    assert_eq!(
        unescape_addresses(markdown),
        "Shows &amp; in text: [x](https://a.org/?p=1&q=2) and more"
    );
    assert_eq!(
        unescape_addresses("[y](https://b.org/f_(1)) ok"),
        "[y](https://b.org/f_(1)) ok"
    );
}

#[test]
fn a_standalone_image_with_a_long_alt_text_is_a_caption_and_no_address_is_written() {
    let html = r#"<main><p>Look <img src="https://cdn.example.com/a.png" alt="a chart of rain"> and <img src="b.png" alt="  "> and <img src="c.png" alt="logo"> here.</p></main>"#;
    let markdown = markdown(html);
    assert!(markdown.contains("(Image: a chart of rain)"), "{markdown}");
    assert!(!markdown.contains("logo"), "{markdown}");
    assert!(!markdown.contains("http"), "{markdown}");
    assert!(!markdown.contains(".png"), "{markdown}");
    assert!(!markdown.contains("!["), "{markdown}");
}

#[test]
fn an_image_alt_text_with_markup_is_written_as_text() {
    let markdown = markdown(r#"<main><p><img src="a.png" alt="a <b>bold</b> chart"></p></main>"#);
    assert!(markdown.contains("(Image: a "), "{markdown}");
    assert!(markdown.contains("chart)"), "{markdown}");
}

#[test]
fn a_badge_or_a_linked_picture_writes_nothing() {
    let html = r#"<main><p><a href="https://github.com/o/r/actions"><img src="https://camo.githubusercontent.com/3f2a9c" alt="Build status"></a> <a href="https://crates.io/crates/x"><img src="https://img.shields.io/crates/v/x.svg" alt="crates.io version"></a> Real text here.</p></main>"#;
    assert_eq!(markdown(html), "Real text here.");
}

#[test]
fn edit_section_links_are_dropped() {
    let html = r#"<main><h2>History<span class="mw-editsection"><span class="mw-editsection-bracket">[</span><a href="/w/index.php?title=X&amp;action=edit&amp;section=1">edit</a><span class="mw-editsection-bracket">]</span></span></h2><p>Early text.</p><h2>Design<span class="editsection">[<a href="/w/index.php?action=edit&amp;section=2" title="Edit section">edit</a>]</span></h2><p>Later text.</p></main>"#;
    let markdown = markdown(html);
    assert!(!markdown.contains("edit"), "{markdown}");
    assert!(markdown.contains("Early text."), "{markdown}");
    assert!(markdown.contains("Later text."), "{markdown}");
    assert!(markdown.contains("History"), "{markdown}");
    assert!(markdown.contains("Design"), "{markdown}");
}

#[test]
fn citation_markers_and_print_only_text_are_dropped() {
    let html = r##"<main><p>Rust is fast.<sup id="cite_ref-1" class="reference"><a href="#cite_note-1">[1]</a></sup> It is safe.<sup>[note 3]</sup> Done<sup>12</sup>.<span class="noprint"> (help)</span></p></main>"##;
    assert_eq!(markdown(html), "Rust is fast. It is safe. Done¹².");
}

#[test]
fn an_exponent_superscript_keeps_its_digits() {
    let markdown =
        markdown("<main><p>Area is 5km<sup>2</sup>, and 10<sup>3</sup> items.</p></main>");
    assert_eq!(markdown, "Area is 5km², and 10³ items.");
}

#[test]
fn a_reference_marker_is_dropped_by_its_class_or_its_fragment_link() {
    let html = r##"<main><p>Fast.<sup class="reference"><a href="#cite_note-1">[1]</a></sup> Safe.<sup><a href="#cite_note-2">2</a></sup> Done.</p></main>"##;
    assert_eq!(markdown(html), "Fast. Safe. Done.");
}

#[test]
fn a_bare_bracketed_superscript_is_a_citation_and_is_dropped() {
    assert_eq!(
        markdown("<main><p>Text<sup>[12]</sup> more.</p></main>"),
        "Text more."
    );
}

#[test]
fn images_of_a_page_without_an_article_follow_the_same_rule() {
    let html = r#"<html><body><nav><img src="/logo.png" alt="Site logo image"></nav><main><ul><li>Item</li><li><img src="/x.png" alt="Diagram of the pipeline"></li></ul></main></body></html>"#;
    let markdown = markdown(html);
    assert!(markdown.contains("- Item"), "{markdown}");
    assert!(
        markdown.contains("(Image: Diagram of the pipeline)"),
        "{markdown}"
    );
    assert!(!markdown.contains("Site logo"), "{markdown}");
}

#[test]
fn a_page_without_an_article_falls_back_to_the_whole_body() {
    let markdown = markdown(INDEX_PAGE);
    assert!(markdown.contains("Index of guides"), "{markdown}");
    assert!(markdown.contains("[Install the tool](https://example.com/docs/guide/install.html)"));
    assert!(markdown.contains("[Configuration](https://example.com/docs/config)"));
    assert!(
        !markdown.contains("Home"),
        "the navigation is not kept: {markdown}"
    );
}

#[test]
fn malformed_and_unclosed_html_does_not_panic() {
    let html = "<html><body><h1>Broken<p>text <b>bold <a href=x>link</i></h1>\
            <table><tr><td>one<td>two</table><<>> &amp &#xZZ; <script>var a = 1";
    let output = markdown(html);
    assert!(output.contains("Broken"), "{output}");
    assert!(output.contains("text"), "{output}");
    assert!(markdown("").is_empty());
}

#[test]
fn a_title_starts_the_page_without_a_source_line() {
    let html =
        "<html><head><title>Guide &amp; more</title></head><body><p>Some text.</p></body></html>";
    let markdown = markdown(html);
    assert_eq!(markdown, "# Guide & more\n\nSome text.");
    assert!(!markdown.contains("Source:"), "{markdown}");
}

#[test]
fn a_page_without_a_title_has_no_header() {
    assert_eq!(markdown("<p>Just text.</p>"), "Just text.");
}

#[test]
fn hidden_characters_go_and_blank_runs_are_cut_to_two() {
    let input = "a\u{200B}b\u{7}c   \n\n\n\n\nd\u{FEFF}\r\n";
    assert_eq!(tidy(input), "abc\n\n\nd");
    assert_eq!(tidy("\n\n  x  \n"), "x");
}

/// A whole-page conversion (a product page) with its skip links and its department list outside
/// any `nav`, and a paragraph of product text.
fn shop_page(menus: &str) -> String {
    format!(
        r#"<html><head><title>Carbon bike</title><meta property="og:type" content="product"></head><body>
            {menus}
            <h1>Carbon bike</h1>
            <p>Carbon frame road bike with hydraulic disc brakes and tubeless wheels for long rides.</p>
            </body></html>"#
    )
}

#[test]
fn a_whole_page_loses_its_skip_links_and_its_department_menu() {
    let departments: String = (1..=8)
        .map(|n| format!(r#"<li><a href="/c/{n}">Category {n}</a></li>"#))
        .collect();
    let skips = r##"<ul class="skip"><li><a href="#main">Mergi la conținut</a></li><li><a href="#menu">Mergi la meniu</a></li><li><a href="#search">Caută</a></li><li><a href="#cart">Coș</a></li><li><a href="#login">Contul meu</a></li><li><a href="#help">Ajutor</a></li></ul>"##;
    let menus = format!(r#"{skips}<div class="departments"><ul>{departments}</ul></div>"#);
    let markdown = markdown(&shop_page(&menus));
    for label in ["Mergi la conținut", "Contul meu", "Category 3"] {
        assert!(!markdown.contains(label), "{label} in {markdown}");
    }
    assert!(markdown.contains("# Carbon bike"), "{markdown}");
    assert!(markdown.contains("Carbon frame road bike"), "{markdown}");
}

#[test]
fn a_block_that_declares_a_navigation_role_goes_in_a_whole_page() {
    let menu = r#"<div role="navigation"><a href="/x">Related long title about other things</a> <a href="/y">More</a></div>"#;
    let markdown = markdown(&shop_page(menu));
    assert!(!markdown.contains("Related long title"), "{markdown}");
    assert!(markdown.contains("Carbon frame road bike"), "{markdown}");
}

#[test]
fn a_list_of_dated_announcements_is_content_and_survives_a_whole_page() {
    let titled: String = (1..=8)
        .map(|n| {
            format!(
                r#"<li><a href="/anunt/{n}">Licitație nr. {n} pentru lucrări de întreținere</a> <span class="date">{}.05.2026</span></li>"#,
                10 + n
            )
        })
        .collect();
    let short: String = (1..=8)
        .map(|n| {
            format!(
                r#"<li><a href="/a/{n}">Anunț {n}</a> <span class="date">{}.06.2026</span></li>"#,
                10 + n
            )
        })
        .collect();
    let menus = format!(
        r#"<div class="announcements"><ul>{titled}</ul></div><div class="short"><ul>{short}</ul></div>"#
    );
    let markdown = markdown(&shop_page(&menus));
    for n in 1..=8 {
        assert!(
            markdown.contains(&format!("Licitație nr. {n} pentru")),
            "{markdown}"
        );
        assert!(markdown.contains(&format!("Anunț {n}")), "{markdown}");
        assert!(
            markdown.contains(&format!("{}.05.2026", 10 + n)),
            "{markdown}"
        );
    }
}

#[test]
fn a_table_of_links_survives_a_whole_page() {
    let rows: String = (1..=8)
        .map(|n| format!(r#"<tr><td><a href="/p/{n}">Item {n}</a></td><td>In stock</td></tr>"#))
        .collect();
    let menus = format!(r#"<div class="stock"><table>{rows}</table></div>"#);
    let markdown = markdown(&shop_page(&menus));
    assert!(markdown.contains("Item 4"), "{markdown}");
}

#[test]
fn a_menu_named_by_its_class_goes_even_without_links_but_its_long_text_stays() {
    let departments: String = (1..=8)
        .map(|n| format!(r#"<div class="item">Department {n}</div>"#))
        .collect();
    let menu = format!(r#"<div class="megamenu-details">{departments}</div>"#);
    let text = markdown(&shop_page(&menu));
    assert!(!text.contains("Department 5"), "{text}");

    let prose =
        "A long paragraph of product text that explains the frame and its geometry in detail. ";
    let kept = format!(
        r#"<div class="site-menu-wrapper"><p>{}</p></div>"#,
        prose.repeat(2)
    );
    let text = markdown(&shop_page(&kept));
    assert!(text.contains("explains the frame"), "{text}");
}

#[test]
fn a_script_only_page_has_no_markdown() {
    assert!(page_markdown(
        "<script>var x = 1;</script>",
        &base(),
        ContentScope::Article
    )
    .is_none());
}

#[tokio::test]
async fn a_script_only_page_gives_an_empty_text_for_the_no_text_message() {
    let page = read_html_page("<script>var x = 1;</script>".into(), base()).await;
    assert!(page.text.is_empty(), "{}", page.text);
}

#[test]
fn form_text_is_kept_and_its_controls_are_dropped() {
    let html = r#"<main><form class="buy"><input name="qty" value="1"><select name="colour"><option>Red</option><option>Blue</option></select><textarea>a note</textarea><p>Stock: 3 units</p><button>Add to cart</button></form></main>"#;
    let markdown = markdown(html);
    assert!(markdown.contains("Stock: 3 units"), "{markdown}");
    assert!(markdown.contains("Add to cart"), "{markdown}");
    for control in ["Red", "Blue", "a note"] {
        assert!(!markdown.contains(control), "{control} in {markdown}");
    }
}

#[test]
fn a_price_split_by_a_decimal_superscript_reads_as_one_number() {
    let html = r#"<main><p class="product-new-price">36<sup><small class="mf-decimal">&#44;</small>01</sup> <span>Lei</span></p></main>"#;
    assert_eq!(markdown(html), "36,01 Lei");
}

#[test]
fn a_superscript_with_a_decimal_point_stays_plain_and_exponents_do_not() {
    assert_eq!(
        markdown("<main><p>Pret 36<sup>.01</sup>, 1<sup>.5</sup> and 2<sup>3</sup>.</p></main>"),
        "Pret 36.01, 1.5 and 2³."
    );
}

#[test]
fn a_product_page_is_converted_whole_so_its_form_price_is_kept() {
    let og = r#"<meta property="og:type" content="product">"#;
    let json = r#"<script type="application/ld+json">{"@context": "https://schema.org", "@type": "Product", "name": "GroundStudio Carbon V3"}</script>"#;
    for declaration in [og, json] {
        let markdown = markdown(&product_page(declaration));
        assert!(markdown.contains("36,01 Lei"), "{declaration}: {markdown}");
        assert!(markdown.contains("Carbon frame road bike"), "{markdown}");
    }
}

#[test]
fn a_page_that_does_not_declare_a_product_keeps_its_article() {
    let markdown = markdown(&product_page(""));
    assert!(markdown.contains("Carbon frame road bike"), "{markdown}");
    assert!(!markdown.contains("36,01"), "{markdown}");
}

#[test]
fn an_article_that_keeps_less_than_a_quarter_of_the_page_gives_way_to_the_whole_page() {
    let article = "Short article about the release with a few words of context. ".repeat(4);
    let sidebar = "Related story headline with more words to read here. ".repeat(20);
    let html = format!(
        r#"<html><head><title>Release</title></head><body><article><h1>Release</h1><p>{article}</p></article><div class="sidebar"><p>{sidebar}</p></div></body></html>"#
    );
    let markdown = markdown(&html);
    assert!(markdown.contains("Related story headline"), "{markdown}");
}

#[test]
fn the_article_share_is_a_quarter_of_the_page_text_and_a_quarter_is_enough() {
    let page = Document::from(format!("<body><p>{}</p></body>", "a".repeat(400)));
    assert!(!article_keeps_too_little(&"a".repeat(100), &page));
    assert!(article_keeps_too_little(&"a".repeat(99), &page));
}

#[tokio::test]
async fn the_declared_data_and_the_text_come_from_the_same_html() {
    let html = r#"<html><head><meta property="og:type" content="product"><meta property="product:price:amount" content="19.90"></head><body><main><p>Lamp text</p></main></body></html>"#;
    let page = read_html_page(html.into(), base()).await;
    assert!(page.text.contains("Lamp text"), "{}", page.text);
    assert!(page.data.is_product());
    assert_eq!(
        page.data.block(8000).as_deref(),
        Some("Page data (declared by the site):\nprice: 19.90\ntype: product")
    );
}

#[tokio::test]
async fn a_two_mb_repetitive_page_converts_in_reasonable_time() {
    let paragraph =
        r#"<p>Lorem ipsum dolor sit amet, <a href="/x">consectetur</a> adipiscing elit.</p>"#;
    let mut html = String::from("<html><body><main>");
    while html.len() < 2 * 1024 * 1024 {
        html.push_str(paragraph);
    }
    html.push_str("</main></body></html>");
    let started = std::time::Instant::now();
    let text = read_html_page(html, base()).await.text;
    let elapsed = started.elapsed();
    assert!(text.contains("consectetur"));
    assert!(elapsed.as_secs() < 60, "took {elapsed:?}");
}
