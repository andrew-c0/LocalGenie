use std::collections::{HashMap, HashSet};
use std::path::{Component, Path, PathBuf};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex, MutexGuard};
use std::time::Instant;

use tauri::{AppHandle, Emitter, State};
use tokio::io::AsyncWriteExt;

use super::download_leftovers::{remove_planned, Planned};
use super::http_client::APP_USER_AGENT;

/// Downloads may only be requested from these prefixes: Hugging Face (GGUF files) and the public
/// AI Hub asset bucket (QAIRT zips).
const HF_DOWNLOAD_PREFIX: &str = "https://huggingface.co/";
const AIHUB_DOWNLOAD_PREFIX: &str = "https://qaihub-public-assets.s3.us-west-2.amazonaws.com/";

/// Everything the registry tracks, under one lock so a discard and the end of a run cannot cross.
#[derive(Default)]
struct RegistryState {
    /// Cancel flags of the running downloads, keyed by download id (the Hugging Face repo id).
    running: HashMap<String, Arc<AtomicBool>>,
    /// Running downloads asked to discard: their planned files are removed when the run ends.
    discards: HashSet<String>,
    /// The files each download id planned. Kept across a pause, so a later discard can remove them.
    planned: HashMap<String, Vec<Planned>>,
}

pub struct DownloadRegistry {
    state: Mutex<RegistryState>,
    /// No overall timeout: GGUF files are multi-gigabyte.
    client: reqwest::Client,
}

impl Default for DownloadRegistry {
    fn default() -> Self {
        Self {
            state: Mutex::new(RegistryState::default()),
            client: reqwest::Client::builder()
                .user_agent(APP_USER_AGENT)
                .build()
                .unwrap_or_else(|_| reqwest::Client::new()),
        }
    }
}

impl DownloadRegistry {
    fn lock_state(&self) -> Result<MutexGuard<'_, RegistryState>, String> {
        self.state
            .lock()
            .map_err(|_| "download registry is unavailable".to_string())
    }

    /// Register a download. Fails if the same id is already downloading.
    pub(super) fn register(&self, download_id: &str) -> Result<Arc<AtomicBool>, String> {
        let mut state = self.lock_state()?;
        if state.running.contains_key(download_id) {
            return Err(format!("{download_id} is already downloading"));
        }
        let flag = Arc::new(AtomicBool::new(false));
        state.running.insert(download_id.to_string(), flag.clone());
        Ok(flag)
    }

    /// End a run. When the download was discarded while it ran, its planned files are removed now,
    /// after the transfer has closed them. A paused run keeps its files for a resume.
    pub(super) fn release(&self, download_id: &str) {
        let doomed = match self.lock_state() {
            Ok(mut state) => {
                state.running.remove(download_id);
                take_discarded(&mut state, download_id)
            }
            Err(_) => Vec::new(),
        };
        remove_planned(&doomed);
    }

    /// Remember the files `download_id` may write under `root`, before its run starts. Files that are
    /// not inside a folder under `root` are not remembered. A file already planned keeps its record.
    pub(super) fn plan(
        &self,
        download_id: &str,
        root: &Path,
        targets: &[PathBuf],
    ) -> Result<(), String> {
        let found: Vec<Planned> = targets
            .iter()
            .filter_map(|target| Planned::new(root, target))
            .collect();
        let mut state = self.lock_state()?;
        let known = state.planned.entry(download_id.to_string()).or_default();
        for plan in found {
            if !known.iter().any(|old| old.target == plan.target) {
                known.push(plan);
            }
        }
        Ok(())
    }

    /// Discard a download. A running one is stopped, and its planned files go when its run ends. A
    /// paused one (not running) has its planned files removed now. An unknown id does nothing.
    pub(super) fn discard(&self, download_id: &str) -> Result<(), String> {
        let doomed = {
            let mut state = self.lock_state()?;
            match state.running.get(download_id).cloned() {
                Some(flag) => {
                    // Relaxed: a lone cancel flag polled by the transfer loop; it publishes no other data.
                    flag.store(true, Ordering::Relaxed);
                    state.discards.insert(download_id.to_string());
                    Vec::new()
                }
                None => state.planned.remove(download_id).unwrap_or_default(),
            }
        };
        remove_planned(&doomed);
        Ok(())
    }

    /// The shared download client (no total timeout).
    pub(super) fn client(&self) -> &reqwest::Client {
        &self.client
    }

    /// Ask every running download to stop, runtime installs included (they use this registry).
    /// Returns how many were asked. The runs end on their own; `running_count` says when they have.
    pub(super) fn cancel_all(&self) -> Result<usize, String> {
        let state = self.lock_state()?;
        for flag in state.running.values() {
            // Relaxed: a lone cancel flag polled by the transfer loop; it publishes no other data.
            flag.store(true, Ordering::Relaxed);
        }
        Ok(state.running.len())
    }

    /// How many downloads and runtime installs are running now.
    pub(super) fn running_count(&self) -> Result<usize, String> {
        Ok(self.lock_state()?.running.len())
    }
}

