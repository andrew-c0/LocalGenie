//! Server-sent event lines and the cancel-aware wait that the streamed requests share.
//!
//! `SseLines` takes network chunks of any size and yields each complete line. A line is decoded only
//! once its newline has arrived, so a multi-byte character split across chunks decodes intact.

use std::fmt;
use std::sync::atomic::{AtomicBool, Ordering};
use std::time::Duration;

/// Longest line a stream may send before its newline. A stream that never ends a line is refused
/// instead of buffered without limit.
pub(super) const MAX_LINE_BYTES: usize = 8 * 1024 * 1024;

/// How often a waiting request re-checks its cancel flag.
const CANCEL_POLL: Duration = Duration::from_millis(100);

/// A line longer than the cap. Its bytes up to the newline are dropped, so the next line reads normally.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub(super) struct LineTooLong {
    pub(super) max: usize,
}

impl fmt::Display for LineTooLong {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        write!(f, "a stream line is longer than {} bytes", self.max)
    }
}

/// Splits a byte stream into lines. Bytes stay buffered until their newline arrives.
#[derive(Debug)]
pub(super) struct SseLines {
    /// Received bytes. `buf[..start]` has already been returned.
    buf: Vec<u8>,
    start: usize,
    /// Index in `buf` before which no newline has been seen, so each scan covers only new bytes.
    scanned: usize,
    /// Set after a line went over the cap: bytes are dropped until that line's newline.
    discarding: bool,
    max_line: usize,
}

impl Default for SseLines {
    fn default() -> Self {
        Self::new(MAX_LINE_BYTES)
    }
}

impl SseLines {
    pub(super) fn new(max_line: usize) -> Self {
        Self {
            buf: Vec::new(),
            start: 0,
            scanned: 0,
            discarding: false,
            max_line,
        }
    }

    /// Adds the bytes of one network chunk.
    pub(super) fn push(&mut self, mut bytes: &[u8]) {
        if self.discarding {
            let Some(at) = bytes.iter().position(|b| *b == b'\n') else {
                return;
            };
            self.discarding = false;
            bytes = &bytes[at + 1..];
        }
        // Drop the lines already returned, so the buffer holds only the unfinished line.
        if self.start > 0 {
            self.buf.drain(..self.start);
            self.scanned -= self.start;
            self.start = 0;
        }
        self.buf.extend_from_slice(bytes);
    }

    /// Takes the next complete line, without its newline (and a trailing `\r`). `Ok(None)` when no
    /// line is complete yet. A line over the cap is an error; its bytes are dropped.
    pub(super) fn next_line(&mut self) -> Result<Option<String>, LineTooLong> {
        let Some(offset) = self.buf[self.scanned..].iter().position(|b| *b == b'\n') else {
            self.scanned = self.buf.len();
            if self.buf.len() - self.start > self.max_line {
                self.buf.clear();
                self.start = 0;
                self.scanned = 0;
                self.discarding = true;
                return Err(self.too_long());
            }
            return Ok(None);
        };
        let end = self.scanned + offset;
        let mut line = &self.buf[self.start..end];
        self.start = end + 1;
        self.scanned = self.start;
        if line.len() > self.max_line {
            return Err(self.too_long());
        }
        if let Some(stripped) = line.strip_suffix(b"\r") {
            line = stripped;
        }
        Ok(Some(String::from_utf8_lossy(line).into_owned()))
    }

    /// Takes the unfinished last line once the stream has ended. None when there is none, or it is
    /// over the cap.
    pub(super) fn take_unterminated(&mut self) -> Option<String> {
        let rest = (!self.discarding && self.buf.len() - self.start <= self.max_line)
            .then(|| String::from_utf8_lossy(&self.buf[self.start..]).into_owned())
            .filter(|text| !text.is_empty());
        self.buf.clear();
        self.start = 0;
        self.scanned = 0;
        self.discarding = false;
        rest
    }

    fn too_long(&self) -> LineTooLong {
        LineTooLong { max: self.max_line }
    }
}

