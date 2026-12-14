//! The day files of the server output history: `<app data>/logs/YYYY-MM-DD.log`, one file per local
//! day. Each line is `<epoch ms>\t<stream>\t<message>`. This module holds the rules that do not
//! write: day names and validation, the 7-day window, parsing, listing, reading and pruning. The
//! background writer is in `writer.rs`.

use std::fs;
use std::io;
use std::path::{Path, PathBuf};

use chrono::{Days, NaiveDate};

use super::LogLine;

/// Folder under the app data folder that holds the day files.
pub const LOGS_DIR: &str = "logs";
/// Days kept, counting today. Older day files are deleted.
pub const KEEP_DAYS: u64 = 7;
/// Most lines one `get_server_log_day` call returns.
pub const MAX_READ_LINES: usize = 5000;
/// Largest day file the writer fills. The line that would pass it is replaced by a marker line.
pub const MAX_DAY_BYTES: u64 = 5 * 1024 * 1024;

const DAY_FORMAT: &str = "%Y-%m-%d";
const FILE_SUFFIX: &str = ".log";
const INVALID_DAY: &str = "Invalid log day: expected YYYY-MM-DD";

/// Parse a day from the frontend. Only the exact shape `YYYY-MM-DD` with ASCII digits and a real
/// calendar date is accepted, so nothing else (a path, a separator, a suffix) reaches a file name.
pub fn parse_day(text: &str) -> Result<NaiveDate, String> {
    let well_formed = text.len() == 10
        && text.bytes().enumerate().all(|(index, byte)| match index {
            4 | 7 => byte == b'-',
            _ => byte.is_ascii_digit(),
        });
    well_formed
        .then(|| NaiveDate::parse_from_str(text, DAY_FORMAT).ok())
        .flatten()
        .ok_or_else(|| INVALID_DAY.to_string())
}

/// The file name of one day: `YYYY-MM-DD.log`.
pub fn day_file_name(day: NaiveDate) -> String {
    format!("{}{FILE_SUFFIX}", day.format(DAY_FORMAT))
}

/// The day a file name stands for. Any other name (another suffix, a stray file) is not a day file.
pub fn day_of_file_name(name: &str) -> Option<NaiveDate> {
    name.strip_suffix(FILE_SUFFIX)
        .and_then(|stem| parse_day(stem).ok())
}

/// The oldest day kept when `today` is the newest: today and the six days before it.
pub fn oldest_kept_day(today: NaiveDate) -> NaiveDate {
    today
        .checked_sub_days(Days::new(KEEP_DAYS - 1))
        .unwrap_or(NaiveDate::MIN)
}

/// One stored line, without its newline.
pub fn format_line(timestamp: i64, stream: &str, message: &str) -> String {
    format!("{timestamp}\t{stream}\t{message}")
}

/// Parse one stored line. A line that does not have the three parts, or names an unknown stream,
/// is skipped (`None`). The message keeps any tab it contains.
pub fn parse_line(text: &str, seq: u64) -> Option<LogLine> {
    let mut parts = text.splitn(3, '\t');
    let timestamp = parts.next()?.parse::<i64>().ok()?;
    let stream = match parts.next()? {
        "stdout" => "stdout",
        "stderr" => "stderr",
        _ => return None,
    };
    let message = parts.next()?.to_string();
    Some(LogLine {
        seq,
        timestamp,
        stream,
        message,
    })
}

/// Day files in `dir` with their days. Folders, links and other names are not day files.
fn day_files(dir: &Path) -> Vec<(NaiveDate, PathBuf)> {
    let Ok(entries) = fs::read_dir(dir) else {
        return Vec::new();
    };
    entries
        .flatten()
        .filter(|entry| entry.file_type().is_ok_and(|kind| kind.is_file()))
        .filter_map(|entry| {
            let day = day_of_file_name(&entry.file_name().to_string_lossy())?;
            Some((day, entry.path()))
        })
        .collect()
}

/// Days in the window that have stored lines (a day file with content), newest first.
pub fn list_days(dir: &Path, today: NaiveDate) -> Vec<String> {
    let oldest = oldest_kept_day(today);
    let mut days: Vec<NaiveDate> = day_files(dir)
        .into_iter()
        .filter(|(day, path)| *day >= oldest && *day <= today && has_content(path))
        .map(|(day, _)| day)
        .collect();
    days.sort_unstable_by(|a, b| b.cmp(a));
    days.into_iter()
        .map(|day| day.format(DAY_FORMAT).to_string())
        .collect()
}

fn has_content(path: &Path) -> bool {
    fs::metadata(path).is_ok_and(|meta| meta.len() > 0)
}