/// Take the planned files of `download_id` when it was discarded while it ran. Empty otherwise.
fn take_discarded(state: &mut RegistryState, download_id: &str) -> Vec<Planned> {
    if state.discards.remove(download_id) {
        state.planned.remove(download_id).unwrap_or_default()
    } else {
        Vec::new()
    }
}

/// True for a URL under one of the allowed download prefixes.
fn is_allowed_download_url(url: &str) -> bool {
    url.starts_with(HF_DOWNLOAD_PREFIX) || url.starts_with(AIHUB_DOWNLOAD_PREFIX)
}

/// Accept only a bare file name: no separators, no `..`, no root.
pub(super) fn validate_file_name(name: &str) -> Result<(), String> {
    let mut parts = Path::new(name).components();
    match (parts.next(), parts.next()) {
        (Some(Component::Normal(_)), None) => Ok(()),
        _ => Err(format!("Invalid file name: {name}")),
    }
}

/// Pause an in-flight download. The partial file is kept so the download resumes later.
#[tauri::command]
pub fn cancel_download(
    registry: State<'_, DownloadRegistry>,
    download_id: String,
) -> Result<(), String> {
    let state = registry.lock_state()?;
    if let Some(flag) = state.running.get(&download_id) {
        // Relaxed: a lone cancel flag polled by the transfer loop; it publishes no other data.
        flag.store(true, Ordering::Relaxed);
    }
    Ok(())
}

/// Cancel a download for good: stop it if it runs, then remove the `.part` file, the finished files
/// it planned and the folders they leave empty. Files that were on disk before the download stay.
/// Unlike `cancel_download`, nothing is kept for a resume.
#[tauri::command]
pub fn discard_download(
    registry: State<'_, DownloadRegistry>,
    download_id: String,
) -> Result<(), String> {
    registry.discard(&download_id)
}

/// Download `url` into `folder` inside the Downloads folder, as `file_name`.
///
/// Bytes are written to `<file_name>.part` and renamed on success, so a partial
/// file is never mistaken for a finished one. A later call for the same file
/// resumes from the `.part` length via an HTTP Range request.
/// Emits `download-progress` events keyed by `download_id`.
#[tauri::command]
pub async fn download_file(
    app: AppHandle,
    registry: State<'_, DownloadRegistry>,
    aihub: State<'_, super::aihub::AihubCache>,
    download_id: String,
    url: String,
    folder: String,
    file_name: String,
) -> Result<String, String> {
    validate_file_name(&folder)?;
    validate_file_name(&file_name)?;
    if !is_allowed_download_url(&url) {
        return Err(format!(
            "Downloads must come from {HF_DOWNLOAD_PREFIX} or {AIHUB_DOWNLOAD_PREFIX}"
        ));
    }
    // AI Hub URLs are narrowed further: only this device's asset zips of models opened in the app.
    if url.starts_with(AIHUB_DOWNLOAD_PREFIX) {
        super::aihub::check_asset_download(&aihub, &url).await?;
    }
    let root = download_dir().ok_or("Could not resolve a downloads directory")?;
    let dir = root.join(&folder);
    tokio::fs::create_dir_all(&dir)
        .await
        .map_err(|e| format!("Failed to create {}: {e}", dir.display()))?;
    let target = dir.join(&file_name);

    if target.is_file() {
        return Ok(target.to_string_lossy().into_owned());
    }

    // Planned before the run starts, so a discard can remove what the run leaves behind.
    registry.plan(&download_id, &root, std::slice::from_ref(&target))?;
    let cancel = registry.register(&download_id)?;
    let result = run_download(
        &app,
        registry.client(),
        &url,
        &target,
        &download_id,
        &file_name,
        &cancel,
    )
    .await;
    registry.release(&download_id);
    result
}

