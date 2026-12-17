//! Document links in the Markdown of a page, shortened for `web_fetch`. A link whose address is long
//! and names another document (a PDF, a Word or spreadsheet file, an archive) is written as
//! `[text](file:abc123)`. The six hex characters are the start of the SHA-256 of the address, so the
//! same document has the same marker on every read, and a page compared from one day to the next
//! differs only where its documents changed. The address behind each marker is kept with the page
//! (`FileLink`), and `find` lists it when a passage shows the marker. Only links that match these rules
//! change; every other link and all other text stay as they are.
use super::markdown::address_end;
use sha2::{Digest, Sha256};

/// Shortest address, in characters, that is shortened. A link at or under this length is kept.
const LONG_ADDRESS_CHARS: usize = 60;

/// The file extensions of documents that are shortened, in lower case. `web_fetch` reads a PDF at its full
/// address (`find` lists it); the other types it does not read.
const DOCUMENT_EXTENSIONS: [&str; 12] = [
    "pdf", "doc", "docx", "xls", "xlsx", "ppt", "pptx", "odt", "ods", "zip", "rar", "7z",
];

/// The scheme-like prefix of a marker.
const MARKER_PREFIX: &str = "file:";

/// Bytes of the address hash that a marker's id shows: three bytes, six hex characters.
const ID_BYTES: usize = 3;

/// The line that the header of a plain read names when it shows a marker.
pub(super) const LINKS_NOTE: &str =
    "Links shown as file:ID are documents. find lists their full addresses; web_fetch reads a PDF at its address, not the other types.";

/// The heading of the block that lists the addresses behind the markers a find result shows.
const LIST_HEADING: &str = "File links:";

/// The separator before the list block.
const LIST_SEPARATOR: &str = "\n\n";

/// A shortened document link: its marker id and the full address it stands for.
#[derive(Debug, Clone, PartialEq, Eq)]
pub(super) struct FileLink {
    pub(super) id: String,
    pub(super) url: String,
}

/// Shortens the document links of `markdown`. Returns the text with the markers, and the links it
/// shortened, in the order they first appear. The same address always has the same marker.
pub(super) fn compact(markdown: &str) -> (String, Vec<FileLink>) {
    let mut files: Vec<FileLink> = Vec::new();
    let mut out = String::with_capacity(markdown.len());
    let mut rest = markdown;
    while let Some(at) = rest.find("](") {
        let (before, from_target) = rest.split_at(at + 2);
        out.push_str(before);
        let end = address_end(from_target);
        let target = &from_target[..end];
        match (
            from_target[end..].starts_with(')'),
            document_address(target),
        ) {
            (true, Some(url)) => {
                let id = record_file_id(url, &mut files);
                out.push_str(MARKER_PREFIX);
                out.push_str(&id);
            }
            _ => out.push_str(target),
        }
        rest = &from_target[end..];
    }
    out.push_str(rest);
    (out, files)
}

/// The address of a link target when it is a long document address: no spaces (a title would make
/// the target more than an address), in `<...>` or bare form.
fn document_address(target: &str) -> Option<&str> {
    let url = target
        .strip_prefix('<')
        .and_then(|inner| inner.strip_suffix('>'))
        .unwrap_or(target);
    let long = url.chars().count() > LONG_ADDRESS_CHARS;
    let spaced = url.chars().any(char::is_whitespace);
    (long && !spaced && is_document(url)).then_some(url)
}

/// Whether the path of `url` (without its query or fragment) ends in a document extension, in any
/// letter case.
fn is_document(url: &str) -> bool {
    let path = url.split(['?', '#']).next().unwrap_or(url);
    path.rsplit_once('.').is_some_and(|(_, extension)| {
        DOCUMENT_EXTENSIONS
            .iter()
            .any(|known| extension.eq_ignore_ascii_case(known))
    })
}

