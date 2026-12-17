//! The text of a PDF that `web_fetch` reads, page by page. Each page with text starts with a `[Page N]`
//! line. The file is untrusted: the parser runs on a blocking thread, one extraction at a time, under a
//! time limit, and stops early at the page and character caps. A panic of the parser ends that task only
//! (a build with `panic = "unwind"`), and is reported as a file that could not be read.
use super::render::PageText;
use crate::commands::tools::limits::{
    PDF_MAX_BYTES, PDF_MAX_PAGES, PDF_READ_SECS, PDF_READ_TIMEOUT_SECS, PDF_TEXT_MAX_CHARS,
};
use crate::commands::tools::output::shorten_chars;
use pdf_extract::{output_doc_page, Document, PlainTextOutput};
use std::time::{Duration, Instant};
use tokio::sync::Semaphore;

/// Most characters of a parser reason shown in the unreadable-file text.
const REASON_MAX_CHARS: usize = 200;
const BUSY: &str = "Another PDF is still being read. Try again in a moment.";
const TIMED_OUT: &str = "The PDF took too long to read, so it is not read. Try again later.";
const ENCRYPTED: &str = "The PDF is password-protected, so its text cannot be read.";
const NO_TEXT: &str = "The PDF has no text layer. It is probably a scan (pictures of the pages), so its text cannot be read here.";
const READER_FAILED: &str = "The PDF could not be read: the reader failed on this file.";
const NO_REASON: &str = "the file is damaged or not a PDF";

/// One extraction at a time. A task that runs past its time limit keeps its permit until it ends, so
/// hostile files cannot pile up threads.
static EXTRACTION_SLOT: Semaphore = Semaphore::const_new(1);

/// The refusal of a PDF body that is over `PDF_MAX_BYTES`. A cut PDF cannot be parsed, so it is never read.
pub(super) fn too_large_text() -> String {
    format!(
        "The PDF is larger than {} MiB, the most web_fetch reads, so it is not read.",
        PDF_MAX_BYTES / (1024 * 1024)
    )
}

/// Whether the bytes are a PDF: a `%PDF-` marker in the first 1024 bytes, where the PDF standard allows
/// some bytes before it.
pub(super) fn is_pdf(bytes: &[u8]) -> bool {
    let head = &bytes[..bytes.len().min(1024)];
    head.windows(5).any(|window| window == b"%PDF-")
}

/// The text of the whole PDF in `bytes`, page by page, within the caps. The caller has checked the size.
pub(super) async fn read_pdf(bytes: Vec<u8>) -> Result<PageText, String> {
    let permit = EXTRACTION_SLOT
        .try_acquire()
        .map_err(|_| BUSY.to_string())?;
    let deadline = Instant::now() + Duration::from_secs(PDF_READ_SECS);
    let task = tokio::task::spawn_blocking(move || {
        // Held to the end of the extraction, also when the caller has stopped waiting for it.
        let _permit = permit;
        extract(&bytes, deadline)
    });
    match tokio::time::timeout(Duration::from_secs(PDF_READ_TIMEOUT_SECS), task).await {
        Err(_) => Err(TIMED_OUT.into()),
        Ok(Err(_)) => Err(READER_FAILED.into()),
        Ok(Ok(result)) => result,
    }
}

/// The text of the PDF in `bytes`, reading pages until `deadline`. Runs on a blocking thread.
fn extract(bytes: &[u8], deadline: Instant) -> Result<PageText, String> {
    let mut doc = Document::load_mem(bytes).map_err(|error| unreadable(&error.to_string()))?;
    if doc.is_encrypted() && doc.decrypt("").is_err() {
        return Err(ENCRYPTED.into());
    }
    let numbers: Vec<u32> = doc.get_pages().into_keys().collect();
    let mut pages = Extracted::default();
    for &number in numbers.iter().take(PDF_MAX_PAGES) {
        if Instant::now() >= deadline || pages.is_full() {
            break;
        }
        pages.add(number, page_text(&doc, number));
    }
    pages.into_page(numbers.len())
}

/// The text of one page as the reader gives it.
fn page_text(doc: &Document, number: u32) -> Result<String, String> {
    let mut text = String::new();
    output_doc_page(doc, &mut PlainTextOutput::new(&mut text), number)
        .map_err(|error| error.to_string())?;
    Ok(text)
}

/// The pages read so far: their text under page headers, and how many failed.
#[derive(Debug, Default)]
struct Extracted {
    text: String,
    chars: usize,
    attempted: usize,
    failed: usize,
    last_error: String,
}

impl Extracted {
    /// Whether the text has reached its character cap, so no page more is read.
    fn is_full(&self) -> bool {
        self.chars >= PDF_TEXT_MAX_CHARS
    }

    /// Adds the result of page `number`. A page without text adds nothing; a page that failed is counted.
    fn add(&mut self, number: u32, page: Result<String, String>) {
        self.attempted += 1;
        match page {
            Ok(page) => {
                let page = page.trim();
                if page.is_empty() {
                    return;
                }
                let block = format!("[Page {number}]\n{page}\n\n");
                self.chars += block.chars().count();
                self.text.push_str(&block);
            }
            Err(error) => {
                self.failed += 1;
                self.last_error = error;
            }
        }
    }

