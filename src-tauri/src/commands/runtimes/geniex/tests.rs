use super::super::test_support::Scratch;
use super::install::*;
use super::setup_files::*;
use super::uninstall::*;
use crate::commands::cli::find_local_binary_in;
use crate::commands::runtimes::release::ReleaseAsset;
use std::fs;
use std::path::Path;
use std::time::Duration;

#[test]
fn finds_arm64_installer_asset() {
    let asset = |name: &str, url: &str| ReleaseAsset {
        name: name.into(),
        download_url: url.into(),
        sha256: None,
    };
    let assets = [
        asset("geniex-cli-setup-windows-x64-v0.5.0.exe", "x64"),
        asset("geniex-cli-setup-windows-arm64-v0.5.0.exe", "arm"),
    ];
    let found = find_arm64_installer(&assets).expect("installer found");
    assert_eq!(found.download_url, "arm");
    assert_eq!(found.name, "geniex-cli-setup-windows-arm64-v0.5.0.exe");
}

#[test]
fn setup_programs_run_fully_silent_without_a_reboot() {
    assert_eq!(
        SILENT_SETUP_ARGS,
        ["/VERYSILENT", "/SUPPRESSMSGBOXES", "/NORESTART"].as_slice()
    );
}

#[test]
fn the_install_log_is_in_the_data_folder_beside_the_setup_program() {
    let data = Path::new("data-folder");
    assert_eq!(install_log_path(data), data.join("geniex-cli-install.log"));
}

#[test]
fn the_log_argument_is_quoted_and_its_backslashes_are_kept_as_written() {
    let log = Path::new(r"C:\Data Folder\geniex-cli-install.log");
    assert_eq!(
        installer_log_argument(log),
        r#"/LOG="C:\Data Folder\geniex-cli-install.log""#
    );
}

#[test]
fn the_log_argument_is_a_single_piece_with_no_escaped_quotes() {
    let log = Path::new(r"C:\Users\me\AppData\LocalState\geniex-cli-install.log");
    let piece = installer_log_argument(log);
    assert!(piece.starts_with("/LOG=\"") && piece.ends_with('"'));
    assert!(!piece.contains("\\\""), "no Rust-style escaped quote");
}

#[test]
fn exit_codes_show_decimal_and_hex() {
    assert_eq!(exit_code_text(Some(1)), "exit code 1 (0x00000001)");
    assert_eq!(
        exit_code_text(Some(-1_073_741_819)),
        "exit code -1073741819 (0xC0000005)"
    );
    assert_eq!(exit_code_text(None), "no exit code");
}

#[test]
fn a_setup_that_exits_early_names_the_code_and_the_log_state() {
    let log = Path::new("data-folder").join("geniex-cli-install.log");
    let page = "https://example.invalid/release";
    let with_log = setup_exited_message(Some(5), &log, true, page);
    assert!(with_log.contains("exit code 5 (0x00000005)"), "{with_log}");
    assert!(with_log.contains(&log.display().to_string()), "{with_log}");
    assert!(with_log.contains("the log file exists"), "{with_log}");
    assert!(with_log.contains(page), "{with_log}");

    let without_log = setup_exited_message(Some(5), &log, false, page);
    assert!(without_log.contains("does not exist"), "{without_log}");
}

#[test]
fn a_timeout_says_whether_the_setup_was_gone_or_still_running() {
    let log = Path::new("data-folder").join("geniex-cli-install.log");
    let page = "https://example.invalid/release";
    let running = install_timeout_message("was still running", &log, false, page);
    assert!(running.contains("was still running"), "{running}");
    assert!(running.contains("does not exist"), "{running}");
    assert!(running.starts_with("The install did not complete within 5 minutes"));

    let gone = install_timeout_message(
        &format!("had already exited with {}", exit_code_text(Some(0))),
        &log,
        true,
        page,
    );
    assert!(gone.contains("exit code 0 (0x00000000)"), "{gone}");
    assert!(gone.contains("the log file exists"), "{gone}");
}

