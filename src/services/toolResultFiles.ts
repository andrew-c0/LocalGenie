import { attachmentDataUrl } from "../utils/attachmentDataUrl";
import { readAttachment, revealAttachment } from "./attachments";
import { readAudio, readImage, revealAudio, revealImage } from "./playground";

/** The technical reason when a chat attachment has no bytes to show. */
export const NO_ATTACHMENT_DATA_MESSAGE = "The file could not be read.";

type PathReader = (path: string) => Promise<string>;
type PathRevealer = (path: string) => Promise<void>;

/**
 * Reads a file a tool row shows. The Playground reader runs first, since it covers the files the tools made. When it
 * refuses (a tool's input file, such as a picked picture or clip, lies outside the Playground folders), the chat
 * attachment reader runs instead. When both fail, the last error is thrown.
 */
async function readWithFallback(readSaved: PathReader, path: string): Promise<string> {
  try {
    return await readSaved(path);
  } catch {
    const file = await readAttachment(path);
    const dataUrl = attachmentDataUrl(file);
    if (dataUrl === null) throw new Error(NO_ATTACHMENT_DATA_MESSAGE);
    return dataUrl;
  }
}

/**
 * Opens the folder of a file a tool row shows. Same order as `readWithFallback`: the Playground first, then the chat
 * attachment reveal. When both fail, the last error is thrown.
 */
async function revealWithFallback(revealSaved: PathRevealer, path: string): Promise<void> {
  try {
    await revealSaved(path);
  } catch {
    await revealAttachment(path);
  }
}

/** A picture a tool row shows, as a data URL. Module-level, so the hook that calls it gets a stable reference. */
export function readToolImage(path: string): Promise<string> {
  return readWithFallback(readImage, path);
}

/** A speech clip a tool row plays, as a data URL. Module-level, so the hook that calls it gets a stable reference. */
export function readToolAudio(path: string): Promise<string> {
  return readWithFallback(readAudio, path);
}

/** Opens the folder of a picture a tool row shows, with the file selected. */
export function revealToolImage(path: string): Promise<void> {
  return revealWithFallback(revealImage, path);
}

/** Opens the folder of a speech clip a tool row plays, with the file selected. */
export function revealToolAudio(path: string): Promise<void> {
  return revealWithFallback(revealAudio, path);
}
