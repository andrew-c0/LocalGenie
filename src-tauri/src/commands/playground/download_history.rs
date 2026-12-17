//! The Playground model downloads that finished (image, speech, audio and upscale models), for the
//! Overview's recent activity. OCR models are not kept here: their import is already a GenieX model
//! row (`downloaded_models`). A row is written when a download succeeds, a re-download moves its time
//! forward, and the row goes when the model's files are deleted. A failed write never fails a download.

use sea_orm::sea_query::OnConflict;
use sea_orm::{ColumnTrait, DatabaseConnection, EntityTrait, QueryFilter, QueryOrder, Set};
use serde::Serialize;
use tauri::State;

use super::model_download::DownloadEnd;
use super::speech_catalog::SpeechKind;
use crate::commands::database::now_millis;
use crate::entities::playground_download::{self, Column};
use crate::entities::PlaygroundDownload;

/// The kind a finished download is recorded under. The serialized word is the one the webview reads,
/// and it is also the key stored in the table.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "lowercase")]
pub(crate) enum DownloadKind {
    Image,
    Stt,
    Tts,
    Audio,
    Upscale,
}

impl DownloadKind {
    const ALL: [DownloadKind; 5] = [
        DownloadKind::Image,
        DownloadKind::Stt,
        DownloadKind::Tts,
        DownloadKind::Audio,
        DownloadKind::Upscale,
    ];

    /// The kind of a speech model. Denoising and source separation are both listed as audio.
    pub(super) fn of_speech(kind: SpeechKind) -> Self {
        match kind {
            SpeechKind::Stt => Self::Stt,
            SpeechKind::Tts => Self::Tts,
            SpeechKind::Denoise | SpeechKind::Separate => Self::Audio,
        }
    }

    fn key(self) -> &'static str {
        match self {
            Self::Image => "image",
            Self::Stt => "stt",
            Self::Tts => "tts",
            Self::Audio => "audio",
            Self::Upscale => "upscale",
        }
    }

    fn from_key(key: &str) -> Option<Self> {
        Self::ALL.into_iter().find(|kind| kind.key() == key)
    }
}

/// One finished download, as `list_playground_downloads` returns it. `downloaded_at` is Unix epoch
/// milliseconds written as text.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct PlaygroundDownloadEntry {
    pub kind: DownloadKind,
    pub model_id: String,
    pub name: String,
    pub downloaded_at: String,
}

/// Record a finished download of `model_id`, or move its time forward when it was downloaded before.
/// Only a finished download is recorded: a cancelled or failed one leaves the table as it was. Call
/// this before the done event goes out, so the list is current when the webview hears of the end. A
/// write that fails is logged, not returned, because the download itself succeeded.
pub(super) async fn record_if_finished(
    db: &DatabaseConnection,
    kind: DownloadKind,
    model_id: &str,
    name: &str,
    outcome: &Result<DownloadEnd, String>,
) {
    if !matches!(outcome, Ok(DownloadEnd::Finished)) {
        return;
    }
    let row = playground_download::ActiveModel {
        kind: Set(kind.key().to_string()),
        model_id: Set(model_id.to_string()),
        name: Set(name.to_string()),
        downloaded_at: Set(now_millis()),
    };
    let written = PlaygroundDownload::insert(row)
        .on_conflict(
            OnConflict::columns([Column::Kind, Column::ModelId])
                .update_columns([Column::Name, Column::DownloadedAt])
                .to_owned(),
        )
        .exec_without_returning(db)
        .await;
    if let Err(e) = written {
        eprintln!("[playground] could not record the download of {model_id}: {e}");
    }
}

/// Forget a model's download once its files are deleted. Nothing happens when there is no row.
pub(super) async fn forget(
    db: &DatabaseConnection,
    kind: DownloadKind,
    model_id: &str,
) -> Result<(), String> {
    PlaygroundDownload::delete_many()
        .filter(Column::Kind.eq(kind.key()))
        .filter(Column::ModelId.eq(model_id))
        .exec(db)
        .await
        .map(|_| ())
        .map_err(|e| e.to_string())
}

/// Every recorded download, newest first. A row with a kind this build does not know is left out.
pub(super) async fn list(db: &DatabaseConnection) -> Result<Vec<PlaygroundDownloadEntry>, String> {
    let rows = PlaygroundDownload::find()
        .order_by_desc(Column::DownloadedAt)
        .order_by_asc(Column::ModelId)
        .all(db)
        .await
        .map_err(|e| e.to_string())?;
    Ok(rows.into_iter().filter_map(entry_of).collect())
}

fn entry_of(row: playground_download::Model) -> Option<PlaygroundDownloadEntry> {
    Some(PlaygroundDownloadEntry {
        kind: DownloadKind::from_key(&row.kind)?,
        model_id: row.model_id,
        name: row.name,
        downloaded_at: row.downloaded_at.to_string(),
    })
}