/// Run a future to completion on a fresh current-thread runtime.
fn block_on<F: std::future::Future>(future: F) -> F::Output {
    tokio::runtime::Builder::new_current_thread()
        .enable_all()
        .build()
        .expect("runtime")
        .block_on(future)
}

#[cfg(windows)]
fn lock_file(path: &Path) -> fs::File {
    use std::os::windows::fs::OpenOptionsExt;
    // Share mode 0 refuses deletion while the handle is open, as for a running program.
    fs::OpenOptions::new()
        .read(true)
        .share_mode(0)
        .open(path)
        .expect("lock the file")
}

#[cfg(windows)]
fn make_file_link(target: &Path, link: &Path) -> bool {
    std::os::windows::fs::symlink_file(target, link).is_ok()
}

#[cfg(unix)]
fn make_file_link(target: &Path, link: &Path) -> bool {
    std::os::unix::fs::symlink(target, link).is_ok()
}

#[test]
fn after_an_install_the_new_setup_its_partial_and_older_setups_are_removed() {
    let root = Scratch::new("setup-cleanup");
    let setup = root.touch("geniex-cli-setup-windows-arm64-v0.5.0.exe");
    let partial = root.touch("geniex-cli-setup-windows-arm64-v0.5.0.exe.part");
    let older = root.touch("geniex-cli-setup-windows-arm64-v0.4.0.exe");
    let other = root.touch("other.exe");
    block_on(remove_setup_files(root.path(), &setup));
    assert!(!setup.exists(), "the new setup file is removed");
    assert!(!partial.exists(), "its partial file is removed");
    assert!(!older.exists(), "an older setup file is swept");
    assert!(other.exists(), "other downloads are left alone");
}

#[test]
fn sweep_matches_only_the_setup_names() {
    let root = Scratch::new("sweep-names");
    let swept = [
        root.touch("geniex-cli-setup-x.exe"),
        root.touch("geniex-cli-setup-x.exe.part"),
    ];
    let kept = [
        root.touch("other.exe"),
        root.touch("geniex-cli-setup-x.txt"),
        root.touch("geniex-cli-setup-x.exe.bak"),
        root.touch("xgeniex-cli-setup-x.exe"),
        root.touch("geniex-cli-setup-x.exe.part.txt"),
    ];
    let report = sweep_setup_files(root.path(), None, SetupLeftovers::WithPartials);
    assert!(report.failed.is_empty());
    assert_eq!(report.removed.len(), swept.len());
    assert!(swept.iter().all(|path| !path.exists()));
    assert!(kept.iter().all(|path| path.exists()));
}

#[test]
fn finished_mode_keeps_partial_downloads() {
    let root = Scratch::new("sweep-finished");
    let exe = root.touch("geniex-cli-setup-x.exe");
    let partial = root.touch("geniex-cli-setup-x.exe.part");
    let report = sweep_setup_files(root.path(), None, SetupLeftovers::Finished);
    assert!(!exe.exists());
    assert!(partial.exists(), "a partial download is kept for a resume");
    assert_eq!(report.removed, [exe]);
}

#[test]
fn the_kept_file_is_never_swept() {
    let root = Scratch::new("sweep-keep");
    let keep = root.touch("geniex-cli-setup-new.exe");
    let old = root.touch("geniex-cli-setup-old.exe");
    let report = sweep_setup_files(root.path(), Some(&keep), SetupLeftovers::WithPartials);
    assert!(keep.exists());
    assert!(!old.exists());
    assert_eq!(report.removed, [old]);
}

#[test]
fn subfolders_and_links_with_setup_names_are_left_alone() {
    let root = Scratch::new("sweep-subfolders");
    let folder_file = root.touch("geniex-cli-setup-dir.exe/inside.txt");
    let nested = root.touch("nested/geniex-cli-setup-n.exe");
    let target = root.touch("target.bin");
    let link = root.path().join("geniex-cli-setup-link.exe");
    let link_made = make_file_link(&target, &link);
    let report = sweep_setup_files(root.path(), None, SetupLeftovers::WithPartials);
    assert!(report.removed.is_empty() && report.failed.is_empty());
    assert!(folder_file.exists(), "a folder with a setup name is kept");
    assert!(nested.exists(), "the sweep is not recursive");
    assert!(target.exists());
    if link_made {
        assert!(
            link.symlink_metadata().is_ok(),
            "a link is not followed or removed"
        );
    }
}