    /// The page text with the notes that say what was left out, or the refusal when nothing was read.
    /// `total_pages` is every page the file has.
    fn into_page(self, total_pages: usize) -> Result<PageText, String> {
        let wanted = total_pages.min(PDF_MAX_PAGES);
        if total_pages > 0 && self.attempted == 0 {
            return Err(TIMED_OUT.into());
        }
        if self.attempted > 0 && self.failed == self.attempted {
            return Err(unreadable(&self.last_error));
        }
        if self.text.trim().is_empty() {
            return Err(NO_TEXT.into());
        }
        let mut notes = Vec::new();
        if total_pages > PDF_MAX_PAGES {
            notes.push(format!(
                "Note: the PDF has {total_pages} pages; only the first {PDF_MAX_PAGES} are read."
            ));
        }
        if self.is_full() {
            notes.push(format!(
                "Note: the text was cut at {PDF_TEXT_MAX_CHARS} characters."
            ));
        } else if self.attempted < wanted {
            notes.push(format!(
                "Note: the PDF took too long to read; only the first {} pages are read.",
                self.attempted
            ));
        }
        if self.failed > 0 {
            notes.push(format!(
                "Note: {} page(s) could not be read and are left out.",
                self.failed
            ));
        }
        let text: String = self
            .text
            .trim_end()
            .chars()
            .take(PDF_TEXT_MAX_CHARS)
            .collect();
        let mut page = PageText::plain(text);
        page.notes = notes;
        Ok(page)
    }
}

/// The refusal of a file the parser could not read, with its reason when it has one.
fn unreadable(reason: &str) -> String {
    let reason = reason.trim().trim_end_matches('.');
    if reason.is_empty() {
        return format!("The PDF could not be read: {NO_REASON}.");
    }
    format!(
        "The PDF could not be read: {}.",
        shorten_chars(reason, REASON_MAX_CHARS)
    )
}

#[cfg(test)]
mod tests {
    use super::*;

    /// A small PDF with one page per text in `pages` (an empty text is a page with no text). The
    /// cross-reference table is written with the real offsets, so the reader needs no repair.
    fn pdf_with_pages(pages: &[&str]) -> Vec<u8> {
        let count = pages.len();
        let font_number = 3 + 2 * count;
        let kids: String = (0..count).map(|i| format!("{} 0 R ", 3 + 2 * i)).collect();
        let mut objects = vec![
            "<< /Type /Catalog /Pages 2 0 R >>".to_string(),
            format!("<< /Type /Pages /Kids [{kids}] /Count {count} >>"),
        ];
        for (index, text) in pages.iter().enumerate() {
            let content = if text.is_empty() {
                String::new()
            } else {
                format!("BT /F1 24 Tf 72 712 Td ({text}) Tj ET")
            };
            objects.push(format!(
                "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 {font_number} 0 R >> >> /Contents {} 0 R >>",
                4 + 2 * index
            ));
            objects.push(format!(
                "<< /Length {} >>\nstream\n{content}\nendstream",
                content.len()
            ));
        }
        objects.push("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>".to_string());

        let mut pdf = String::from("%PDF-1.4\n");
        let mut offsets = Vec::new();
        for (index, body) in objects.iter().enumerate() {
            offsets.push(pdf.len());
            pdf.push_str(&format!("{} 0 obj\n{body}\nendobj\n", index + 1));
        }
        let xref_at = pdf.len();
        pdf.push_str(&format!(
            "xref\n0 {}\n0000000000 65535 f \n",
            objects.len() + 1
        ));
        for offset in offsets {
            pdf.push_str(&format!("{offset:010} 00000 n \n"));
        }
        pdf.push_str(&format!(
            "trailer\n<< /Size {} /Root 1 0 R >>\nstartxref\n{xref_at}\n%%EOF\n",
            objects.len() + 1
        ));
        pdf.into_bytes()
    }

    #[test]
    fn a_pdf_is_recognised_by_its_marker_near_the_start() {
        assert!(is_pdf(b"%PDF-1.7\n%rest"));
        assert!(is_pdf(b"junk before the header %PDF-1.4"));
        assert!(!is_pdf(b"<html>plain text</html>"));
        assert!(!is_pdf(b""));
        let mut late = vec![b' '; 2000];
        late.extend_from_slice(b"%PDF-1.4");
        assert!(!is_pdf(&late));
    }

    #[test]
    fn the_size_refusal_names_the_limit_in_whole_mebibytes() {
        assert_eq!(
            too_large_text(),
            "The PDF is larger than 8 MiB, the most web_fetch reads, so it is not read."
        );
    }

    #[test]
    fn pages_with_text_are_headed_and_blank_pages_are_left_out() {
        let mut pages = Extracted::default();
        pages.add(1, Ok("  First page  \n".into()));
        pages.add(2, Ok("   ".into()));
        pages.add(3, Ok("Third".into()));
        let page = pages.into_page(3).expect("text");
        assert_eq!(page.text, "[Page 1]\nFirst page\n\n[Page 3]\nThird");
        assert!(page.notes.is_empty());
    }

