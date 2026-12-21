//! The Playground's OCR commands: the model list, model download and delete, the OCR job and saving
//! its text. OCR models are GenieX models (llama.cpp vision-language models), so they are imported
//! into GenieX, show in the Models tab, and run through the GenieX server. The Hugging Face models a
//! user adds are remembered by `ocr_hub`.

use std::collections::HashMap;
use std::path::PathBuf;

use sea_orm::DatabaseConnection;
use tauri::{AppHandle, State};

use super::model_delete::ModelDeletion;
use super::model_download;
use super::ocr_catalog::{self, OcrModel, ResolvedOcr};
use super::ocr_download::OcrDownload;
use super::ocr_hub;
use super::ocr_job::{OcrJob, OcrJobs};
use super::ocr_request::{self, OcrRequest};
use super::{input_image, paths};
use crate::commands::download::{download_dir, DownloadRegistry};
use crate::commands::{benchmark_runs, database, models, server, AppState};

/// What GenieX has, by repo, with each size in bytes. Read from `geniex list`; when that fails, from
/// the stored model rows, with every size 0.
async fn installed_models(db: &DatabaseConnection) -> HashMap<String, u64> {
    match models::installed_model_sizes().await {
        Ok(sizes) => sizes,
        Err(e) => {
            eprintln!("Could not list GenieX models, using the stored rows: {e}");
            let mut repos: Vec<String> = ocr_catalog::RECIPES
                .iter()
                .map(|recipe| recipe.repo.to_string())
                .collect();
            repos.extend(ocr_hub::list(db).await.unwrap_or_default());
            let mut found = HashMap::new();
            for repo in repos {
                if database::has_downloaded_model(db, &repo)
                    .await
                    .unwrap_or(false)
                {
                    found.insert(repo, 0);
                }
            }
            found
        }
    }
}

/// The OCR models: the curated ones, then the Hub models GenieX has, each with whether GenieX has it.
#[tauri::command]
pub async fn playground_ocr_models(
    db: State<'_, DatabaseConnection>,
) -> Result<Vec<OcrModel>, String> {
    let installed = installed_models(&db).await;
    let remembered = ocr_hub::list(&db).await?;
    let mut listed: Vec<OcrModel> = ocr_catalog::RECIPES
        .iter()
        .map(|recipe| ocr_catalog::describe(recipe, installed.contains_key(recipe.repo)))
        .collect();
    listed.extend(ocr_hub::listed_entries(&remembered, &installed));
    Ok(listed)
}

/// Remember a Hugging Face repo as an OCR model. The Models tab downloads and imports its files, and
/// then it lists here and runs. A curated model's repo is accepted and stores nothing. Adding a repo
/// that is already remembered is not an error.
#[tauri::command]
pub async fn playground_ocr_add_hub_model(
    db: State<'_, DatabaseConnection>,
    repo: String,
) -> Result<(), String> {
    ocr_hub::add(&db, &repo).await
}

/// Download an OCR model's files and import them into GenieX. Progress arrives as
/// `playground-download-progress` and the end as `playground-download-done`; the import also emits
/// the Models tab's `model-pull-*` events. Cancel with `cancel_download("playground:<model id>")`.
/// Resolves when the run ends; an error rejects too.
#[tauri::command]
pub async fn playground_download_ocr_model(
    app: AppHandle,
    registry: State<'_, DownloadRegistry>,
    state: State<'_, AppState>,
    db: State<'_, DatabaseConnection>,
    model_id: String,
) -> Result<(), String> {
    let recipe = ocr_catalog::find_recipe(&model_id)?;
    let download_id = model_download::download_id(recipe.id);
    let root = download_dir().ok_or("Could not resolve a downloads directory")?;
    let folder = root.join(recipe.folder());
    let planned: Vec<PathBuf> = recipe
        .files_in_order()
        .iter()
        .map(|file| folder.join(file.name))
        .collect();
    registry.plan(&download_id, &root, &planned)?;
    let cancel = registry.register(&download_id)?;
    let outcome = OcrDownload {
        app: &app,
        download_client: registry.client(),
        http_client: &state.http_client,
        db: &db,
        cancel: &cancel,
    }
    .run(recipe)
    .await;
    registry.release(&download_id);
    model_download::report_outcome(&app, recipe.id, outcome)
}