/// The stored lines of one day, oldest first, at most the newest `MAX_READ_LINES`. A day with no
/// file has no lines. Lines that do not parse are skipped.
pub fn read_day(dir: &Path, day: NaiveDate) -> Result<Vec<LogLine>, String> {
    let path = dir.join(day_file_name(day));
    let bytes = match fs::read(&path) {
        Ok(bytes) => bytes,
        Err(e) if e.kind() == io::ErrorKind::NotFound => return Ok(Vec::new()),
        Err(e) => return Err(format!("could not read the log for {day}: {e}")),
    };
    // Split on `\n` only: a message is one stored line, and `\r` inside it is kept.
    let text = String::from_utf8_lossy(&bytes);
    let lines: Vec<&str> = text.split('\n').filter(|line| !line.is_empty()).collect();
    let first = lines.len().saturating_sub(MAX_READ_LINES);
    Ok(lines[first..]
        .iter()
        .enumerate()
        .filter_map(|(seq, line)| parse_line(line, u64::try_from(seq).unwrap_or(u64::MAX)))
        .collect())
}

/// Delete the day files older than the window. Returns one text per file that could not be deleted.
pub fn prune_outside_window(dir: &Path, today: NaiveDate) -> Vec<String> {
    let oldest = oldest_kept_day(today);
    remove_days(dir, |day| day < oldest)
}

/// Delete every day file and nothing else. Returns one text per file that could not be deleted.
pub fn remove_all_days(dir: &Path) -> Vec<String> {
    remove_days(dir, |_| true)
}

fn remove_days(dir: &Path, doomed: impl Fn(NaiveDate) -> bool) -> Vec<String> {
    day_files(dir)
        .into_iter()
        .filter(|(day, _)| doomed(*day))
        .filter_map(|(_, path)| {
            fs::remove_file(&path)
                .err()
                .map(|e| format!("could not delete {}: {e}", path.display()))
        })
        .collect()
}

