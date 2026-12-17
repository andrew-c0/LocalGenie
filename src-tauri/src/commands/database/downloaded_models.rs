//! Downloaded-model metadata: one row per imported model, with its facets and stored RAM columns.

use std::collections::HashMap;

use sea_orm::prelude::*;
use sea_orm::sea_query::OnConflict;
use sea_orm::{DatabaseConnection, Set};

use super::facets::{source_of_facets, validate_facets};
use super::now_millis;
use crate::commands::ram_store;
use crate::entities::downloaded_model;

// ─── Downloaded Model Metadata ─────────────────────────────────────

/// Upsert local metadata recorded when a model is pulled from a hub.
/// `context_size` / `param_count` are tokens / parameters (pass null when
/// the hub metadata is unavailable).
/// `repo_url` and `model_card` are optional metadata from Hugging Face.
/// `facets` is the facet summary as a JSON object (text), or null.
// Each argument is a separate Tauri IPC field, as with import_gguf.
#[allow(clippy::too_many_arguments)]
#[tauri::command]
pub async fn upsert_downloaded_model(
    db: tauri::State<'_, DatabaseConnection>,
    name: String,
    precision: Option<String>,
    context_size: Option<i64>,
    param_count: Option<i64>,
    repo_url: Option<String>,
    model_card: Option<String>,
    facets: Option<String>,
) -> Result<(), String> {
    store_downloaded_model(
        &db,
        DownloadedModelRow {
            name,
            precision,
            context_size,
            param_count,
            repo_url,
            model_card,
            facets,
        },
    )
    .await
}

/// The metadata `upsert_downloaded_model` stores for one model.
#[derive(Debug, Clone)]
pub(in crate::commands) struct DownloadedModelRow {
    pub name: String,
    pub precision: Option<String>,
    pub context_size: Option<i64>,
    pub param_count: Option<i64>,
    pub repo_url: Option<String>,
    pub model_card: Option<String>,
    pub facets: Option<String>,
}

/// Insert or update the metadata row of a model, then compute its RAM columns. Used by the command
/// and by backend imports. The RAM columns are cleared first, so a failed compute leaves them null
/// rather than stale. That compute never fails the store.
pub(in crate::commands) async fn store_downloaded_model(
    db: &DatabaseConnection,
    row: DownloadedModelRow,
) -> Result<(), String> {
    validate_facets(row.facets.as_deref())?;
    let now = now_millis();
    let name = row.name.clone();
    downloaded_model::Entity::insert(downloaded_model::ActiveModel {
        name: Set(row.name),
        precision: Set(row.precision),
        context_size: Set(row.context_size),
        param_count: Set(row.param_count),
        repo_url: Set(row.repo_url),
        model_card: Set(row.model_card),
        facets: Set(row.facets),
        base_ram_bytes: Set(None),
        context_ram_bytes: Set(None),
        ram_approximate: Set(None),
        created_at: Set(now),
        updated_at: Set(now),
    })
    .on_conflict(
        OnConflict::column(downloaded_model::Column::Name)
            .update_columns([
                downloaded_model::Column::Precision,
                downloaded_model::Column::ContextSize,
                downloaded_model::Column::ParamCount,
                downloaded_model::Column::RepoUrl,
                downloaded_model::Column::ModelCard,
                downloaded_model::Column::Facets,
                downloaded_model::Column::BaseRamBytes,
                downloaded_model::Column::ContextRamBytes,
                downloaded_model::Column::RamApproximate,
                downloaded_model::Column::UpdatedAt,
            ])
            .to_owned(),
    )
    .exec(db)
    .await
    .map_err(|e| e.to_string())?;
    ram_store::refresh_by_name_or_log(db, &name).await;
    Ok(())
}

/// True when a metadata row exists for `name`, the repo a model was imported as.
pub(in crate::commands) async fn has_downloaded_model(
    db: &DatabaseConnection,
    name: &str,
) -> Result<bool, String> {
    downloaded_model::Entity::find_by_id(name)
        .one(db)
        .await
        .map(|row| row.is_some())
        .map_err(|e| e.to_string())
}

/// Forget the metadata row of `name`. Nothing happens when there is none.
pub(in crate::commands) async fn forget_downloaded_model(
    db: &DatabaseConnection,
    name: &str,
) -> Result<(), String> {
    downloaded_model::Entity::delete_by_id(name)
        .exec(db)
        .await
        .map(|_| ())
        .map_err(|e| e.to_string())
}

/// Every downloaded-model metadata row, in no particular order.
pub(in crate::commands) async fn downloaded_model_rows(
    db: &DatabaseConnection,
) -> Result<Vec<downloaded_model::Model>, String> {
    downloaded_model::Entity::find()
        .all(db)
        .await
        .map_err(|e| e.to_string())
}

/// All downloaded-model metadata rows.
#[tauri::command]
pub async fn list_downloaded_models(
    db: tauri::State<'_, DatabaseConnection>,
) -> Result<Vec<downloaded_model::Model>, String> {
    downloaded_model_rows(&db).await
}

/// Forget metadata for a removed model.
#[tauri::command]
pub async fn delete_downloaded_model(
    db: tauri::State<'_, DatabaseConnection>,
    name: String,
) -> Result<(), String> {
    downloaded_model::Entity::delete_by_id(&name)
        .exec(&*db)
        .await
        .map_err(|e| e.to_string())?;
    Ok(())
}

/// Stored source for every downloaded model that has one, keyed by the model name.
pub(in crate::commands) async fn stored_sources(
    db: &DatabaseConnection,
) -> Result<HashMap<String, String>, String> {
    let rows = downloaded_model::Entity::find()
        .all(db)
        .await
        .map_err(|e| e.to_string())?;
    Ok(rows
        .into_iter()
        .filter_map(|r| source_of_facets(r.facets.as_deref()).map(|s| (r.name, s)))
        .collect())
}
