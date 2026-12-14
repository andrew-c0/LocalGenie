//! Writes each server output line to its day file on one background thread. `LogStore::submit` only
//! queues the line (`try_send`), so neither the async runtime nor the server pipe waits for the disk.
//! A line that cannot be queued, or cannot be written, is missing from the history; the live view
//! still gets it. Nothing here panics, and a disk error is noted once, not once per line.

use std::fs::{self, File, OpenOptions};
use std::io::{self, Write};
use std::path::{Path, PathBuf};
use std::sync::mpsc::{self, Receiver, RecvTimeoutError, SyncSender};
use std::time::Duration;

use chrono::{DateTime, Local, NaiveDate, Utc};

use super::history::{self, MAX_DAY_BYTES};
use super::LogLine;

/// Lines waiting for the writer. A full queue drops the file copy of a line, never the live view.
const QUEUE_CAPACITY: usize = 4096;
/// How often the writer checks the date when no line arrives, so the rollover at midnight prunes.
const TICK: Duration = Duration::from_secs(60);
/// Written once, as the last line of a day that reached the cap.
const CAP_MARKER: &str =
    "Daily log limit reached (5 MB). Later output today is not saved to the log history.";

/// Work for the writer thread. Both kinds go through one queue, so a clear runs after every line
/// queued before it.
enum Job {
    Line {
        timestamp: i64,
        stream: &'static str,
        message: String,
    },
    Clear(SyncSender<Result<(), String>>),
}

/// The handle the app keeps for the history: the folder, and the queue to the writer thread.
/// `queue` is `None` when the thread could not start; the folder is still read and cleared.
pub struct LogStore {
    dir: PathBuf,
    queue: Option<SyncSender<Job>>,
}

impl LogStore {
    /// Start the writer thread for the folder `dir`.
    pub fn start(dir: PathBuf) -> Self {
        let (queue, jobs) = mpsc::sync_channel(QUEUE_CAPACITY);
        let thread_dir = dir.clone();
        let spawned = std::thread::Builder::new()
            .name("server-log-writer".into())
            .spawn(move || run(thread_dir, jobs));
        let queue = match spawned {
            Ok(_) => Some(queue),
            Err(e) => {
                note(&format!("the log writer did not start: {e}"));
                None
            }
        };
        Self { dir, queue }
    }

    /// The folder that holds the day files.
    pub fn dir(&self) -> &Path {
        &self.dir
    }

    /// Queue one line for its day file. Never waits.
    pub fn submit(&self, line: &LogLine) {
        let Some(queue) = &self.queue else {
            return;
        };
        let job = Job::Line {
            timestamp: line.timestamp,
            stream: line.stream,
            message: line.message.clone(),
        };
        // A full or closed queue drops this line from the file only.
        let _ = queue.try_send(job);
    }

    /// Delete every stored day. Waits until the writer has written the lines queued before this
    /// call and closed its file. Call it off the async runtime.
    pub fn clear(&self) -> Result<(), String> {
        let Some(queue) = &self.queue else {
            return history::failures_to_result(history::remove_all_days(&self.dir));
        };
        let (reply, answer) = mpsc::sync_channel(1);
        queue
            .send(Job::Clear(reply))
            .map_err(|_| "The log writer has stopped.".to_string())?;
        answer
            .recv()
            .map_err(|_| "The log writer has stopped.".to_string())?
    }
}

/// The writer thread: prune at start, then handle each job and check the date between jobs.
fn run(dir: PathBuf, jobs: Receiver<Job>) {
    let mut writer = DayWriter::new(dir, MAX_DAY_BYTES);
    loop {
        writer.prune_if_new_day(Local::now().date_naive());
        match jobs.recv_timeout(TICK) {
            Ok(Job::Line {
                timestamp,
                stream,
                message,
            }) => writer.append(timestamp, stream, &message),
            Ok(Job::Clear(reply)) => {
                let _ = reply.send(writer.clear());
            }
            Err(RecvTimeoutError::Timeout) => {}
            Err(RecvTimeoutError::Disconnected) => return,
        }
    }
}

