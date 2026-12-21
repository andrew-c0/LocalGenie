//! The Playground's image upscaling commands: the model list, the Hugging Face upscalers that can be added,
//! model download and delete, and the upscaling job. A job runs through the image job slot and reports on
//! the image events, so it shares cancel (`playground_cancel_image`) and the one-image-at-a-time rule with
//! generation.

use std::path::Path;

use sea_orm::DatabaseConnection;
use tauri::{AppHandle, State};

use super::download_history::{self, DownloadKind};
use super::image_job::{ImageJob, PlaygroundJobs};
use super::model_delete::ModelDeletion;
use super::model_download;
use super::paths;
use super::upscale_args::{self, UpscaleRequest};
use super::upscale_catalog::{self, UpscaleModel};
use super::upscale_files;
use super::upscale_hub::{self, Upscaler};
use super::upscale_hub_browse::{self, UpscaleHubCache, UpscaleHubModel};
use super::{app_data_dir, devices, file_timestamp, input_image, installed_program, pictures_dir};
use crate::commands::download::DownloadRegistry;

/// The upscaling models: the curated ones, then the Hugging Face upscalers the user added, each with the
/// state of its file.
#[tauri::command]
pub async fn playground_upscale_models(
    app: AppHandle,
    db: State<'_, DatabaseConnection>,
) -> Result<Vec<UpscaleModel>, String> {
    let models_root = paths::models_root(&app_data_dir(&app)?);
    let mut models: Vec<UpscaleModel> = upscale_catalog::RECIPES
        .iter()
        .map(|recipe| upscale_catalog::describe(recipe, &models_root))
        .collect();
    models.extend(upscale_hub::list_models(&db, &models_root).await?);
    Ok(models)
}

/// The GGUF upscalers of the Hugging Face repo that can be added, with their size, scale and licence. Cached
/// for an hour; `refresh` reads the Hub again. Fails when the Hub cannot be reached, is rate limited, or does
/// not answer in time.
#[tauri::command]
pub async fn playground_upscale_hub_models(
    cache: State<'_, UpscaleHubCache>,
    refresh: bool,
) -> Result<Vec<UpscaleHubModel>, String> {
    upscale_hub_browse::list(&cache, refresh).await
}

/// Remember a GGUF file of the Hugging Face upscaler repo as a Playground upscaler and return its id
/// (`hub:<file name>`). `fileName` must be one GGUF file at the top of the repo, and only a 4x one is
/// accepted. Nothing is downloaded here.
#[tauri::command]
pub async fn playground_add_upscale_hub_model(
    db: State<'_, DatabaseConnection>,
    file_name: String,
    size_bytes: u64,
) -> Result<String, String> {
    upscale_hub::add(&db, &file_name, size_bytes).await
}

/// Download an upscaler's file. Progress arrives as `playground-download-progress` and the end as
/// `playground-download-done`. Cancel with `cancel_download("playground:<model id>")`. Resolves when
/// the run ends; an error rejects too.
#[tauri::command]
pub async fn playground_download_upscale_model(
    app: AppHandle,
    registry: State<'_, DownloadRegistry>,
    db: State<'_, DatabaseConnection>,
    model_id: String,
) -> Result<(), String> {
    let upscaler = upscale_hub::resolve(&db, &model_id).await?;
    let models_root = paths::models_root(&app_data_dir(&app)?);
    let id = upscaler.id();
    let download_id = model_download::download_id(&id);
    registry.plan(
        &download_id,
        &models_root,
        &[upscaler.local_path(&models_root)],
    )?;
    let cancel = registry.register(&download_id)?;
    let outcome = upscale_files::download_upscale_model(
        &app,
        registry.client(),
        &models_root,
        &upscaler,
        &cancel,
    )
    .await;
    registry.release(&download_id);
    download_history::record_if_finished(
        &db,
        DownloadKind::Upscale,
        &id,
        &upscaler.name(),
        &outcome,
    )
    .await;
    model_download::report_outcome(&app, &id, outcome)
}

