import { invoke } from "@tauri-apps/api/core";
import type {
  ImageGenerateRequest,
  ImageHubModelRequest,
  ImageModel,
  OcrModel,
  OcrRequest,
  PlaygroundDeleteResult,
  PlaygroundDevice,
  PlaygroundDownloadRecord,
  SpeechEnhanceRequest,
  SpeechHubKind,
  SpeechHubModelRequest,
  SpeechHubRelease,
  SpeechModel,
  SpeechSynthesizeRequest,
  SpeechTranscribeRequest,
  UpscaleHubModel,
  UpscaleHubModelRequest,
  UpscaleModel,
  UpscaleRequest,
} from "../types";

/** Event carrying `PlaygroundDownloadProgress` while a model's files are fetched. */
export const PLAYGROUND_DOWNLOAD_PROGRESS_EVENT = "playground-download-progress";
/** Event carrying `PlaygroundDownloadDone` once a model download ends. */
export const PLAYGROUND_DOWNLOAD_DONE_EVENT = "playground-download-done";
/** Event carrying `PlaygroundImageProgress` while an image is generated. */
export const PLAYGROUND_IMAGE_PROGRESS_EVENT = "playground-image-progress";
/** Event carrying `PlaygroundImageDone` once a generation ends. */
export const PLAYGROUND_IMAGE_DONE_EVENT = "playground-image-done";
/** Event carrying `PlaygroundSpeechProgress` while a transcription, a speech synthesis or an audio to audio job runs. */
export const PLAYGROUND_SPEECH_PROGRESS_EVENT = "playground-speech-progress";
/** Event carrying `PlaygroundSpeechDone` once a speech job ends. */
export const PLAYGROUND_SPEECH_DONE_EVENT = "playground-speech-done";
/** Event carrying `PlaygroundOcrDone` once an OCR job ends. */
export const PLAYGROUND_OCR_DONE_EVENT = "playground-ocr-done";

/** The Playground models the app downloaded, for Recent activity. */
export async function listPlaygroundDownloads(): Promise<PlaygroundDownloadRecord[]> {
  return invoke("list_playground_downloads");
}

/** Every image model the Playground knows, with its download state. */
export async function listImageModels(): Promise<ImageModel[]> {
  return invoke("playground_image_models");
}

/** Download every file of an image model. Resolves when the download has finished. */
export async function downloadImageModel(modelId: string): Promise<void> {
  return invoke("playground_download_model", { modelId });
}

/**
 * List a Hugging Face GGUF file as a Playground image model, so the download can run. Its files are not downloaded
 * here: the download runs through `downloadImageModel`. Resolves to the model id, `hub:<repo>:<file>`.
 */
export async function addImageHubModel(request: ImageHubModelRequest): Promise<string> {
  return invoke("playground_add_image_hub_model", {
    repo: request.repo,
    fileName: request.fileName,
    sizeBytes: request.sizeBytes,
    family: request.family,
  });
}

/** Compute devices the installed stable-diffusion.cpp build reports. Rejects when the runtime is not installed. */
export async function listComputeDevices(): Promise<PlaygroundDevice[]> {
  return invoke("playground_list_devices");
}

/** Delete a model's files that no other downloaded model uses. Rejects while it downloads or a generation runs. */
export async function deleteImageModel(modelId: string): Promise<PlaygroundDeleteResult> {
  return invoke("playground_delete_model", { modelId });
}

/** Start an image generation. Resolves right after the job starts; the result comes as an event. */
export async function generateImage(request: ImageGenerateRequest): Promise<void> {
  return invoke("playground_generate_image", { request });
}

/** Stop a running generation. The backend reports the stop through `playground-image-done`. */
export async function cancelImage(jobId: string): Promise<void> {
  return invoke("playground_cancel_image", { jobId });
}

/** Every upscaling model the Playground knows, with its download state. */
export async function listUpscaleModels(): Promise<UpscaleModel[]> {
  return invoke("playground_upscale_models");
}

/**
 * The upscaling model files of the Hugging Face repo. `refresh` asks Hugging Face again instead of the copy the
 * backend keeps. Rejects when the repo cannot be read (offline, or Hugging Face is unreachable).
 */
export async function listUpscaleHubModels(refresh: boolean): Promise<UpscaleHubModel[]> {
  return invoke("playground_upscale_hub_models", { refresh });
}

/**
 * List a repo file among the upscaling models, so it can be downloaded. Its file is not downloaded here: the
 * download runs through `downloadUpscaleModel`. Resolves to the model id.
 */
export async function addUpscaleHubModel(request: UpscaleHubModelRequest): Promise<string> {
  return invoke("playground_add_upscale_hub_model", {
    fileName: request.fileName,
    sizeBytes: request.sizeBytes,
  });
}

/** Download an upscaling model. Progress and the end arrive as the `playground-download-*` events. Resolves when the download has finished. */
export async function downloadUpscaleModel(modelId: string): Promise<void> {
  return invoke("playground_download_upscale_model", { modelId });
}

/** Delete an upscaling model's file. Rejects while it downloads or a job runs. */
export async function deleteUpscaleModel(modelId: string): Promise<PlaygroundDeleteResult> {
  return invoke("playground_delete_upscale_model", { modelId });
}