/// Writes lines to the day files of one folder. `cap` is the most bytes one day file may hold.
struct DayWriter {
    dir: PathBuf,
    cap: u64,
    open: Option<OpenDay>,
    /// The day the folder was last pruned on, so pruning runs once per day.
    pruned_on: Option<NaiveDate>,
    /// True after a write failed, until a write succeeds. Keeps one failure from becoming one
    /// note per line.
    failing: bool,
}

impl DayWriter {
    fn new(dir: PathBuf, cap: u64) -> Self {
        Self {
            dir,
            cap,
            open: None,
            pruned_on: None,
            failing: false,
        }
    }

    /// Delete the day files outside the window, once for each new day.
    fn prune_if_new_day(&mut self, today: NaiveDate) {
        if self.pruned_on == Some(today) {
            return;
        }
        self.pruned_on = Some(today);
        for failure in history::prune_outside_window(&self.dir, today) {
            note(&format!("could not prune the log history: {failure}"));
        }
    }

    /// Append one line to the day file of its local date. A failure is noted once and the line is
    /// lost; the next line opens the file again.
    fn append(&mut self, timestamp: i64, stream: &str, message: &str) {
        match self.try_append(timestamp, stream, message) {
            Ok(()) => self.failing = false,
            Err(e) => {
                self.open = None;
                if !self.failing {
                    note(&format!("could not save a log line: {e}"));
                }
                self.failing = true;
            }
        }
    }

    fn try_append(&mut self, timestamp: i64, stream: &str, message: &str) -> io::Result<()> {
        let day = local_day(timestamp);
        let mut open = match self.open.take() {
            Some(open) if open.day == day => open,
            _ => OpenDay::open(&self.dir, day, self.cap)?,
        };
        open.write(timestamp, stream, message)?;
        self.open = Some(open);
        Ok(())
    }

    /// Close the open file, then delete every day file.
    fn clear(&mut self) -> Result<(), String> {
        self.open = None;
        history::failures_to_result(history::remove_all_days(&self.dir))
    }
}

/// One day's file, open for appending.
struct OpenDay {
    day: NaiveDate,
    file: File,
    bytes: u64,
    cap: u64,
    /// Set once the cap marker is written. Later lines of the day are not stored.
    capped: bool,
}

impl OpenDay {
    fn open(dir: &Path, day: NaiveDate, cap: u64) -> io::Result<Self> {
        fs::create_dir_all(dir)?;
        let file = OpenOptions::new()
            .create(true)
            .append(true)
            .open(dir.join(history::day_file_name(day)))?;
        let bytes = file.metadata()?.len();
        Ok(Self {
            day,
            file,
            bytes,
            cap,
            capped: bytes >= cap,
        })
    }

    /// Append one line. The line that would pass the cap is replaced by the cap marker, and after
    /// the marker nothing else is written to this day.
    fn write(&mut self, timestamp: i64, stream: &str, message: &str) -> io::Result<()> {
        if self.capped {
            return Ok(());
        }
        let line = history::format_line(timestamp, stream, message);
        // The line and its newline must fit under the cap.
        let needed = stored_bytes(&line).saturating_add(1);
        if self.bytes.saturating_add(needed) > self.cap {
            self.capped = true;
            return self.write_text(&history::format_line(timestamp, "stdout", CAP_MARKER));
        }
        self.write_text(&line)
    }

    /// Write one line and its newline, and count the bytes.
    fn write_text(&mut self, line: &str) -> io::Result<()> {
        let text = format!("{line}\n");
        self.file.write_all(text.as_bytes())?;
        self.bytes = self.bytes.saturating_add(stored_bytes(&text));
        Ok(())
    }
}

/// The size of `text` in bytes, as the file counts it.
fn stored_bytes(text: &str) -> u64 {
    u64::try_from(text.len()).unwrap_or(u64::MAX)
}