/// Delete an upscaler's file. A Hub upscaler is also forgotten. Refused while the model downloads or an
/// image job runs. Returns the bytes freed.
#[tauri::command]
pub async fn playground_delete_upscale_model(
    app: AppHandle,
    registry: State<'_, DownloadRegistry>,
    jobs: State<'_, PlaygroundJobs>,
    db: State<'_, DatabaseConnection>,
    model_id: String,
) -> Result<ModelDeletion, String> {
    let upscaler = upscale_hub::resolve(&db, &model_id).await?;
    let models_root = paths::models_root(&app_data_dir(&app)?);
    if jobs.is_running()? {
        return Err("An image is being made. Wait for it to finish, then delete the model.".into());
    }
    // Registering the download id refuses a download of this model until the delete ends.
    let download_id = model_download::download_id(&upscaler.id());
    registry.register(&download_id).map_err(|_| {
        format!(
            "{} is downloading. Cancel the download before deleting it.",
            upscaler.name()
        )
    })?;
    let outcome = delete_upscaler(&db, &models_root, &upscaler).await;
    registry.release(&download_id);
    outcome
}

/// Delete an upscaler's file, then forget its Hub row. The row stays when the file cannot be deleted, so
/// the upscaler is still listed for another try.
async fn delete_upscaler(
    db: &DatabaseConnection,
    models_root: &Path,
    upscaler: &Upscaler,
) -> Result<ModelDeletion, String> {
    let deletion = upscale_files::delete_upscale_model_files(models_root, upscaler).await?;
    upscale_hub::forget(db, upscaler).await?;
    download_history::forget(db, DownloadKind::Upscale, &upscaler.id()).await?;
    Ok(deletion)
}

/// Start one upscaling job in the background and return. Progress arrives as
/// `playground-image-progress` and the end as `playground-image-done`, with the result's `width`
/// and `height`. Fails at once when the picture is not a PNG or JPG within 30 MB and 1024 px on its
/// longest side, the model is not downloaded, the runtime is not installed, or another image is
/// being made. Runs on the CPU: the GPU backend crashes on upscaling.
#[tauri::command]
pub async fn playground_upscale_image(
    app: AppHandle,
    db: State<'_, DatabaseConnection>,
    jobs: State<'_, PlaygroundJobs>,
    request: UpscaleRequest,
) -> Result<(), String> {
    paths::validate_job_id(&request.job_id)?;
    let upscaler = upscale_hub::resolve(&db, &request.model_id).await?;
    let input = input_image::validate_input_image(&request.input_path)?;
    let (width, height) = input_image::image_dimensions(&input.path)?;
    upscale_args::check_input_size(width, height)?;
    let models_root = paths::models_root(&app_data_dir(&app)?);
    if !upscaler.is_downloaded(&models_root) {
        return Err(format!(
            "{} is not downloaded yet. Download it first.",
            upscaler.name()
        ));
    }
    let program = installed_program(&db).await?;
    // The same CPU choice image generation makes when no device is asked for.
    let backend = devices::resolve_backend(&program, None).await?;

    let output_folder = paths::output_folder(&pictures_dir(&app)?);
    tokio::fs::create_dir_all(&output_folder)
        .await
        .map_err(|e| format!("Failed to create {}: {e}", output_folder.display()))?;
    let stem = paths::upscaled_stem(&input.path, &file_timestamp());
    let output = paths::free_output_path(&output_folder, &stem)?;
    let args = upscale_args::upscale_args(
        &upscaler.local_path(&models_root),
        &input.path,
        &output,
        backend.as_deref(),
    );
    jobs.start(
        &app,
        ImageJob {
            job_id: request.job_id,
            program,
            args,
            output,
            steps: 0,
            seed: 0,
            result_size: Some(upscale_args::upscaled_size(width, height)),
        },
    )
}