/// Byte counts of one transfer. `total` is `None` when the server does not state a length.
#[derive(Debug, Clone, Copy, PartialEq)]
pub(super) struct TransferProgress {
    pub received: u64,
    pub total: Option<u64>,
    pub speed_bps: u64,
}

/// How a transfer ended. A cancelled transfer keeps its partial file for a later resume.
#[derive(Debug, PartialEq)]
pub(super) enum Transfer {
    Finished(TransferProgress),
    Cancelled,
}

/// Streams `url` into `partial`, resuming from the file's length with an HTTP Range request when
/// the file already exists. `on_progress` is called at most every 1 MiB or 500 ms. `cancel`, when
/// given, is checked between chunks. Once the transfer has finished, pass it to `finish_transfer`.
pub(super) async fn stream_to_partial(
    client: &reqwest::Client,
    url: &str,
    partial: &Path,
    cancel: Option<&AtomicBool>,
    mut on_progress: impl FnMut(TransferProgress),
) -> Result<Transfer, String> {
    let mut resume_from: u64 = tokio::fs::metadata(partial)
        .await
        .map(|m| m.len())
        .unwrap_or(0);

    let mut req = client.get(url);
    if resume_from > 0 {
        req = req.header("Range", format!("bytes={resume_from}-"));
    }

    let mut resp = req
        .send()
        .await
        .map_err(|e| format!("Download request failed: {e}"))?;

    if !resp.status().is_success() {
        return Err(format!("Download failed with status {}", resp.status()));
    }

    // Server ignored the Range request — start over.
    if resume_from > 0 && resp.status() != reqwest::StatusCode::PARTIAL_CONTENT {
        resume_from = 0;
    }

    let total: Option<u64> = resp.content_length().map(|len| len + resume_from);

    let mut file = if resume_from > 0 {
        tokio::fs::OpenOptions::new()
            .append(true)
            .open(partial)
            .await
            .map_err(|e| format!("Failed to open partial file {}: {e}", partial.display()))?
    } else {
        tokio::fs::File::create(partial)
            .await
            .map_err(|e| format!("Failed to create file {}: {e}", partial.display()))?
    };

    let mut received: u64 = resume_from;
    let mut last_emit: u64 = 0;
    let mut last_emit_at = Instant::now();
    let mut speed_bps: f64 = 0.0;

    loop {
        // Relaxed: a lone cancel flag read for polling; no other data depends on it.
        if cancel.is_some_and(|flag| flag.load(Ordering::Relaxed)) {
            return Ok(Transfer::Cancelled);
        }

        let chunk = resp
            .chunk()
            .await
            .map_err(|e| format!("Download stream error: {e}"))?;
        let Some(chunk) = chunk else { break };

        file.write_all(&chunk)
            .await
            .map_err(|e| format!("Failed to write file: {e}"))?;
        received += chunk.len() as u64;

        // Report progress at most every 1 MiB or 500 ms.
        let now = Instant::now();
        let elapsed = now.duration_since(last_emit_at).as_secs_f64();
        if received - last_emit >= 1_048_576 || elapsed >= 0.5 {
            if elapsed > 0.05 {
                let instant = (received - last_emit) as f64 / elapsed;
                // Exponential moving average for a stable speed readout.
                speed_bps = if speed_bps == 0.0 {
                    instant
                } else {
                    speed_bps * 0.7 + instant * 0.3
                };
            }
            last_emit = received;
            last_emit_at = now;
            on_progress(TransferProgress {
                received,
                total,
                speed_bps: speed_bps as u64,
            });
        }
    }

    file.flush()
        .await
        .map_err(|e| format!("Failed to flush file: {e}"))?;
    drop(file);

    Ok(Transfer::Finished(TransferProgress {
        received,
        total,
        speed_bps: speed_bps as u64,
    }))
}