/// The local calendar day of an epoch-millisecond timestamp. Today's day when the timestamp is out
/// of range.
fn local_day(timestamp: i64) -> NaiveDate {
    DateTime::<Utc>::from_timestamp_millis(timestamp).map_or_else(
        || Local::now().date_naive(),
        |utc| utc.with_timezone(&Local).date_naive(),
    )
}

/// Tell the developer console about a problem. Ignores a closed stderr, so it cannot panic.
fn note(message: &str) {
    let _ = writeln!(io::stderr(), "[logs] {message}");
}

#[cfg(test)]
mod tests {
    use chrono::{Datelike, TimeZone};

    use super::*;
    use crate::commands::runtimes::test_support::Scratch;

    const BIG_CAP: u64 = 1024 * 1024;

    fn day(text: &str) -> NaiveDate {
        NaiveDate::parse_from_str(text, "%Y-%m-%d").expect("test day")
    }

    /// Epoch milliseconds of noon local time on `text` (YYYY-MM-DD).
    fn noon(text: &str) -> i64 {
        let date = day(text);
        Local
            .with_ymd_and_hms(date.year(), date.month(), date.day(), 12, 0, 0)
            .single()
            .expect("local noon")
            .timestamp_millis()
    }

    fn touch(dir: &Path, name: &str) {
        fs::create_dir_all(dir).expect("folder");
        fs::write(dir.join(name), "2026\tstdout\told\n").expect("day file");
    }

    fn file_names(dir: &Path) -> Vec<String> {
        let mut names: Vec<String> = fs::read_dir(dir)
            .map(|entries| {
                entries
                    .flatten()
                    .map(|e| e.file_name().to_string_lossy().into_owned())
                    .collect()
            })
            .unwrap_or_default();
        names.sort();
        names
    }

    #[test]
    fn a_line_goes_to_the_file_of_its_local_day_with_its_stream() {
        let root = Scratch::new("logs-writer-day");
        let dir = root.path().join("logs");
        let mut writer = DayWriter::new(dir.clone(), BIG_CAP);
        writer.append(noon("2026-12-14"), "stderr", "hello\tthere");
        let text = fs::read_to_string(dir.join("2026-12-14.log")).expect("day file");
        assert_eq!(
            text,
            format!("{}\tstderr\thello\tthere\n", noon("2026-12-14"))
        );
    }

    #[test]
    fn prune_runs_once_per_day_and_removes_files_outside_the_window() {
        let root = Scratch::new("logs-writer-prune");
        let dir = root.path().join("logs");
        touch(&dir, "2026-12-01.log");
        touch(&dir, "2026-12-08.log");
        let mut writer = DayWriter::new(dir.clone(), BIG_CAP);

        writer.prune_if_new_day(day("2026-12-14"));
        assert_eq!(file_names(&dir), ["2026-12-08.log"]);

        // A file that appears later the same day is left alone until the day changes.
        touch(&dir, "2026-12-05.log");
        writer.prune_if_new_day(day("2026-12-14"));
        assert_eq!(file_names(&dir), ["2026-12-05.log", "2026-12-08.log"]);

        writer.prune_if_new_day(day("2026-12-15"));
        assert!(file_names(&dir).is_empty());
    }

    #[test]
    fn a_day_stops_at_the_cap_with_one_marker_line() {
        let root = Scratch::new("logs-writer-cap");
        let dir = root.path().join("logs");
        let cap = 300;
        let mut writer = DayWriter::new(dir.clone(), cap);
        let ts = noon("2026-12-14");
        for i in 0..20 {
            writer.append(ts, "stdout", &format!("output line {i:02}"));
        }
        let path = dir.join("2026-12-14.log");
        let text = fs::read_to_string(&path).expect("day file");
        let lines: Vec<&str> = text.lines().collect();
        let marker_count = lines.iter().filter(|l| l.ends_with(CAP_MARKER)).count();
        assert_eq!(marker_count, 1);
        assert!(lines.last().is_some_and(|l| l.ends_with(CAP_MARKER)));
        assert!(stored_bytes(&text) <= cap + stored_bytes(CAP_MARKER) + 64);

        let size = fs::metadata(&path).expect("size").len();
        writer.append(ts, "stdout", "after the cap");
        assert_eq!(fs::metadata(&path).expect("size").len(), size);
    }

