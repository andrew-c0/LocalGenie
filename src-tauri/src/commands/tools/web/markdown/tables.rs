//! The data tables of a page: the tables Readability dropped are appended to the article, and a
//! table that cannot be drawn as a Markdown table becomes one block per row.

use super::escape_html;
use crate::commands::tools::web::html_text::collapse_whitespace;
use dom_query::{Document, Selection};

/// The heading and note written once before the tables appended to the article, so the model can
/// tell them apart from the article text.
const TABLES_HEADING: &str =
    "<h2>Tables</h2><p>Tables from the page (placed after the article text).</p>";

/// Fewest rows a table needs to be counted by the lost-table check.
const CHECKED_TABLE_MIN_ROWS: usize = 3;

/// Table text, in characters, the whole page must hold before a Readability result that kept less
/// than half of it gets the lost tables appended. Small tables (a few rows of links) do not
/// trigger the check.
const LOST_TABLE_CHARS: usize = 2000;

/// Most cells a table row may have and still be written as a Markdown table.
const MAX_TABLE_CELLS: usize = 6;

/// Most characters of cell text a table row may hold and still be written as a Markdown table.
const MAX_TABLE_ROW_CHARS: usize = 200;

/// The Readability document, with the page's data tables added back when Readability dropped most of
/// them (`tables_lost`). Converting the whole page instead would put its navigation and language
/// lists in front of the article, so only the tables are appended.
pub(super) fn with_lost_tables(main: Document, page: &Document) -> Document {
    if tables_lost(page, &main) {
        append_missing_tables(&main, page);
    }
    main
}

/// Whether Readability dropped the data tables of the page: the whole page holds more than
/// `LOST_TABLE_CHARS` characters of table text (in tables of at least `CHECKED_TABLE_MIN_ROWS` rows)
/// and the main content keeps less than half of that.
pub(super) fn tables_lost(page: &Document, main: &Document) -> bool {
    let page_chars = checked_table_chars(page);
    page_chars > LOST_TABLE_CHARS && checked_table_chars(main) * 2 < page_chars
}

/// Appends to the end of the main content each table of the page that has no table with the same
/// text in it. A table nested in another table comes with its outer table. The tables lose their
/// place in the article, but keep their data.
pub(super) fn append_missing_tables(main: &Document, page: &Document) {
    let kept: Vec<String> = main
        .select("table")
        .iter()
        .map(|table| table_key(&table))
        .collect();
    let missing: String = page
        .select("table")
        .iter()
        .filter(|table| !table.ancestors(None).is("table"))
        .filter(|table| table.select("tr").length() >= CHECKED_TABLE_MIN_ROWS)
        .filter(|table| !kept.contains(&table_key(table)))
        .map(|table| table.html().to_string())
        .collect();
    if !missing.is_empty() {
        main.select("body")
            .append_html(format!("{TABLES_HEADING}{missing}"));
    }
}

/// The text of a table with its whitespace collapsed, which identifies it across the two documents.
fn table_key(table: &Selection) -> String {
    collapse_whitespace(&table.text())
}

/// The characters of text in the tables of at least `CHECKED_TABLE_MIN_ROWS` rows.
fn checked_table_chars(document: &Document) -> usize {
    document
        .select("table")
        .iter()
        .filter(|table| table.select("tr").length() >= CHECKED_TABLE_MIN_ROWS)
        .map(|table| table.text().chars().count())
        .sum()
}

/// Tables the Markdown writer cannot draw (rows of different lengths, a table inside a table) and
/// tables that are too wide become one block per row, the cells joined with `; `. A cell keeps its
/// HTML, so its links survive; a cell with a table inside keeps only its text.
pub(super) fn flatten_unwritable_tables(document: &Document) {
    for table in document.select("table").iter() {
        if let Some(blocks) = row_blocks(&table) {
            table.replace_with_html(blocks);
        }
    }
}

/// The blocks that replace a table, or `None` when the table can stay a Markdown table.
fn row_blocks(table: &Selection) -> Option<String> {
    let rows: Vec<Vec<Selection>> = table
        .select("tr")
        .iter()
        .map(|row| {
            row.children()
                .iter()
                .filter(|cell| cell.is("td, th"))
                .collect()
        })
        .filter(|cells: &Vec<Selection>| !cells.is_empty())
        .collect();
    let regular = rows.windows(2).all(|pair| pair[0].len() == pair[1].len());
    let nested = table.select("table").exists();
    let too_wide = rows.iter().any(|cells| {
        cells.len() > MAX_TABLE_CELLS
            || cells
                .iter()
                .map(|cell| cell.text().trim().chars().count())
                .sum::<usize>()
                > MAX_TABLE_ROW_CHARS
    });
    if regular && !nested && !too_wide {
        return None;
    }
    Some(
        rows.iter()
            .map(|cells| {
                let joined = cells.iter().map(cell_html).collect::<Vec<_>>().join("; ");
                format!("<div>{joined}</div>")
            })
            .collect(),
    )
}

/// The HTML of a table cell, or its escaped text when the cell holds a table.
fn cell_html(cell: &Selection) -> String {
    if cell.select("table").exists() {
        escape_html(&collapse_whitespace(&cell.text()))
    } else {
        cell.inner_html().to_string()
    }
}