    #[test]
    fn a_failed_page_is_left_out_and_named_in_a_note() {
        let mut pages = Extracted::default();
        pages.add(1, Ok("Kept".into()));
        pages.add(2, Err("font error".into()));
        let page = pages.into_page(2).expect("text");
        assert!(page.text.starts_with("[Page 1]\nKept"));
        assert_eq!(
            page.notes,
            ["Note: 1 page(s) could not be read and are left out."]
        );
    }

    #[test]
    fn a_file_whose_every_page_failed_is_unreadable_with_the_reason() {
        let mut pages = Extracted::default();
        pages.add(1, Err("bad stream.".into()));
        let refusal = pages.into_page(1).expect_err("unreadable");
        assert_eq!(refusal, "The PDF could not be read: bad stream.");
    }

    #[test]
    fn a_file_with_no_pages_read_in_time_is_a_timeout_not_a_scan() {
        let refusal = Extracted::default().into_page(4).expect_err("timed out");
        assert_eq!(refusal, TIMED_OUT);
    }

    #[test]
    fn a_text_with_no_text_is_the_scanned_refusal() {
        let mut pages = Extracted::default();
        pages.add(1, Ok(" \n ".into()));
        assert_eq!(pages.into_page(1).expect_err("no text"), NO_TEXT);
        assert_eq!(
            Extracted::default().into_page(0).expect_err("no pages"),
            NO_TEXT
        );
    }

    #[test]
    fn the_text_is_cut_at_the_character_cap_and_the_cut_is_noted() {
        let mut pages = Extracted::default();
        let long = "w".repeat(PDF_TEXT_MAX_CHARS);
        pages.add(1, Ok(long));
        pages.add(2, Ok("never read".into()));
        assert!(pages.is_full());
        let page = pages.into_page(2).expect("text");
        assert_eq!(page.text.chars().count(), PDF_TEXT_MAX_CHARS);
        assert!(!page.text.contains("never read"));
        assert_eq!(
            page.notes,
            [format!(
                "Note: the text was cut at {PDF_TEXT_MAX_CHARS} characters."
            )]
        );
    }

    #[test]
    fn a_page_count_over_the_cap_is_noted() {
        let mut pages = Extracted::default();
        pages.add(1, Ok("one".into()));
        let page = pages.into_page(PDF_MAX_PAGES + 5).expect("text");
        assert!(page.notes[0].contains(&format!("has {} pages", PDF_MAX_PAGES + 5)));
        assert!(page.notes[1].contains("took too long"));
    }

    #[test]
    fn bytes_that_are_not_a_pdf_are_unreadable() {
        let refusal = extract(b"not a pdf at all", Instant::now() + Duration::from_secs(5))
            .expect_err("garbage");
        assert!(
            refusal.starts_with("The PDF could not be read:"),
            "{refusal}"
        );
    }

    #[test]
    fn a_pdf_with_text_gives_each_page_a_header() {
        let bytes = pdf_with_pages(&["Hello one", "", "Second page"]);
        let page = extract(&bytes, Instant::now() + Duration::from_secs(5)).expect("text");
        assert!(
            page.text.starts_with("[Page 1]\nHello one"),
            "{}",
            page.text
        );
        assert!(page.text.contains("[Page 3]\nSecond page"), "{}", page.text);
        assert!(!page.text.contains("[Page 2]"), "{}", page.text);
    }

    #[test]
    fn a_pdf_with_no_text_on_any_page_is_the_scanned_refusal() {
        let bytes = pdf_with_pages(&["", ""]);
        let refusal = extract(&bytes, Instant::now() + Duration::from_secs(5)).expect_err("scan");
        assert_eq!(refusal, NO_TEXT);
    }

    #[test]
    fn a_pdf_read_past_its_deadline_gives_the_timeout_refusal() {
        let bytes = pdf_with_pages(&["Hello"]);
        let refusal = extract(&bytes, Instant::now()).expect_err("deadline");
        assert_eq!(refusal, TIMED_OUT);
    }

    /// The extraction slot is shared by every test in the process, so the reads run one after another in
    /// this test: damaged files first, then a whole one.
    #[tokio::test]
    async fn damaged_pdfs_give_a_refusal_and_a_whole_one_still_reads() {
        let whole = pdf_with_pages(&["Damaged", "Second"]);
        for cut in (0..whole.len()).step_by(11) {
            let mut bytes = whole[..cut].to_vec();
            bytes.extend_from_slice(b"\x00\xff%%EOF");
            if let Err(refusal) = read_pdf(bytes).await {
                assert!(
                    refusal.starts_with("The PDF") || refusal.starts_with("Another PDF"),
                    "cut {cut}: {refusal}"
                );
            }
        }
        let page = read_pdf(whole).await.expect("whole pdf");
        assert!(page.text.contains("Damaged"), "{}", page.text);
    }
}