/// Remove an OCR model from GenieX and forget its stored row, and for a Hub model its remembered row.
/// Refused while the model downloads or an OCR job runs. Returns the bytes freed.
#[tauri::command]
pub async fn playground_delete_ocr_model(
    registry: State<'_, DownloadRegistry>,
    jobs: State<'_, OcrJobs>,
    db: State<'_, DatabaseConnection>,
    model_id: String,
) -> Result<ModelDeletion, String> {
    let model = ocr_hub::resolve(&db, &model_id).await?;
    if jobs.is_running()? {
        return Err("An OCR job is running. Wait for it to finish, then delete the model.".into());
    }
    // Registering the download id refuses a download of this model until the delete ends.
    let download_id = model_download::download_id(&model.id);
    registry.register(&download_id).map_err(|_| {
        format!(
            "{} is downloading. Cancel the download before deleting it.",
            model.name
        )
    })?;
    let outcome = delete_model(&db, &model).await;
    registry.release(&download_id);
    outcome
}

async fn delete_model(
    db: &DatabaseConnection,
    model: &ResolvedOcr,
) -> Result<ModelDeletion, String> {
    let sizes = models::installed_model_sizes().await.ok();
    // When the list is unavailable, try the removal anyway.
    let installed = sizes
        .as_ref()
        .is_none_or(|sizes| sizes.contains_key(&model.repo));
    let mut freed_bytes = sizes
        .as_ref()
        .and_then(|sizes| sizes.get(&model.repo))
        .copied()
        .unwrap_or(0);
    if installed {
        models::remove_model(model.repo.clone()).await?;
    }
    database::forget_downloaded_model(db, &model.repo).await?;
    ocr_hub::forget(db, &model.repo).await?;
    freed_bytes += remove_leftovers(model).await;
    Ok(ModelDeletion { freed_bytes })
}

/// Remove files of `model` an unfinished or failed download left in Downloads, and the folder when
/// nothing else is in it. Returns the bytes removed.
async fn remove_leftovers(model: &ResolvedOcr) -> u64 {
    let Some(folder) = download_dir().map(|dir| dir.join(model.folder())) else {
        return 0;
    };
    let mut freed = 0;
    for file in &model.file_names {
        for name in [file.clone(), format!("{file}.part")] {
            let path = folder.join(name);
            let bytes = tokio::fs::metadata(&path)
                .await
                .map(|meta| meta.len())
                .unwrap_or(0);
            if tokio::fs::remove_file(&path).await.is_ok() {
                freed += bytes;
            }
        }
    }
    let _ = tokio::fs::remove_dir(&folder).await;
    freed
}

/// Start one OCR job in the background and return. The end arrives as `playground-ocr-done`. Fails
/// at once when the model is unknown or not downloaded, the mode is not one of the model's, the
/// picture is not a PNG or JPG within 30 MB and 2500 px on its longest side, the GenieX server is
/// not running, or another OCR job runs.
#[tauri::command]
pub async fn playground_ocr_run(
    app: AppHandle,
    state: State<'_, AppState>,
    db: State<'_, DatabaseConnection>,
    jobs: State<'_, OcrJobs>,
    request: OcrRequest,
) -> Result<(), String> {
    paths::validate_job_id(&request.job_id)?;
    let model = ocr_hub::resolve(&db, &request.model_id).await?;
    let prompt = model.mode(request.mode)?.prompt;
    let image = input_image::validate_input_image(&request.image_path)?;
    let (width, height) = input_image::image_dimensions(&image.path)?;
    ocr_request::check_image_size(width, height)?;
    if !installed_models(&db).await.contains_key(&model.repo) {
        return Err(format!(
            "{} is not downloaded yet. Download it first.",
            model.name
        ));
    }
    let base_url = ocr_request::base_url(request.port);
    server::fetch_loaded_models(&state.http_client, &base_url)
        .await
        .map_err(|_| "Start the GenieX server first".to_string())?;
    jobs.start(
        &app,
        &state.http_client,
        OcrJob {
            job_id: request.job_id,
            base_url,
            model,
            mode: request.mode,
            prompt,
            image,
            compute: request.compute,
            vision_compute: request.vision_compute,
        },
    )
}

/// Cancel the running OCR job. The request is dropped and the job ends as `cancelled`; the server
/// may keep generating until it notices the closed connection.
#[tauri::command]
pub fn playground_cancel_ocr(jobs: State<'_, OcrJobs>, job_id: String) -> Result<(), String> {
    jobs.request_cancel(&job_id)
}

/// Ask where to save, then write `text` there as a UTF-8 `.txt` file. Resolves to the saved path,
/// or null when the user cancels.
#[tauri::command]
pub async fn playground_save_ocr_text(
    app: AppHandle,
    text: String,
    default_name: String,
) -> Result<Option<String>, String> {
    benchmark_runs::save_with_dialog(&app, text.into_bytes(), &default_name, "Text", "txt").await
}