/// The id of `url` within `files`: the id it already has, or a new one that no other address of the
/// page holds. The new one is recorded in `files`.
fn record_file_id(url: &str, files: &mut Vec<FileLink>) -> String {
    if let Some(known) = files.iter().find(|file| file.url == url) {
        return known.id.clone();
    }
    let id = (0..)
        .map(|salt| hash_id(url, salt))
        .find(|id| files.iter().all(|file| &file.id != id))
        .unwrap_or_default();
    files.push(FileLink {
        id: id.clone(),
        url: url.to_string(),
    });
    id
}

/// The first `ID_BYTES` bytes (six hex characters) of the SHA-256 of `url`. A `salt` above zero is only
/// used when two addresses of one page share an id; it is added to the input, so the result is still
/// the same on every read.
fn hash_id(url: &str, salt: usize) -> String {
    let mut hasher = Sha256::new();
    hasher.update(url.as_bytes());
    if salt > 0 {
        hasher.update(format!("\n{salt}").as_bytes());
    }
    hasher
        .finalize()
        .iter()
        .take(ID_BYTES)
        .map(|byte| format!("{byte:02x}"))
        .collect()
}

/// The marker of a file id as the text shows it: `file:abc123`.
pub(super) fn marker(id: &str) -> String {
    format!("{MARKER_PREFIX}{id}")
}

/// The files of `files` whose link is in `text` (a window or passages of a page).
pub(super) fn files_shown_in<'a>(text: &str, files: &'a [FileLink]) -> Vec<&'a FileLink> {
    files
        .iter()
        .filter(|file| text.contains(&format!("]({})", marker(&file.id))))
        .collect()
}

/// The block that lists the addresses of `shown` for a find result, within `room` characters: a
/// heading, then one `file:abc123 = address` line each. A line that does not fit is left out; the
/// block is empty when no line fits.
pub(super) fn list_block(shown: &[&FileLink], room: usize) -> String {
    let mut lines = String::new();
    let mut used = LIST_SEPARATOR.len() + LIST_HEADING.len();
    for file in shown {
        let line = format!("\n{} = {}", marker(&file.id), file.url);
        let cost = line.chars().count();
        if used + cost <= room {
            used += cost;
            lines.push_str(&line);
        }
    }
    if lines.is_empty() {
        return String::new();
    }
    format!("{LIST_SEPARATOR}{LIST_HEADING}{lines}")
}

/// The characters `list_block` takes for every file of `shown`, with no room limit.
pub(super) fn list_block_len(shown: &[&FileLink]) -> usize {
    list_block(shown, usize::MAX).chars().count()
}

#[cfg(test)]
mod tests {
    use super::*;

    const LONG_PDF: &str = "https://www.primaria-iasi.ro/dm_iasi/portal.nsf/atasament/0123456789abcdef0123456789abcdef/$FILE/Licitatie%20Decebal.pdf?Open";

    fn file(id: &str, url: &str) -> FileLink {
        FileLink {
            id: id.into(),
            url: url.into(),
        }
    }

    #[test]
    fn a_long_pdf_link_is_shortened_and_its_address_is_kept() {
        let (text, files) = compact(&format!("See [Licitatie]({LONG_PDF}) today."));
        assert_eq!(files.len(), 1);
        let id = &files[0].id;
        assert_eq!(files[0].url, LONG_PDF);
        assert_eq!(text, format!("See [Licitatie](file:{id}) today."));
        assert_eq!(id.len(), 2 * ID_BYTES);
        assert!(id
            .chars()
            .all(|ch| ch.is_ascii_hexdigit() && !ch.is_uppercase()));
    }

    #[test]
    fn the_id_is_the_start_of_the_sha256_of_the_address() {
        // The SHA-256 test vector of "abc" starts ba 78 16; the id of LONG_PDF is pinned from an
        // outside SHA-256 of its bytes (6cba6c).
        assert_eq!(hash_id("abc", 0), "ba7816");
        let (_, files) = compact(&format!("[a]({LONG_PDF})"));
        assert_eq!(files[0].id, "6cba6c");
    }