    #[test]
    fn a_reopened_capped_day_stays_capped() {
        let root = Scratch::new("logs-writer-reopen");
        let dir = root.path().join("logs");
        let ts = noon("2026-12-14");
        let cap = 100;
        let mut first = DayWriter::new(dir.clone(), cap);
        first.append(ts, "stdout", "a line that fills the day file up");
        first.append(ts, "stdout", "a second line that hits the cap");
        let size = fs::metadata(dir.join("2026-12-14.log"))
            .expect("size")
            .len();
        assert!(size > cap, "the day reached the cap");

        let mut second = DayWriter::new(dir.clone(), cap);
        second.append(ts, "stderr", "after a restart");
        assert_eq!(
            fs::metadata(dir.join("2026-12-14.log"))
                .expect("size")
                .len(),
            size
        );
    }

    #[test]
    fn clear_deletes_every_day_and_the_next_line_starts_a_new_file() {
        let root = Scratch::new("logs-writer-clear");
        let dir = root.path().join("logs");
        let mut writer = DayWriter::new(dir.clone(), BIG_CAP);
        writer.append(noon("2026-12-14"), "stdout", "before");
        touch(&dir, "2026-12-10.log");
        assert!(writer.clear().is_ok());
        assert!(file_names(&dir).is_empty());

        writer.append(noon("2026-12-14"), "stdout", "after");
        let text = fs::read_to_string(dir.join("2026-12-14.log")).expect("new file");
        assert!(text.ends_with("\tstdout\tafter\n"));
        assert!(!text.contains("before"));
    }

    #[test]
    fn a_write_error_is_reported_and_writing_resumes_when_the_folder_is_back() {
        let root = Scratch::new("logs-writer-error");
        // A file where the folder should be: creating the folder fails.
        let dir = root.path().join("logs");
        fs::write(&dir, "not a folder").expect("blocker");
        let mut writer = DayWriter::new(dir.clone(), BIG_CAP);
        writer.append(noon("2026-12-14"), "stdout", "lost");
        assert!(writer.failing);
        assert!(writer.open.is_none());

        fs::remove_file(&dir).expect("remove blocker");
        writer.append(noon("2026-12-14"), "stdout", "kept");
        assert!(!writer.failing);
        let text = fs::read_to_string(dir.join("2026-12-14.log")).expect("day file");
        assert_eq!(text.lines().count(), 1);
        assert!(text.ends_with("\tstdout\tkept\n"));
    }

    #[test]
    fn the_store_writes_queued_lines_and_clear_removes_them() {
        let root = Scratch::new("logs-store");
        let dir = root.path().join("logs");
        let store = LogStore::start(dir.clone());
        let line = LogLine {
            seq: 0,
            timestamp: noon("2026-12-14"),
            stream: "stdout",
            message: "queued".to_string(),
        };
        store.submit(&line);
        assert_eq!(store.dir(), dir.as_path());
        // The clear is queued behind the line, so the line is written and then deleted.
        assert!(store.clear().is_ok());
        assert!(file_names(&dir).is_empty());

        store.submit(&line);
        assert!(store.clear().is_ok());
        assert!(file_names(&dir).is_empty());
    }

    #[test]
    fn clear_without_a_writer_still_deletes_the_days() {
        let root = Scratch::new("logs-store-no-writer");
        let dir = root.path().join("logs");
        touch(&dir, "2026-12-14.log");
        let store = LogStore {
            dir: dir.clone(),
            queue: None,
        };
        assert!(store.clear().is_ok());
        assert!(file_names(&dir).is_empty());
    }
}