/// Moves a finished transfer's `partial` file to `target`. When the server stated a length, the bytes
/// received must match it: a short transfer deletes the partial file, so the next attempt starts
/// again. A transfer with no stated length is accepted as it is. The catalogue's size is not checked.
pub(super) async fn finish_transfer(
    partial: &Path,
    target: &Path,
    file_name: &str,
    finished: TransferProgress,
) -> Result<(), String> {
    if let Some(total) = finished.total.filter(|&total| finished.received != total) {
        let _ = tokio::fs::remove_file(partial).await;
        return Err(format!(
            "{file_name} download was incomplete: got {} of {total} bytes. Try again.",
            finished.received
        ));
    }
    tokio::fs::rename(partial, target)
        .await
        .map_err(|e| format!("Failed to finish {file_name}: {e}"))
}

/// Streams `url` into `partial` as `stream_to_partial` does, then moves the finished file to `target`
/// as `finish_transfer` does. A cancelled transfer keeps `partial` for a resume and moves nothing.
pub(super) async fn download_to_target(
    client: &reqwest::Client,
    url: &str,
    partial: &Path,
    target: &Path,
    file_name: &str,
    cancel: &AtomicBool,
    on_progress: impl FnMut(TransferProgress),
) -> Result<Transfer, String> {
    match stream_to_partial(client, url, partial, Some(cancel), on_progress).await? {
        Transfer::Cancelled => Ok(Transfer::Cancelled),
        Transfer::Finished(progress) => {
            finish_transfer(partial, target, file_name, progress).await?;
            Ok(Transfer::Finished(progress))
        }
    }
}

async fn run_download(
    app: &AppHandle,
    client: &reqwest::Client,
    url: &str,
    target: &Path,
    download_id: &str,
    file_name: &str,
    cancel: &AtomicBool,
) -> Result<String, String> {
    let partial = target.with_file_name(format!("{file_name}.part"));
    let emit_progress = |progress: TransferProgress| {
        let _ = app.emit(
            "download-progress",
            serde_json::json!({
                "id": download_id,
                "file": file_name,
                "received": progress.received,
                "total": progress.total,
                "speed": progress.speed_bps,
            }),
        );
    };

    match stream_to_partial(client, url, &partial, Some(cancel), emit_progress).await? {
        Transfer::Cancelled => {
            let _ = app.emit(
                "download-progress",
                serde_json::json!({ "id": download_id, "file": file_name, "cancelled": true }),
            );
            Err(format!("Download of {file_name} was cancelled"))
        }
        Transfer::Finished(last) => {
            tokio::fs::rename(&partial, target)
                .await
                .map_err(|e| format!("Failed to finalise download: {e}"))?;

            let _ = app.emit(
                "download-progress",
                serde_json::json!({
                    "id": download_id,
                    "file": file_name,
                    "received": last.received,
                    "total": last.total,
                    "speed": last.speed_bps,
                    "complete": true,
                }),
            );
            Ok(target.to_string_lossy().into_owned())
        }
    }
}

/// Known-folder lookup for the user's Downloads directory (Windows).
pub(crate) fn download_dir() -> Option<PathBuf> {
    let home = std::env::var_os("USERPROFILE")
        .or_else(|| std::env::var_os("HOME"))
        .map(PathBuf::from)?;
    let dl = home.join("Downloads");
    if dl.is_dir() {
        Some(dl)
    } else {
        None
    }
}

#[cfg(test)]
mod tests {
    use std::path::{Path, PathBuf};

    use std::sync::atomic::Ordering;

    use super::{finish_transfer, validate_file_name, DownloadRegistry, TransferProgress};

