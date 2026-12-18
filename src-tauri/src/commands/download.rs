use std::collections::HashMap;
use std::path::{Component, Path, PathBuf};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex, MutexGuard};
use std::time::Instant;

use tauri::{AppHandle, Emitter, State};
use tokio::io::AsyncWriteExt;

use super::http_client::APP_USER_AGENT;

/// Downloads may only be requested from these prefixes: Hugging Face (GGUF files) and the public
/// AI Hub asset bucket (QAIRT zips).
const HF_DOWNLOAD_PREFIX: &str = "https://huggingface.co/";
const AIHUB_DOWNLOAD_PREFIX: &str = "https://qaihub-public-assets.s3.us-west-2.amazonaws.com/";

/// In-flight downloads, keyed by download id (the Hugging Face repo id).
pub struct DownloadRegistry {
    cancels: Mutex<HashMap<String, Arc<AtomicBool>>>,
    /// No overall timeout: GGUF files are multi-gigabyte.
    client: reqwest::Client,
}

impl Default for DownloadRegistry {
    fn default() -> Self {
        Self {
            cancels: Mutex::new(HashMap::new()),
            client: reqwest::Client::builder()
                .user_agent(APP_USER_AGENT)
                .build()
                .unwrap_or_else(|_| reqwest::Client::new()),
        }
    }
}

impl DownloadRegistry {
    fn lock_cancels(&self) -> Result<MutexGuard<'_, HashMap<String, Arc<AtomicBool>>>, String> {
        self.cancels
            .lock()
            .map_err(|_| "download registry is unavailable".to_string())
    }

    /// Register a download. Fails if the same id is already downloading.
    pub(super) fn register(&self, download_id: &str) -> Result<Arc<AtomicBool>, String> {
        let mut map = self.lock_cancels()?;
        if map.contains_key(download_id) {
            return Err(format!("{download_id} is already downloading"));
        }
        let flag = Arc::new(AtomicBool::new(false));
        map.insert(download_id.to_string(), flag.clone());
        Ok(flag)
    }

    pub(super) fn release(&self, download_id: &str) {
        if let Ok(mut map) = self.lock_cancels() {
            map.remove(download_id);
        }
    }

    /// The shared download client (no total timeout).
    pub(super) fn client(&self) -> &reqwest::Client {
        &self.client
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

/// Request cancellation of an in-flight download. The partial file is kept for resume.
#[tauri::command]
pub fn cancel_download(
    registry: State<'_, DownloadRegistry>,
    download_id: String,
) -> Result<(), String> {
    let map = registry.lock_cancels()?;
    if let Some(flag) = map.get(&download_id) {
        // Relaxed: a lone cancel flag polled by the transfer loop; it publishes no other data.
        flag.store(true, Ordering::Relaxed);
    }
    Ok(())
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
    let dir = download_dir()
        .ok_or("Could not resolve a downloads directory")?
        .join(&folder);
    tokio::fs::create_dir_all(&dir)
        .await
        .map_err(|e| format!("Failed to create {}: {e}", dir.display()))?;
    let target = dir.join(&file_name);

    if target.is_file() {
        return Ok(target.to_string_lossy().into_owned());
    }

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

    use super::{finish_transfer, validate_file_name, TransferProgress};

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
}