/** Start an upscale job. Resolves right after the job starts; the result comes as `playground-image-done`. Cancel with `cancelImage`. */
export async function upscaleImage(request: UpscaleRequest): Promise<void> {
  return invoke("playground_upscale_image", { request });
}

/** Read a saved image as a data URL, so the webview can show it. */
export async function readImage(path: string): Promise<string> {
  return invoke("playground_read_image", { path });
}

/** Read the picture an image to image job edits, as a data URL, so the webview can show it. */
export async function readInputImage(path: string): Promise<string> {
  return invoke("playground_read_input_image", { path });
}

/** Open the folder of a saved image with the file selected. */
export async function revealImage(path: string): Promise<void> {
  return invoke("playground_reveal_image", { path });
}

/** Every speech model (speech to text and text to speech) with its download state and voices. */
export async function listSpeechModels(): Promise<SpeechModel[]> {
  return invoke("playground_speech_models");
}

/**
 * The speech model assets of one sherpa-onnx GitHub release (`kind` picks it). `refresh` asks GitHub again instead of
 * the copy the backend keeps. Rejects when the release cannot be read (offline, or GitHub is unreachable).
 */
export async function listSpeechHubReleases(
  kind: SpeechHubKind,
  refresh: boolean,
): Promise<SpeechHubRelease[]> {
  return invoke("playground_speech_hub_releases", { kind, refresh });
}

/**
 * List a release asset among the speech models, so it can be downloaded. Its files are not downloaded here: the
 * download runs through `downloadSpeechModel`. Resolves to the model id, `hub:<asset>`.
 */
export async function addSpeechHubModel(request: SpeechHubModelRequest): Promise<string> {
  return invoke("playground_add_speech_hub_model", {
    assetName: request.assetName,
    sizeBytes: request.sizeBytes,
    kind: request.kind,
  });
}

/** Download every file of a speech model. Resolves when the download has finished. */
export async function downloadSpeechModel(modelId: string): Promise<void> {
  return invoke("playground_download_speech_model", { modelId });
}

/** Delete a speech model's files that no other downloaded model uses. Rejects while it downloads or a job runs. */
export async function deleteSpeechModel(modelId: string): Promise<PlaygroundDeleteResult> {
  return invoke("playground_delete_speech_model", { modelId });
}

/** Start a transcription. Resolves right after the job starts; the transcript comes as an event. */
export async function transcribeSpeech(request: SpeechTranscribeRequest): Promise<void> {
  return invoke("playground_transcribe", { request });
}

/** Start a speech synthesis. Resolves right after the job starts; the saved file comes as an event. */
export async function synthesizeSpeech(request: SpeechSynthesizeRequest): Promise<void> {
  return invoke("playground_synthesize", { request });
}

/** Start an audio to audio job (clean up or split). Resolves right after the job starts; the saved files come as an event. */
export async function enhanceAudio(request: SpeechEnhanceRequest): Promise<void> {
  return invoke("playground_enhance_audio", { request });
}

/** Stop a running speech job. The backend reports the stop through `playground-speech-done`. */
export async function cancelSpeech(jobId: string): Promise<void> {
  return invoke("playground_cancel_speech", { jobId });
}

/** Save a recording as a temp WAV copy. Resolves to the saved file's path. `bytes` is the whole file. */
export async function storeAudio(bytes: number[], extension: string): Promise<string> {
  return invoke("playground_store_audio", { bytes, extension });
}

/** Read a saved audio file as a data URL, so the webview's audio player can play it. */
export async function readAudio(path: string): Promise<string> {
  return invoke("playground_read_audio", { path });
}

/** Open the folder of a saved audio file with the file selected. */
export async function revealAudio(path: string): Promise<void> {
  return invoke("playground_reveal_audio", { path });
}

/** Every OCR model the Playground knows, with its download state. */
export async function listOcrModels(): Promise<OcrModel[]> {
  return invoke("playground_ocr_models");
}

/** Download an OCR model. Progress and the end arrive as the `playground-download-*` events. Resolves when the download has finished. */
export async function downloadOcrModel(modelId: string): Promise<void> {
  return invoke("playground_download_ocr_model", { modelId });
}

/**
 * List a Hugging Face repo among the OCR models, so the GenieX server can run it. Its files are not
 * downloaded here: the download runs through the normal Hugging Face pipeline. Resolves when it is listed.
 */
export async function addOcrHubModel(repo: string): Promise<void> {
  return invoke("playground_ocr_add_hub_model", { repo });
}

/** Delete an OCR model's files. Rejects while it downloads or a job runs. */
export async function deleteOcrModel(modelId: string): Promise<PlaygroundDeleteResult> {
  return invoke("playground_delete_ocr_model", { modelId });
}

/** Start an OCR job on the running GenieX server. Resolves right after the job starts; the result comes as `playground-ocr-done`. */
export async function runOcr(request: OcrRequest): Promise<void> {
  return invoke("playground_ocr_run", { request });
}

/** Stop a running OCR job. The backend reports the stop through `playground-ocr-done`. */
export async function cancelOcr(jobId: string): Promise<void> {
  return invoke("playground_cancel_ocr", { jobId });
}

/** Ask where to save the recognised text and write it there. Resolves to the saved path, or null when cancelled. */
export async function saveOcrText(text: string, defaultName: string): Promise<string | null> {
  return invoke("playground_save_ocr_text", { text, defaultName });
}