    /// A fresh folder under the system temp dir, removed when dropped.
    struct TempDir(PathBuf);

    impl TempDir {
        fn new(name: &str) -> Self {
            let nanos = std::time::SystemTime::now()
                .duration_since(std::time::UNIX_EPOCH)
                .map(|d| d.as_nanos())
                .unwrap_or(0);
            let dir = std::env::temp_dir().join(format!(
                "localgenie-download-{name}-{}-{nanos}",
                std::process::id()
            ));
            std::fs::create_dir_all(&dir).expect("temp dir");
            Self(dir)
        }

        fn path(&self) -> &Path {
            &self.0
        }
    }

    impl Drop for TempDir {
        fn drop(&mut self) {
            let _ = std::fs::remove_dir_all(&self.0);
        }
    }

    fn progress(received: u64, total: Option<u64>) -> TransferProgress {
        TransferProgress {
            received,
            total,
            speed_bps: 0,
        }
    }

    #[tokio::test]
    async fn a_transfer_with_the_announced_length_is_renamed_into_place() {
        let dir = TempDir::new("finish-match");
        let target = dir.path().join("model.bin");
        let partial = dir.path().join("model.bin.part");
        std::fs::write(&partial, b"12345").expect("partial");

        finish_transfer(&partial, &target, "model.bin", progress(5, Some(5)))
            .await
            .expect("matching length");

        assert!(target.is_file());
        assert!(!partial.exists());
    }

    #[tokio::test]
    async fn a_short_transfer_is_an_error_and_its_partial_file_is_deleted() {
        let dir = TempDir::new("finish-short");
        let target = dir.path().join("model.bin");
        let partial = dir.path().join("model.bin.part");
        std::fs::write(&partial, b"123").expect("partial");

        let error = finish_transfer(&partial, &target, "model.bin", progress(3, Some(5)))
            .await
            .expect_err("short transfer");

        assert_eq!(
            error,
            "model.bin download was incomplete: got 3 of 5 bytes. Try again."
        );
        assert!(!partial.exists());
        assert!(!target.exists());
    }

    #[tokio::test]
    async fn a_transfer_with_no_stated_length_is_accepted_as_it_is() {
        let dir = TempDir::new("finish-unknown");
        let target = dir.path().join("model.bin");
        let partial = dir.path().join("model.bin.part");
        std::fs::write(&partial, b"123").expect("partial");

        finish_transfer(&partial, &target, "model.bin", progress(3, None))
            .await
            .expect("no length to check");

        assert!(target.is_file());
        assert!(!partial.exists());
    }

    #[test]
    fn accepts_bare_file_names() {
        assert!(validate_file_name("model-Q4_0.gguf").is_ok());
    }

    #[test]
    fn allows_only_hugging_face_and_ai_hub_asset_urls() {
        use super::is_allowed_download_url;
        assert!(is_allowed_download_url(
            "https://huggingface.co/owner/repo/resolve/main/model.gguf"
        ));
        assert!(is_allowed_download_url(
            "https://qaihub-public-assets.s3.us-west-2.amazonaws.com/a/b.zip"
        ));
        assert!(!is_allowed_download_url("https://example.com/model.zip"));
        assert!(!is_allowed_download_url("http://huggingface.co/x.gguf"));
    }

    #[test]
    fn rejects_paths_and_traversal() {
        for bad in ["", "..", "../x.gguf", "sub/x.gguf", "/abs.gguf", "."] {
            assert!(validate_file_name(bad).is_err(), "{bad} should be rejected");
        }
    }

    /// A download area with one folder for a repo, as the GGUF pipeline lays it out.
    fn planned_area(dir: &TempDir) -> (PathBuf, PathBuf, PathBuf) {
        let root = dir.path().join("Downloads");
        let folder = root.join("owner--repo");
        let target = folder.join("model-Q4_0.gguf");
        std::fs::create_dir_all(&folder).expect("folder");
        (root, folder, target)
    }

