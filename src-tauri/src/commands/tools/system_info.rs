//! The `system_info` tool: the current local date and time, the time zone, and facts about this
//! computer. Everything is read when the tool is called. Only the chipset is remembered, once the
//! GenieX CLI has named it, because it does not change while the app runs.

use super::ToolOutput;
use crate::commands::cli;
use crate::commands::constants::CLI_PROBE_TIMEOUT_SECS;
use crate::commands::system::{get_platform_info, read_system_memory};
use chrono::{DateTime, Local, TimeZone};
use std::fmt::Display;
use tokio::sync::OnceCell;

const BYTES_PER_GB: f64 = 1_073_741_824.0;

/// The chipset name the GenieX CLI reported. Only a successful, non-empty read is stored.
static CHIPSET: OnceCell<String> = OnceCell::const_new();

/// Facts about this computer that the report states, read before the report is formatted.
#[derive(Debug, Clone, PartialEq, Eq)]
struct Machine {
    /// Operating system with its version, or the OS family when no version is known.
    os: String,
    arch: String,
    /// `None` when the GenieX CLI is missing or did not name a chipset.
    chipset: Option<String>,
    total_bytes: u64,
    available_bytes: u64,
}

/// Run the tool: the report of the date, the time, the computer and its memory.
pub(super) async fn run() -> Result<ToolOutput, String> {
    let now = Local::now();
    let zone = iana_time_zone::get_timezone().ok();
    let machine = read_machine().await?;
    Ok(ToolOutput {
        content: format_report(&now, zone.as_deref(), &machine),
        truncated: false,
        attachment: None,
    })
}

/// Read the host facts. The chipset probe may wait for the CLI, so it runs next to the others.
async fn read_machine() -> Result<Machine, String> {
    let (platform, memory, chipset) =
        tokio::join!(get_platform_info(), read_system_memory(), chipset());
    let platform = platform?;
    let memory = memory?;
    let os = if platform.os_version.is_empty() {
        platform.os
    } else {
        platform.os_version
    };
    Ok(Machine {
        os,
        arch: platform.arch,
        chipset,
        total_bytes: memory.total_bytes,
        available_bytes: memory.available_bytes,
    })
}

/// The chipset from the GenieX CLI, or `None` when it cannot be read. A failed read is not cached,
/// so a later call asks the CLI again.
pub(crate) async fn chipset() -> Option<String> {
    CHIPSET.get_or_try_init(read_chipset).await.ok().cloned()
}

/// `geniex config get chipset`, best-effort: skipped when the platform or the CLI is missing.
async fn read_chipset() -> Result<String, String> {
    if !cli::platform_supported() || !cli::cli_installed() {
        return Err("The GenieX CLI is not available".into());
    }
    let value = cli::run_config(
        &["config", "get", "chipset"],
        CLI_PROBE_TIMEOUT_SECS,
        "geniex config get chipset",
    )
    .await?;
    if value.is_empty() {
        Err("No chipset is set".into())
    } else {
        Ok(value)
    }
}

/// The whole report as plain text, one fact per line. The chipset line is left out when unknown.
fn format_report<Tz>(now: &DateTime<Tz>, zone: Option<&str>, machine: &Machine) -> String
where
    Tz: TimeZone,
    Tz::Offset: Display,
{
    let mut lines = vec![
        format!("Date: {}", date_text(now)),
        format!("Time: {}", time_text(now, zone)),
        format!("Operating system: {} ({})", machine.os, machine.arch),
    ];
    if let Some(chipset) = &machine.chipset {
        lines.push(format!("Chipset: {chipset}"));
    }
    lines.push(format!(
        "Memory: {:.1} GB total, {:.1} GB free",
        gigabytes(machine.total_bytes),
        gigabytes(machine.available_bytes)
    ));
    lines.join("\n")
}

/// The date as a long English date, for example "Friday, 4 December 2026".
fn date_text<Tz>(now: &DateTime<Tz>) -> String
where
    Tz: TimeZone,
    Tz::Offset: Display,
{
    now.format("%A, %-d %B %Y").to_string()
}

/// The local time with the zone, for example "14:05 (Europe/Bucharest, UTC+02:00)". Without a zone
/// name only the offset is shown.
fn time_text<Tz>(now: &DateTime<Tz>, zone: Option<&str>) -> String
where
    Tz: TimeZone,
    Tz::Offset: Display,
{
    let clock = now.format("%H:%M");
    let offset = now.format("%:z");
    match zone {
        Some(name) => format!("{clock} ({name}, UTC{offset})"),
        None => format!("{clock} (UTC{offset})"),
    }
}

fn gigabytes(bytes: u64) -> f64 {
    bytes as f64 / BYTES_PER_GB
}

#[cfg(test)]
mod tests {
    use super::*;
    use chrono::FixedOffset;

    /// A fixed local time at 14:05 on 4 December 2026, two hours east of UTC.
    fn fixed_now() -> DateTime<FixedOffset> {
        FixedOffset::east_opt(2 * 3600)
            .expect("offset")
            .with_ymd_and_hms(2026, 12, 4, 14, 5, 0)
            .single()
            .expect("time")
    }

    fn machine(chipset: Option<&str>) -> Machine {
        Machine {
            os: "Windows 11 Pro 10.0.26320".into(),
            arch: "aarch64".into(),
            chipset: chipset.map(str::to_string),
            total_bytes: 34_000_000_000,
            available_bytes: 13_200_000_000,
        }
    }

    #[test]
    fn date_is_a_long_english_date() {
        assert_eq!(date_text(&fixed_now()), "Friday, 4 December 2026");
    }

    #[test]
    fn time_names_the_zone_and_the_offset() {
        assert_eq!(
            time_text(&fixed_now(), Some("Europe/Bucharest")),
            "14:05 (Europe/Bucharest, UTC+02:00)"
        );
    }

    #[test]
    fn time_without_a_zone_name_shows_only_the_offset() {
        assert_eq!(time_text(&fixed_now(), None), "14:05 (UTC+02:00)");
        let west = FixedOffset::west_opt(5 * 3600)
            .expect("offset")
            .with_ymd_and_hms(2026, 12, 4, 7, 30, 0)
            .single()
            .expect("time");
        assert_eq!(time_text(&west, None), "07:30 (UTC-05:00)");
    }

    #[test]
    fn report_has_the_lines_in_order_and_omits_an_unknown_chipset() {
        let report = format_report(&fixed_now(), Some("Europe/Bucharest"), &machine(None));
        assert_eq!(
            report,
            "Date: Friday, 4 December 2026\n\
             Time: 14:05 (Europe/Bucharest, UTC+02:00)\n\
             Operating system: Windows 11 Pro 10.0.26320 (aarch64)\n\
             Memory: 31.7 GB total, 12.3 GB free"
        );
        assert!(!report.contains("Chipset"));
    }

    #[test]
    fn report_has_the_chipset_line_when_known() {
        let report = format_report(
            &fixed_now(),
            Some("Europe/Bucharest"),
            &machine(Some("Snapdragon X Elite")),
        );
        assert!(report.contains("\nChipset: Snapdragon X Elite\n"));
    }

    #[tokio::test]
    async fn run_reports_the_date_time_system_and_memory() {
        let output = run().await.expect("system_info");
        assert!(!output.truncated);
        assert!(output.attachment.is_none());
        for label in ["Date: ", "Time: ", "Operating system: ", "Memory: "] {
            assert!(
                output.content.contains(label),
                "{label}: {}",
                output.content
            );
        }
    }
}