#[cfg(windows)]
#[test]
fn a_locked_setup_is_reported_and_left_in_place() {
    let root = Scratch::new("sweep-locked");
    let locked = root.touch("geniex-cli-setup-locked.exe");
    let lock = lock_file(&locked);
    let report = sweep_setup_files(root.path(), None, SetupLeftovers::WithPartials);
    assert_eq!(report.failed.len(), 1);
    assert!(locked.exists());
    drop(lock);
}

#[test]
fn retry_treats_a_missing_file_as_removed() {
    let root = Scratch::new("retry-missing");
    let missing = root.path().join("geniex-cli-setup-gone.exe");
    assert!(block_on(remove_file_with_retries(&missing, 3, Duration::ZERO)).is_ok());
}

#[test]
fn retry_gives_up_after_its_attempts() {
    let root = Scratch::new("retry-give-up");
    // A folder cannot be deleted as a file, so every attempt fails.
    let stuck = root.path().join("geniex-cli-setup-stuck.exe");
    fs::create_dir_all(&stuck).expect("folder");
    assert!(block_on(remove_file_with_retries(&stuck, 3, Duration::ZERO)).is_err());
    assert!(stuck.is_dir());
}

#[cfg(windows)]
#[test]
fn retry_succeeds_once_the_lock_is_released() {
    let root = Scratch::new("retry-released");
    let path = root.touch("geniex-cli-setup-busy.exe");
    let lock = lock_file(&path);
    let release = std::thread::spawn(move || {
        std::thread::sleep(Duration::from_millis(100));
        drop(lock);
    });
    let result = block_on(remove_file_with_retries(
        &path,
        100,
        Duration::from_millis(10),
    ));
    release.join().expect("the lock is released");
    assert!(result.is_ok());
    assert!(!path.exists());
}

#[test]
fn finds_uninstaller_beside_the_binary() {
    let root = Scratch::new("uninstall-beside");
    let binary = root.touch("geniex.exe");
    let uninstaller = root.touch(UNINSTALLER_FILE_NAME);
    assert_eq!(find_uninstaller(&binary), Some(uninstaller));
}

#[test]
fn inno_layout_resolves_the_binary_and_its_uninstaller() {
    // GenieX v0.14.0 installs geniex.exe and unins000.exe side by side in %LOCALAPPDATA%\GenieX CLI.
    let root = Scratch::new("uninstall-inno-layout");
    let uninstaller = root.touch("local/GenieX CLI/unins000.exe");
    root.touch("local/GenieX CLI/geniex.exe");
    let binary = find_local_binary_in(None, Some(&root.path().join("local")))
        .expect("the binary in the LocalAppData install is found");
    assert_eq!(find_uninstaller(&binary), Some(uninstaller));
}

#[test]
fn finds_uninstaller_in_the_parent_of_a_bin_folder() {
    let root = Scratch::new("uninstall-parent");
    let binary = root.touch("bin/geniex.exe");
    let uninstaller = root.touch(UNINSTALLER_FILE_NAME);
    assert_eq!(find_uninstaller(&binary), Some(uninstaller));
}

#[test]
fn prefers_the_binary_folder_over_its_parent() {
    let root = Scratch::new("uninstall-prefer");
    let binary = root.touch("bin/geniex.exe");
    let nearest = root.touch(&format!("bin/{UNINSTALLER_FILE_NAME}"));
    root.touch(UNINSTALLER_FILE_NAME);
    assert_eq!(find_uninstaller(&binary), Some(nearest));
}

#[test]
fn no_uninstaller_means_none() {
    let root = Scratch::new("uninstall-missing");
    let binary = root.touch("bin/geniex.exe");
    assert_eq!(find_uninstaller(&binary), None);
}

#[test]
fn bare_binary_name_never_resolves_against_the_working_directory() {
    assert_eq!(find_uninstaller(Path::new("geniex.exe")), None);
}