    #[test]
    fn discarding_a_paused_download_removes_its_partial_file_and_empty_folder() {
        let dir = TempDir::new("discard-paused");
        let (root, folder, target) = planned_area(&dir);
        let registry = DownloadRegistry::default();
        registry
            .plan("owner/repo", &root, std::slice::from_ref(&target))
            .expect("plan");
        std::fs::write(folder.join("model-Q4_0.gguf.part"), b"partial").expect("partial");

        registry.discard("owner/repo").expect("discard");

        assert!(!folder.join("model-Q4_0.gguf.part").exists());
        assert!(!folder.exists());
        assert!(root.is_dir(), "the Downloads root itself is never removed");
    }

    #[test]
    fn a_pause_keeps_the_partial_file_for_a_resume() {
        let dir = TempDir::new("pause-keeps");
        let (root, folder, target) = planned_area(&dir);
        let registry = DownloadRegistry::default();
        registry
            .plan("owner/repo", &root, std::slice::from_ref(&target))
            .expect("plan");
        registry.register("owner/repo").expect("register");
        std::fs::write(folder.join("model-Q4_0.gguf.part"), b"partial").expect("partial");

        // A pause only sets the cancel flag; the run ends and releases the id.
        registry.release("owner/repo");

        assert!(folder.join("model-Q4_0.gguf.part").is_file());
    }

    #[test]
    fn discarding_a_running_download_removes_its_files_when_the_run_ends() {
        let dir = TempDir::new("discard-running");
        let (root, folder, target) = planned_area(&dir);
        let registry = DownloadRegistry::default();
        registry
            .plan("owner/repo", &root, std::slice::from_ref(&target))
            .expect("plan");
        let cancel = registry.register("owner/repo").expect("register");
        std::fs::write(folder.join("model-Q4_0.gguf.part"), b"partial").expect("partial");

        registry.discard("owner/repo").expect("discard");
        assert!(cancel.load(Ordering::Relaxed), "the run is stopped");
        assert!(
            folder.join("model-Q4_0.gguf.part").is_file(),
            "the transfer still holds the file until its run ends"
        );

        registry.release("owner/repo");
        assert!(!folder.join("model-Q4_0.gguf.part").exists());
        assert!(!folder.exists());
    }

    #[test]
    fn discarding_keeps_a_file_that_was_on_disk_when_planned_and_other_files_in_the_folder() {
        let dir = TempDir::new("discard-keeps");
        let (root, folder, target) = planned_area(&dir);
        let projector = folder.join("mmproj-F16.gguf");
        std::fs::write(&projector, b"shared").expect("existing projector");
        std::fs::write(folder.join("other-Q8_0.gguf.part"), b"other").expect("other variant");
        let registry = DownloadRegistry::default();
        registry
            .plan(
                "owner/repo",
                &root,
                &[target.clone(), projector.clone()],
            )
            .expect("plan");
        std::fs::write(folder.join("model-Q4_0.gguf.part"), b"partial").expect("partial");

        registry.discard("owner/repo").expect("discard");

        assert!(projector.is_file(), "a file on disk before the plan is kept");
        assert!(folder.join("other-Q8_0.gguf.part").is_file());
        assert!(folder.is_dir(), "a folder with other files is kept");
        assert!(!folder.join("model-Q4_0.gguf.part").exists());
    }

    #[test]
    fn a_file_outside_a_folder_under_the_root_is_never_planned() {
        let dir = TempDir::new("discard-outside");
        let root = dir.path().join("Downloads");
        std::fs::create_dir_all(&root).expect("root");
        let loose = root.join("keep-me.gguf");
        std::fs::write(&loose, b"mine").expect("loose file");
        let outside = dir.path().join("elsewhere").join("x.gguf");
        let registry = DownloadRegistry::default();
        registry
            .plan("id", &root, &[loose.clone(), outside.clone(), root.clone()])
            .expect("plan");

        registry.discard("id").expect("discard");

        assert!(loose.is_file(), "a file directly in the root is not planned");
        assert!(root.is_dir());
    }

    #[test]
    fn discarding_an_unknown_download_does_nothing() {
        let registry = DownloadRegistry::default();
        assert!(registry.discard("nobody").is_ok());
    }
}