/// Await `fut`, returning `None` as soon as the cancel flag is set.
pub(super) async fn unless_cancelled<F: std::future::Future>(
    cancel: &AtomicBool,
    fut: F,
) -> Option<F::Output> {
    tokio::pin!(fut);
    loop {
        tokio::select! {
            out = &mut fut => return Some(out),
            _ = tokio::time::sleep(CANCEL_POLL) => {
                if cancel.load(Ordering::SeqCst) {
                    return None;
                }
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    /// Feeds `chunks` in order and collects every line that completes. Over-long lines are skipped.
    fn lines_from_chunks(chunks: &[&[u8]]) -> Vec<String> {
        let mut lines = SseLines::default();
        let mut out = Vec::new();
        for chunk in chunks {
            lines.push(chunk);
            while let Ok(Some(line)) = lines.next_line() {
                out.push(line);
            }
        }
        out
    }

    #[test]
    fn multibyte_characters_split_across_chunks_decode_intact() {
        let text = "data: {\"content\":\"café €\"}\n";
        let bytes = text.as_bytes();
        // Split inside the 2-byte 'é' and inside the 3-byte '€'.
        let first_cut = text.find('é').unwrap_or(0) + 1;
        let second_cut = text.find('€').unwrap_or(0) + 2;
        let lines = lines_from_chunks(&[
            &bytes[..first_cut],
            &bytes[first_cut..second_cut],
            &bytes[second_cut..],
        ]);
        assert_eq!(lines, vec!["data: {\"content\":\"café €\"}".to_string()]);
        assert!(!lines[0].contains('\u{FFFD}'));
    }

    #[test]
    fn unterminated_final_line_is_not_returned_as_a_line() {
        let mut lines = SseLines::default();
        lines.push(b"data: one\ndata: tw");
        lines.push(b"o");
        assert_eq!(lines.next_line(), Ok(Some("data: one".to_string())));
        assert_eq!(lines.next_line(), Ok(None));
        assert_eq!(lines.take_unterminated(), Some("data: two".to_string()));
        assert_eq!(lines.take_unterminated(), None);
    }

    #[test]
    fn crlf_lines_lose_their_carriage_return() {
        let lines = lines_from_chunks(&[b"data: a\r\ndata: b\r".as_slice(), b"\n".as_slice()]);
        assert_eq!(lines, vec!["data: a".to_string(), "data: b".to_string()]);
    }

    #[test]
    fn a_line_split_into_single_bytes_is_found_once_complete() {
        let text = b"data: {\"x\":1}\n";
        let chunks: Vec<&[u8]> = text.chunks(1).collect();
        assert_eq!(
            lines_from_chunks(&chunks),
            vec!["data: {\"x\":1}".to_string()]
        );
    }

    #[test]
    fn several_lines_in_one_chunk_come_out_in_order() {
        let lines = lines_from_chunks(&[b"a\nb\n\nc\n".as_slice()]);
        assert_eq!(lines, vec!["a", "b", "", "c"]);
    }

    #[test]
    fn a_line_that_never_ends_is_refused_at_the_cap() {
        let mut lines = SseLines::new(8);
        lines.push(b"0123456789");
        assert_eq!(lines.next_line(), Err(LineTooLong { max: 8 }));
        // The rest of that line is dropped; the next line reads normally.
        lines.push(b"abc\nok\n");
        assert_eq!(lines.next_line(), Ok(Some("ok".to_string())));
        assert_eq!(lines.next_line(), Ok(None));
    }

    #[test]
    fn a_complete_line_over_the_cap_is_refused_and_the_next_one_reads() {
        let mut lines = SseLines::new(8);
        lines.push(b"0123456789\nok\n");
        assert_eq!(lines.next_line(), Err(LineTooLong { max: 8 }));
        assert_eq!(lines.next_line(), Ok(Some("ok".to_string())));
    }

    #[test]
    fn a_line_exactly_at_the_cap_is_kept() {
        let mut lines = SseLines::new(8);
        lines.push(b"01234567\n");
        assert_eq!(lines.next_line(), Ok(Some("01234567".to_string())));
    }

    #[test]
    fn an_over_long_unterminated_tail_is_not_taken_at_the_end() {
        let mut lines = SseLines::new(4);
        lines.push(b"toolong");
        assert_eq!(lines.take_unterminated(), None);
    }

    #[tokio::test]
    async fn cancel_flag_interrupts_a_pending_wait() {
        let flag = AtomicBool::new(true);
        let out = unless_cancelled(&flag, std::future::pending::<()>()).await;
        assert!(out.is_none());
    }

    #[tokio::test]
    async fn completed_wait_is_returned_when_not_cancelled() {
        let flag = AtomicBool::new(false);
        assert_eq!(unless_cancelled(&flag, async { 3 }).await, Some(3));
    }
}
