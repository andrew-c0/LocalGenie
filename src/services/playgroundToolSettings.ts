import { parseSwapPolicy, type SwapPolicy } from "../utils/toolModelSwap";
import { parseToolServerPort } from "../utils/toolServerPort";
import * as db from "./database";

/**
 * The saved choices of the Playground tools (the image, speech and OCR models the model's tools use, the speech
 * voice, when a job frees the chat model, and the port of the OCR tool's server). A model that is not saved, or not
 * installed any more, is resolved by the pure picks in `utils/appToolModels.ts`; these functions only read and write
 * the preferences.
 */

export const TOOL_IMAGE_MODEL_KEY = "tool_image_model";
export const TOOL_SPEECH_MODEL_KEY = "tool_speech_model";
export const TOOL_SPEECH_VOICE_KEY = "tool_speech_voice";
export const TOOL_SWAP_POLICY_KEY = "tool_swap_policy";
export const TOOL_TRANSCRIBE_MODEL_KEY = "tool_transcribe_model";
export const TOOL_OCR_MODEL_KEY = "tool_ocr_model";
export const TOOL_SERVER_PORT_KEY = "tool_server_port";

/** The saved speech to text model id, or null when none is saved. */
export async function loadToolTranscribeModel(): Promise<string | null> {
  return db.getPreference<string>(TOOL_TRANSCRIBE_MODEL_KEY);
}

export async function saveToolTranscribeModel(modelId: string): Promise<void> {
  await db.setPreference(TOOL_TRANSCRIBE_MODEL_KEY, modelId, "string");
}

/** The saved image model id, or null when none is saved. */
export async function loadToolImageModel(): Promise<string | null> {
  return db.getPreference<string>(TOOL_IMAGE_MODEL_KEY);
}

export async function saveToolImageModel(modelId: string): Promise<void> {
  await db.setPreference(TOOL_IMAGE_MODEL_KEY, modelId, "string");
}

/** The saved speech model id, or null when none is saved. */
export async function loadToolSpeechModel(): Promise<string | null> {
  return db.getPreference<string>(TOOL_SPEECH_MODEL_KEY);
}

export async function saveToolSpeechModel(modelId: string): Promise<void> {
  await db.setPreference(TOOL_SPEECH_MODEL_KEY, modelId, "string");
}

/** The saved OCR model id, or null when none is saved. */
export async function loadToolOcrModel(): Promise<string | null> {
  return db.getPreference<string>(TOOL_OCR_MODEL_KEY);
}

export async function saveToolOcrModel(modelId: string): Promise<void> {
  await db.setPreference(TOOL_OCR_MODEL_KEY, modelId, "string");
}

/** The saved speech voice id, or null when none is saved or the stored value is not a number. */
export async function loadToolSpeechVoice(): Promise<number | null> {
  const raw = await db.getPreference<unknown>(TOOL_SPEECH_VOICE_KEY);
  return typeof raw === "number" ? raw : null;
}

export async function saveToolSpeechVoice(voiceId: number): Promise<void> {
  await db.setPreference(TOOL_SPEECH_VOICE_KEY, voiceId, "number");
}

/** The saved port of the OCR tool's server. The default when nothing usable is saved. */
export async function loadToolServerPort(): Promise<number> {
  return parseToolServerPort(await db.getPreference<unknown>(TOOL_SERVER_PORT_KEY));
}

export async function saveToolServerPort(port: number): Promise<void> {
  await db.setPreference(TOOL_SERVER_PORT_KEY, port, "number");
}

/** The saved swap policy. The default ("whenShort") when nothing is saved. */
export async function loadToolSwapPolicy(): Promise<SwapPolicy> {
  return parseSwapPolicy(await db.getPreference<unknown>(TOOL_SWAP_POLICY_KEY));
}

export async function saveToolSwapPolicy(policy: SwapPolicy): Promise<void> {
  await db.setPreference(TOOL_SWAP_POLICY_KEY, policy, "string");
}
