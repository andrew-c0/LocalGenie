import { useOcrStore } from "../stores/ocrStore";
import { usePlaygroundStore } from "../stores/playgroundStore";
import { useSpeechStore } from "../stores/speechStore";
import { listImageModels, listOcrModels, listSpeechModels, listUpscaleModels } from "./playground";

/**
 * The Playground catalogs the Media tools' Settings cards read: the image, upscaling, speech and OCR models. The Playground's
 * stores keep them up to date (downloads and deletes refresh them); a catalog not loaded yet is read once here. The
 * tools themselves read the catalogs when they run, so a failed read here only leaves a card without its model list.
 */

async function loadImageCatalogIfMissing(): Promise<void> {
  if (usePlaygroundStore.getState().models !== null) return;
  try {
    usePlaygroundStore.getState().setModels(await listImageModels());
  } catch (err) {
    console.warn("[tools] The image models are unavailable:", err);
  }
}

async function loadUpscaleCatalogIfMissing(): Promise<void> {
  if (usePlaygroundStore.getState().upscaleModels !== null) return;
  try {
    usePlaygroundStore.getState().setUpscaleModels(await listUpscaleModels());
  } catch (err) {
    console.warn("[tools] The upscaling models are unavailable:", err);
  }
}

async function loadSpeechCatalogIfMissing(): Promise<void> {
  if (useSpeechStore.getState().models !== null) return;
  try {
    useSpeechStore.getState().setModels(await listSpeechModels());
  } catch (err) {
    console.warn("[tools] The speech models are unavailable:", err);
  }
}

async function loadOcrCatalogIfMissing(): Promise<void> {
  if (useOcrStore.getState().models !== null) return;
  try {
    useOcrStore.getState().setModels(await listOcrModels());
  } catch (err) {
    console.warn("[tools] The OCR models are unavailable:", err);
  }
}

/** Reads the image, upscaling, speech and OCR catalogs when they are not loaded. Never rejects: a failed read leaves its card without a list. */
export async function ensureAppToolCatalogs(): Promise<void> {
  await Promise.all([
    loadImageCatalogIfMissing(),
    loadUpscaleCatalogIfMissing(),
    loadSpeechCatalogIfMissing(),
    loadOcrCatalogIfMissing(),
  ]);
}