/// `Ok` when no failure text was produced, else the texts joined into one error.
pub fn failures_to_result(failures: Vec<String>) -> Result<(), String> {
    if failures.is_empty() {
        Ok(())
    } else {
        Err(failures.join("; "))
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::commands::runtimes::test_support::Scratch;

    fn day(text: &str) -> NaiveDate {
        NaiveDate::parse_from_str(text, DAY_FORMAT).expect("test day")
    }

    fn write_day(dir: &Path, day_text: &str, body: &str) {
        fs::create_dir_all(dir).expect("folder");
        fs::write(dir.join(format!("{day_text}{FILE_SUFFIX}")), body).expect("day file");
    }

    /// One stored line with its newline, as the writer appends it.
    fn one_line(message: &str) -> String {
        format_line(1_700_000_000_000, "stdout", message) + "\n"
    }

    #[test]
    fn accepts_only_the_exact_day_shape() {
        assert_eq!(parse_day("2026-12-14"), Ok(day("2026-12-14")));
        assert_eq!(parse_day("2024-02-29"), Ok(day("2024-02-29")));
        for bad in [
            "",
            "2026-1-4",
            "2026-12-1",
            "2026-02-30",
            "2026-13-01",
            "2026/12/14",
            "2026-12-14.log",
            "2026-12-14\n",
            " 2026-12-14",
            "../2026-12-14",
            "..\\2026-12-14",
            "2026-12-1\u{0664}",
            "\u{0662}026-12-14",
            "20261214xx",
        ] {
            assert_eq!(
                parse_day(bad),
                Err(INVALID_DAY.to_string()),
                "accepted {bad:?}"
            );
        }
    }

    #[test]
    fn a_file_name_is_a_day_file_only_when_it_is_exactly_one() {
        assert_eq!(day_of_file_name("2026-12-14.log"), Some(day("2026-12-14")));
        for name in [
            "2026-12-14.txt",
            "2026-12-14.log.part",
            "notes.log",
            "2026-12-14",
            "x2026-12-14.log",
        ] {
            assert_eq!(day_of_file_name(name), None, "matched {name}");
        }
        assert_eq!(day_file_name(day("2026-03-05")), "2026-03-05.log");
    }

    #[test]
    fn the_window_is_today_and_the_six_days_before() {
        let today = day("2026-12-14");
        assert_eq!(oldest_kept_day(today), day("2026-12-08"));
        assert_eq!(oldest_kept_day(day("2026-01-03")), day("2025-12-28"));
    }

    #[test]
    fn a_line_round_trips_and_keeps_tabs_in_the_message() {
        let text = format_line(1_765_700_000_123, "stderr", "a\tb\tc");
        let line = parse_line(&text, 4).expect("parses");
        assert_eq!(line.seq, 4);
        assert_eq!(line.timestamp, 1_765_700_000_123);
        assert_eq!(line.stream, "stderr");
        assert_eq!(line.message, "a\tb\tc");
    }

    #[test]
    fn malformed_lines_are_skipped() {
        assert!(parse_line("", 0).is_none());
        assert!(parse_line("12\tstdout", 0).is_none());
        assert!(parse_line("abc\tstdout\thi", 0).is_none());
        assert!(parse_line("12\tsystem\thi", 0).is_none());
    }

    #[test]
    fn lists_days_with_lines_inside_the_window_newest_first() {
        let root = Scratch::new("logs-list");
        let dir = root.path().join("logs");
        let today = day("2026-12-14");
        write_day(&dir, "2026-12-14", &one_line("today"));
        write_day(&dir, "2026-12-10", &one_line("four days ago"));
        write_day(&dir, "2026-12-08", &one_line("oldest kept"));
        write_day(&dir, "2026-12-07", &one_line("too old"));
        write_day(&dir, "2026-12-12", "");
        write_day(&dir, "2026-12-15", &one_line("tomorrow"));
        fs::write(dir.join("2026-12-13.txt"), one_line("other")).expect("other file");
        fs::write(dir.join("notes.txt"), one_line("other")).expect("other file");
        assert_eq!(
            list_days(&dir, today),
            ["2026-12-14", "2026-12-10", "2026-12-08"]
        );
    }

    #[test]
    fn listing_a_missing_folder_gives_no_days() {
        let root = Scratch::new("logs-missing");
        assert!(list_days(&root.path().join("nope"), day("2026-12-14")).is_empty());
    }

    #[test]
    fn reads_one_day_oldest_first_and_skips_bad_lines() {
        let root = Scratch::new("logs-read");
        let dir = root.path().join("logs");
        let body = format!(
            "{}{}{}",
            one_line("first"),
            "garbage line\n",
            format_line(9, "stderr", "second") + "\n"
        );
        write_day(&dir, "2026-12-14", &body);
        let lines = read_day(&dir, day("2026-12-14")).expect("reads");
        let messages: Vec<&str> = lines.iter().map(|l| l.message.as_str()).collect();
        assert_eq!(messages, ["first", "second"]);
        assert_eq!(lines[1].stream, "stderr");
        assert_eq!(lines[1].timestamp, 9);
    }

    #[test]
    fn a_day_without_a_file_has_no_lines() {
        let root = Scratch::new("logs-absent");
        let lines = read_day(&root.path().join("logs"), day("2026-12-14")).expect("reads");
        assert!(lines.is_empty());
    }

    #[test]
    fn a_day_returns_only_its_newest_lines() {
        let root = Scratch::new("logs-cap-read");
        let dir = root.path().join("logs");
        let body: String = (0..MAX_READ_LINES + 5)
            .map(|i| one_line(&format!("line {i}")))
            .collect();
        write_day(&dir, "2026-12-14", &body);
        let lines = read_day(&dir, day("2026-12-14")).expect("reads");
        assert_eq!(lines.len(), MAX_READ_LINES);
        assert_eq!(lines[0].message, "line 5");
        assert_eq!(lines[0].seq, 0);
        assert_eq!(
            lines.last().map(|l| l.message.as_str()),
            Some(format!("line {}", MAX_READ_LINES + 4).as_str())
        );
    }

    #[test]
    fn prune_deletes_only_day_files_older_than_the_window() {
        let root = Scratch::new("logs-prune");
        let dir = root.path().join("logs");
        for name in ["2026-12-06", "2026-12-07", "2026-12-08", "2026-12-14"] {
            write_day(&dir, name, &one_line("x"));
        }
        fs::write(dir.join("keep.txt"), "x").expect("other file");
        assert!(prune_outside_window(&dir, day("2026-12-14")).is_empty());
        let mut left: Vec<String> = fs::read_dir(&dir)
            .expect("list")
            .flatten()
            .map(|e| e.file_name().to_string_lossy().into_owned())
            .collect();
        left.sort();
        assert_eq!(left, ["2026-12-08.log", "2026-12-14.log", "keep.txt"]);
    }

    #[test]
    fn remove_all_deletes_every_day_file_and_keeps_other_files() {
        let root = Scratch::new("logs-remove-all");
        let dir = root.path().join("logs");
        write_day(&dir, "2026-12-14", &one_line("x"));
        write_day(&dir, "2026-12-13", &one_line("y"));
        fs::write(dir.join("keep.txt"), "x").expect("other file");
        assert!(remove_all_days(&dir).is_empty());
        assert!(list_days(&dir, day("2026-12-14")).is_empty());
        assert!(dir.join("keep.txt").exists());
    }
}