/// The finished Playground downloads (image, speech, audio and upscale models), newest first. Earlier
/// downloads are not listed.
#[tauri::command]
pub(crate) async fn list_playground_downloads(
    db: State<'_, DatabaseConnection>,
) -> Result<Vec<PlaygroundDownloadEntry>, String> {
    list(&db).await
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::commands::database::{init_database, test_support::TempDb};

    async fn open(name: &str) -> (TempDb, DatabaseConnection) {
        let tmp = TempDb::new(name);
        let db = init_database(&tmp.url()).await.expect("migrations apply");
        (tmp, db)
    }

    async fn finished(db: &DatabaseConnection, kind: DownloadKind, model_id: &str) {
        record_if_finished(db, kind, model_id, model_id, &Ok(DownloadEnd::Finished)).await;
    }

    /// Long enough for the millisecond clock to move on between two writes.
    async fn tick() {
        tokio::time::sleep(std::time::Duration::from_millis(3)).await;
    }

    #[test]
    fn every_kind_reads_back_from_its_key() {
        for kind in DownloadKind::ALL {
            assert_eq!(DownloadKind::from_key(kind.key()), Some(kind));
        }
        assert_eq!(DownloadKind::from_key("ocr"), None);
    }

    #[test]
    fn denoise_and_separate_are_audio_and_speech_splits_into_stt_and_tts() {
        assert_eq!(DownloadKind::of_speech(SpeechKind::Stt), DownloadKind::Stt);
        assert_eq!(DownloadKind::of_speech(SpeechKind::Tts), DownloadKind::Tts);
        assert_eq!(
            DownloadKind::of_speech(SpeechKind::Denoise),
            DownloadKind::Audio
        );
        assert_eq!(
            DownloadKind::of_speech(SpeechKind::Separate),
            DownloadKind::Audio
        );
    }

    #[test]
    fn entry_json_uses_the_frontend_names() {
        let entry = PlaygroundDownloadEntry {
            kind: DownloadKind::Upscale,
            model_id: "nomos2-hq-mosr-x4".to_string(),
            name: "Nomos2".to_string(),
            downloaded_at: "1700000000000".to_string(),
        };
        let json = serde_json::to_value(&entry).expect("json");
        assert_eq!(json["kind"], "upscale");
        assert_eq!(json["modelId"], "nomos2-hq-mosr-x4");
        assert_eq!(json["name"], "Nomos2");
        assert_eq!(json["downloadedAt"], "1700000000000");
    }

    #[tokio::test]
    async fn a_finished_download_is_listed_newest_first() {
        let (_tmp, db) = open("playground-history-order").await;
        finished(&db, DownloadKind::Image, "sd15-q4").await;
        tick().await;
        finished(&db, DownloadKind::Stt, "whisper-tiny-en").await;

        let listed = list(&db).await.expect("list");

        let ids: Vec<&str> = listed.iter().map(|e| e.model_id.as_str()).collect();
        assert_eq!(ids, ["whisper-tiny-en", "sd15-q4"]);
        assert_eq!(listed[0].kind, DownloadKind::Stt);
        assert!(listed[0].downloaded_at.parse::<i64>().is_ok());
    }

    #[tokio::test]
    async fn a_redownload_keeps_one_row_and_moves_its_time_forward() {
        let (_tmp, db) = open("playground-history-redownload").await;
        finished(&db, DownloadKind::Upscale, "nomos2-hq-mosr-x4").await;
        let first = list(&db).await.expect("list")[0].downloaded_at.clone();
        tick().await;
        finished(&db, DownloadKind::Upscale, "nomos2-hq-mosr-x4").await;

        let listed = list(&db).await.expect("list");

        assert_eq!(listed.len(), 1);
        assert!(listed[0].downloaded_at > first, "the time moves forward");
    }

    #[tokio::test]
    async fn a_cancelled_or_failed_download_is_not_recorded() {
        let (_tmp, db) = open("playground-history-unfinished").await;
        let cancelled = Ok(DownloadEnd::Cancelled);
        let failed: Result<DownloadEnd, String> = Err("network".to_string());
        record_if_finished(&db, DownloadKind::Image, "sd15-q4", "SD 1.5", &cancelled).await;
        record_if_finished(&db, DownloadKind::Image, "sd15-q4", "SD 1.5", &failed).await;

        assert!(list(&db).await.expect("list").is_empty());
    }

    #[tokio::test]
    async fn forgetting_a_model_removes_only_that_kind_of_it() {
        let (_tmp, db) = open("playground-history-forget").await;
        finished(&db, DownloadKind::Image, "shared-id").await;
        finished(&db, DownloadKind::Upscale, "shared-id").await;

        forget(&db, DownloadKind::Image, "shared-id")
            .await
            .expect("forget");

        let listed = list(&db).await.expect("list");
        assert_eq!(listed.len(), 1);
        assert_eq!(listed[0].kind, DownloadKind::Upscale);
    }

    #[tokio::test]
    async fn forgetting_a_model_with_no_row_is_not_an_error() {
        let (_tmp, db) = open("playground-history-forget-none").await;
        forget(&db, DownloadKind::Tts, "missing")
            .await
            .expect("nothing to forget");
    }
}
