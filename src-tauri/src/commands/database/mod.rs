//! Local database: connection setup, and the commands for chat sessions, messages, chat errors,
//! model settings, user preferences and downloaded-model metadata. Each domain has its own file.

pub(crate) mod chat_errors;
pub(crate) mod downloaded_models;
mod facets;
pub(crate) mod message_delete;
pub(crate) mod message_search;
pub(crate) mod messages;
#[cfg(test)]
mod orm_roundtrip_tests;
pub(crate) mod preferences;
pub(crate) mod reply_stats;
pub(crate) mod sessions;
pub(crate) mod settings;
#[cfg(test)]
pub(super) mod test_support;

pub(super) use downloaded_models::{
    downloaded_model_rows, forget_downloaded_model, has_downloaded_model, store_downloaded_model,
    stored_sources, upsert_downloaded_model, DownloadedModelRow,
};
pub(super) use facets::{facets_with_source, source_of_facets, SOURCE_AIHUB, SOURCE_HF};
#[cfg(test)]
pub(super) use messages::save_message_rows;
pub(super) use preferences::{read_preference, write_preference};
pub(super) use sessions::remove_session;

use sea_orm::prelude::*;
use sea_orm::{Database, DatabaseBackend, DatabaseConnection, Statement};
use sea_orm_migration::MigratorTrait;

use crate::migrations::Migrator;

// ─── Initialisation ────────────────────────────────────────────────

pub async fn init_database(db_path: &str) -> Result<DatabaseConnection, String> {
    let db = Database::connect(db_path)
        .await
        .map_err(|e| format!("Failed to open database: {e}"))?;

    // Enable foreign keys for SQLite (per-connection).
    db.execute_raw(Statement::from_string(
        DatabaseBackend::Sqlite,
        "PRAGMA foreign_keys = ON".to_owned(),
    ))
    .await
    .map_err(|e| format!("Failed to enable foreign keys: {e}"))?;

    // Apply all pending migrations (with up/down support).
    Migrator::up(&db, None)
        .await
        .map_err(|e| format!("Failed to run migrations: {e}"))?;

    Ok(db)
}

// ─── Helpers ───────────────────────────────────────────────────────

pub(super) fn now_millis() -> i64 {
    std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|d| d.as_millis() as i64)
        .unwrap_or(0)
}
