//! Saved settings per model. A change of the saved context window refreshes the model's stored RAM.

use std::collections::HashMap;

use sea_orm::DatabaseConnection;

use crate::commands::ram_store;
use crate::model_settings;

// ─── Model Settings ────────────────────────────────────────────────

/// Saved settings for a model, keyed by setting name. Empty when nothing is saved.
#[tauri::command]
pub async fn load_model_settings(
    db: tauri::State<'_, DatabaseConnection>,
    model_id: String,
) -> Result<HashMap<String, serde_json::Value>, String> {
    model_settings::load(&db, &model_id).await
}

/// Replaces the saved settings for a model with `settings`. Keys left out are removed. A change of
/// the saved context window (including a reset) recomputes the model's stored KV-cache RAM. That
/// recompute never fails the save.
#[tauri::command]
pub async fn save_model_settings(
    db: tauri::State<'_, DatabaseConnection>,
    model_id: String,
    settings: HashMap<String, serde_json::Value>,
) -> Result<(), String> {
    let before = model_settings::load(&db, &model_id)
        .await
        .ok()
        .and_then(|saved| ram_store::saved_context(&saved));
    let after = ram_store::saved_context(&settings);
    model_settings::save(&db, &model_id, settings).await?;
    if before != after {
        ram_store::refresh_by_name_or_log(&db, &model_id).await;
    }
    Ok(())
}