    #[test]
    fn the_same_address_keeps_its_marker_and_is_listed_once() {
        let (text, files) = compact(&format!("[one]({LONG_PDF}) and [two]({LONG_PDF})"));
        assert_eq!(files.len(), 1);
        assert_eq!(text.matches(&format!("file:{}", files[0].id)).count(), 2);
    }

    #[test]
    fn the_marker_is_not_a_sequence_number() {
        let first = format!(
            "https://example.org/atasament/{}/one.pdf?Open",
            "a".repeat(40)
        );
        let second = format!(
            "https://example.org/atasament/{}/two.pdf?Open",
            "b".repeat(40)
        );
        let (_, a) = compact(&format!("[x]({first})"));
        let (_, b) = compact(&format!("[y]({second})"));
        assert_ne!(a[0].id, b[0].id);
        assert_ne!(a[0].id, "000001");
        // Read on its own, the same address has the same marker.
        let (_, again) = compact(&format!("[z]({first})"));
        assert_eq!(a[0].id, again[0].id);
    }

    #[test]
    fn the_length_limit_is_more_than_sixty_characters() {
        let stem = 60 - "https://e.org/".len() - ".pdf".len();
        let at_limit = format!("https://e.org/{}.pdf", "a".repeat(stem));
        let over = format!("https://e.org/{}.pdf", "a".repeat(stem + 1));
        assert_eq!(at_limit.chars().count(), 60);
        let (kept, none) = compact(&format!("[x]({at_limit})"));
        assert_eq!(kept, format!("[x]({at_limit})"));
        assert!(none.is_empty());
        let (short, files) = compact(&format!("[x]({over})"));
        assert_eq!(files.len(), 1);
        assert_eq!(short, format!("[x](file:{})", files[0].id));
    }

    #[test]
    fn every_listed_extension_is_shortened_in_any_case() {
        for extension in DOCUMENT_EXTENSIONS {
            for spelled in [extension.to_string(), extension.to_uppercase()] {
                let url = format!(
                    "https://example.org/files/annual-report-{}.{spelled}",
                    "x".repeat(20)
                );
                let (text, files) = compact(&format!("[report]({url})"));
                assert_eq!(files.len(), 1, "{url}");
                assert!(text.starts_with("[report](file:"), "{text}");
            }
        }
    }

    #[test]
    fn a_document_name_in_the_query_or_path_of_a_page_is_not_a_document() {
        let page = format!(
            "https://example.org/download.php?file=report.pdf&x={}",
            "y".repeat(40)
        );
        let folder = format!("https://example.org/archive.zip/{}/page", "z".repeat(60));
        let fragment = format!("https://example.org/reports/{}#report.pdf", "q".repeat(60));
        for url in [page, folder, fragment] {
            let (text, files) = compact(&format!("[x]({url})"));
            assert!(files.is_empty(), "{url}");
            assert_eq!(text, format!("[x]({url})"));
        }
    }

    #[test]
    fn a_fragment_or_query_after_the_document_name_is_ignored_for_the_extension() {
        let url = format!(
            "https://example.org/doc/{}/report.docx?download=1#top",
            "w".repeat(40)
        );
        let (text, files) = compact(&format!("[x]({url})"));
        assert_eq!(files.len(), 1);
        assert_eq!(text, format!("[x](file:{})", files[0].id));
    }

    #[test]
    fn parentheses_inside_the_address_are_kept_with_the_address() {
        let url = format!(
            "https://example.org/atasament/{}/Anunt%20(2).pdf?Open",
            "p".repeat(40)
        );
        let (text, files) = compact(&format!("Read [this]({url}) now (really)."));
        assert_eq!(files[0].url, url);
        assert_eq!(
            text,
            format!("Read [this](file:{}) now (really).", files[0].id)
        );
    }

