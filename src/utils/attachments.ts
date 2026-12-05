import type {
  AttachmentFile,
  AttachmentKind,
  AttachmentRef,
  CapabilityEntry,
  CapabilityKey,
  ChatContentPart,
  ChatMessageContent,
} from "../types";
import { capabilityMap } from "./capabilityStatus";
import { scanConfirmed } from "./modelCapabilities";
import { fileSection } from "./systemPrompt";
import { audioReferenceLine, isWavName, NOT_WAV_TEXT } from "./transcribeInput";

/** Most files one message can carry. */
export const MAX_ATTACHMENTS_PER_MESSAGE = 4;

/** A file picked for the next message. `id` is local; it is not sent. */
export type PendingAttachment = AttachmentFile & { id: string };

/** The setting that must be confirmed before the model may receive a kind of file. Text needs none. */
const KIND_KEY: Record<AttachmentKind, CapabilityKey | null> = {
  image: "vision",
  audio: "audio",
  text: null,
};

const KIND_LABEL: Record<AttachmentKind, string> = {
  image: "Image",
  audio: "Audio",
  text: "Text file",
};

export function attachmentKindLabel(kind: AttachmentKind): string {
  return KIND_LABEL[kind];
}

/** Whether a model may receive a kind of file, and why not when it may not. */
export interface AttachmentGate {
  allowed: boolean;
  /** Shown beside a disabled menu item or in the send error. */
  reason?: string;
}

/** True when the model's scan confirms it takes audio itself (the clip is sent as `input_audio`). */
export function modelTakesAudio(entries: CapabilityEntry[] | null): boolean {
  return entries !== null && scanConfirmed(capabilityMap(entries).audio);
}

/**
 * Gate for one kind of file. A kind is allowed only when the model's current scan result for the
 * matching setting is "works". Null entries mean the model's results are not loaded yet. Audio is
 * allowed whenever `transcribeOn` is set: a clip the model cannot take is sent as a path the
 * transcription tool reads (see `refusalOf`).
 */
export function attachmentGate(
  kind: AttachmentKind,
  entries: CapabilityEntry[] | null,
  transcribeOn = false,
): AttachmentGate {
  const key = KIND_KEY[kind];
  if (key === null) return { allowed: true };
  if (kind === "audio" && transcribeOn) return { allowed: true };
  if (entries === null) {
    return { allowed: false, reason: "Model not loaded. Load a model to attach this." };
  }
  if (!scanConfirmed(capabilityMap(entries)[key])) {
    return { allowed: false, reason: "Not confirmed for this model. Run the settings scan." };
  }
  return { allowed: true };
}

/**
 * Why one file cannot go to the model, or null when it can. An audio file the model cannot take (with transcription
 * on) goes as a path for `transcribe_audio`, so only a WAV file can; any other file follows the gate.
 */
export function refusalOf(
  file: Pick<AttachmentRef, "kind" | "name">,
  entries: CapabilityEntry[] | null,
  transcribeOn: boolean,
): string | null {
  if (file.kind === "audio" && transcribeOn && !modelTakesAudio(entries)) {
    return isWavName(file.name) ? null : NOT_WAV_TEXT;
  }
  const gate = attachmentGate(file.kind, entries, transcribeOn);
  return gate.allowed ? null : (gate.reason ?? "The model cannot take this file.");
}

/** The distinct reasons the files cannot be sent with this model. Empty when all of them may be sent. */
export function sendRefusals(
  files: Pick<AttachmentRef, "kind" | "name">[],
  entries: CapabilityEntry[] | null,
  transcribeOn: boolean,
): string[] {
  const reasons = files.map((file) => refusalOf(file, entries, transcribeOn));
  return [...new Set(reasons.filter((reason): reason is string => reason !== null))];
}

/** Stored form of a pending file: the name and size, never the contents. */
export function attachmentRef(file: PendingAttachment): AttachmentRef {
  const chars =
    file.kind === "text" && file.text ? fileSection(file.name, file.text).length : undefined;
  return {
    id: file.id,
    kind: file.kind,
    name: file.name,
    size: file.size,
    path: file.path,
    chars,
  };
}

/** Longest file name shown on a tile, extension and dots included. */
const MAX_SHOWN_NAME_LENGTH = 30;

/**
 * File name for a tile. A name longer than the limit keeps its extension and ends with "..." before
 * it, for example "a-very-long-recording-name-that-goes-on...wav". The full name is the tooltip.
 */
export function shortFileName(name: string, max = MAX_SHOWN_NAME_LENGTH): string {
  if (name.length <= max) return name;
  const dot = name.lastIndexOf(".");
  // An extension is kept only when a base name remains beside it.
  const ext = dot > 0 && name.length - dot < max / 2 ? name.slice(dot + 1) : "";
  const base = ext ? name.slice(0, dot) : name;
  const suffix = ext ? `...${ext}` : "...";
  return `${base.slice(0, max - suffix.length)}${suffix}`;
}

/** Audio format name the server takes, from the MIME type the backend reported. */
function audioFormat(mime: string | null): "wav" | "mp3" {
  return mime === "audio/wav" ? "wav" : "mp3";
}

/**
 * How a user message's files are written for the model. Nothing set sends them as they are.
 */
export interface AttachmentTextOptions {
  /** Audio goes as a line with its path (for `transcribe_audio`), not as audio, because the model cannot take it. */
  audioAsReference?: boolean;
  /**
   * Kinds of file whose path a file-reading tool needs. Each such file also gets a line with its path, in addition
   * to its own content (the picture or the audio still goes to the model). Audio sent as a reference already has its
   * path in its line, so it gets no second line.
   */
  pathLinesFor?: ReadonlySet<AttachmentKind>;
}

/** The line that gives a file's path to the model, so a tool that reads files of its kind can be given it. */
export function attachedPathLine(file: {
  kind: AttachmentKind;
  name: string;
  path: string;
}): string {
  return `[Attached ${file.kind}: ${file.name} at ${file.path}. Tools that read files can use this path.]`;
}

/**
 * Content of a user message sent to the server. Text files are inlined with the same delimiters as
 * system prompt files. Images and audio become content parts. Without media the content stays a
 * plain string, so text-only messages are sent as before. The options (see `AttachmentTextOptions`) add
 * the lines that give paths to the model.
 */
export function userMessageContent(
  text: string,
  pending: PendingAttachment[],
  options: AttachmentTextOptions = {},
): ChatMessageContent {
  const { audioAsReference = false, pathLinesFor } = options;
  const textPieces = [
    text,
    ...pending.flatMap((p): string[] => {
      if (p.kind === "text" && p.text) return [fileSection(p.name, p.text)];
      if (p.kind === "audio" && audioAsReference) return [audioReferenceLine(p)];
      if (p.path && pathLinesFor?.has(p.kind)) return [attachedPathLine(p)];
      return [];
    }),
  ].filter((piece) => piece.trim() !== "");
  const media = pending.flatMap((p): ChatContentPart[] => {
    if (p.kind === "image" && p.data) {
      return [{ type: "image_url", image_url: { url: `data:${p.mime};base64,${p.data}` } }];
    }
    if (p.kind === "audio" && p.data && !audioAsReference) {
      return [{ type: "input_audio", input_audio: { data: p.data, format: audioFormat(p.mime) } }];
    }
    return [];
  });
  const joined = textPieces.join("\n\n");
  if (media.length === 0) return joined;
  return [...(joined ? [{ type: "text" as const, text: joined }] : []), ...media];
}