    #[test]
    fn an_address_in_angle_brackets_is_shortened_too() {
        let (text, files) = compact(&format!("[a](<{LONG_PDF}>)"));
        assert_eq!(files[0].url, LONG_PDF);
        assert_eq!(text, format!("[a](file:{})", files[0].id));
    }

    #[test]
    fn a_dollar_sign_and_an_escaped_space_are_part_of_the_address() {
        let (_, files) = compact(&format!("[a]({LONG_PDF})"));
        assert!(files[0].url.contains("$FILE/Licitatie%20Decebal"));
    }

    #[test]
    fn other_links_and_text_are_not_touched() {
        let short = "[home](https://example.org/)";
        let page =
            "[page](https://example.org/a/very/long/path/that/goes/on/and/on/for/a/while/page)";
        let title = format!("[t]({LONG_PDF} \"A title\")");
        let text = format!("{short}\n{page}\n{title}\nA stray ](file.pdf) and [open]( ");
        let (out, files) = compact(&text);
        assert!(files.is_empty(), "{out}");
        assert_eq!(out, text);
    }

    #[test]
    fn a_link_without_a_closing_parenthesis_is_kept() {
        let text = format!("[a]({LONG_PDF}");
        let (out, files) = compact(&text);
        assert!(files.is_empty());
        assert_eq!(out, text);
    }

    #[test]
    fn a_colliding_id_takes_the_next_salted_id_and_keeps_both_addresses() {
        let taken = hash_id(LONG_PDF, 0);
        let mut files = vec![file(&taken, "https://other.example/")];
        let id = record_file_id(LONG_PDF, &mut files);
        assert_ne!(id, taken);
        assert_eq!(files.len(), 2);
        assert_eq!(files[1].url, LONG_PDF);
        assert_eq!(record_file_id(LONG_PDF, &mut files), id);
        assert_eq!(files.len(), 2);
    }

    #[test]
    fn shown_finds_only_the_markers_that_the_text_holds() {
        let files = [
            file("abc123", LONG_PDF),
            file("def456", "https://x.example/a.pdf"),
        ];
        let shown_ids: Vec<&str> = files_shown_in("see [a](file:abc123) only", &files)
            .iter()
            .map(|file| file.id.as_str())
            .collect();
        assert_eq!(shown_ids, ["abc123"]);
        assert!(files_shown_in("file:abc123 as plain text", &files).is_empty());
    }

    #[test]
    fn the_list_names_each_shown_address_on_its_own_line() {
        let files = [
            file("abc123", LONG_PDF),
            file("def456", "https://x.example/a.pdf"),
        ];
        let all: Vec<&FileLink> = files.iter().collect();
        assert_eq!(
            list_block(&all, 1000),
            format!(
                "\n\nFile links:\nfile:abc123 = {LONG_PDF}\nfile:def456 = https://x.example/a.pdf"
            )
        );
        assert_eq!(list_block_len(&all), list_block(&all, usize::MAX).len());
    }

    #[test]
    fn a_list_line_that_does_not_fit_is_left_out_and_an_empty_list_has_no_heading() {
        let files = [
            file("abc123", LONG_PDF),
            file("def456", "https://x.example/a.pdf"),
        ];
        let all: Vec<&FileLink> = files.iter().collect();
        let short = list_block(&all, 60);
        assert_eq!(
            short,
            "\n\nFile links:\nfile:def456 = https://x.example/a.pdf"
        );
        assert!(list_block(&all, 40).is_empty());
        assert!(list_block(&[], 1000).is_empty());
    }

    #[test]
    fn the_list_never_exceeds_its_room() {
        let files: Vec<FileLink> = (0..20)
            .map(|n| {
                file(
                    &format!("{n:06x}"),
                    &format!("https://example.org/{n}/{}.pdf", "x".repeat(50)),
                )
            })
            .collect();
        let all: Vec<&FileLink> = files.iter().collect();
        for room in [0, 50, 200, 900, 3000] {
            assert!(
                list_block(&all, room).chars().count() <= room,
                "room {room}"
            );
        }
    }
}
