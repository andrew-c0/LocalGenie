import type {
  AttachmentFile,
  AttachmentKind,
  AttachmentRef,
  CapabilityEntry,
  CapabilityKey,
  ChatContentPart,
  ChatMessageContent,
} from "../types";
import { READ_TEXT_IMAGE_TOOL, TRANSCRIBE_AUDIO_TOOL } from "./appTools";
import { capabilityMap } from "./capabilityStatus";
import { scanConfirmed } from "./modelCapabilities";
import { fileSection } from "./systemPrompt";
import { hasExtension, NOT_PICTURE_TEXT, PICTURE_INPUT_RULE } from "./toolInputFile";
import { audioReferenceLine, isWavName, NOT_WAV_TEXT } from "./transcribeInput";

/** Most files one message can carry. */
export const MAX_ATTACHMENTS_PER_MESSAGE = 4;

/** A file picked for the next message. `id` is local; it is not sent. */
export type PendingAttachment = AttachmentFile & { id: string };

/** Every kind of file, in the order the attach menu lists them. */
export const ATTACHMENT_KINDS: readonly AttachmentKind[] = ["image", "audio", "text"];

/** The file-reading tool that can take a kind of file when the model cannot take it itself. */
interface ReaderRule {
  tool: string;
  /** True for a file name the tool can read. */
  accepts: (name: string) => boolean;
  /** Why the model is refused a file the tool cannot read. */
  refusal: string;
  /** The line that stands in for the file in the model's text: its name, its path and the tool to call. */
  referenceLine: (file: { name: string; path: string }) => string;
  /**
   * The line for a file the model already takes as content: it says the model has the file, and gives the path for
   * `tool` only, for a tool that needs the file itself.
   */
  pathLine: (file: { name: string; path: string }) => string;
}

/**
 * How one kind of file reaches a model. `capability` is the setting the model must confirm to take the file itself (as a
 * picture or audio part); null means every model takes it. `reader`, when set, is the tool that reads the file from its
 * path instead, so the file can go to a model that cannot take it.
 */
interface KindRule {
  label: string;
  capability: CapabilityKey | null;
  reader?: ReaderRule;
}

const KIND_RULES: Record<AttachmentKind, KindRule> = {
  image: {
    label: "Image",
    capability: "vision",
    reader: {
      tool: READ_TEXT_IMAGE_TOOL,
      accepts: (name) => hasExtension(name, PICTURE_INPUT_RULE.extensions),
      refusal: NOT_PICTURE_TEXT,
      referenceLine: (file) =>
        `[Attached image: ${file.name} at ${file.path}. Call ${READ_TEXT_IMAGE_TOOL} with this path to read its text.]`,
      pathLine: (file) =>
        `[Attached image: ${file.name}, shown here, saved at ${file.path}. You can already see it; use this path only for a tool that needs the file, such as ${READ_TEXT_IMAGE_TOOL}.]`,
    },
  },
  audio: {
    label: "Audio",
    capability: "audio",
    reader: {
      tool: TRANSCRIBE_AUDIO_TOOL,
      accepts: isWavName,
      refusal: NOT_WAV_TEXT,
      referenceLine: audioReferenceLine,
      pathLine: (file) =>
        `[Attached audio: ${file.name}, heard here, saved at ${file.path}. You can already hear it; use this path only for a tool that needs the file, such as ${TRANSCRIBE_AUDIO_TOOL}.]`,
    },
  },
  text: { label: "Text file", capability: null },
};

const NO_KINDS: ReadonlySet<AttachmentKind> = new Set();

export function attachmentKindLabel(kind: AttachmentKind): string {
  return KIND_RULES[kind].label;
}

/** The kinds of file that tools read while `toolOn` is true for their tool. */
export function kindsReadBy(toolOn: (toolName: string) => boolean): ReadonlySet<AttachmentKind> {
  return new Set(
    ATTACHMENT_KINDS.filter((kind) => {
      const reader = KIND_RULES[kind].reader;
      return reader !== undefined && toolOn(reader.tool);
    }),
  );
}

/** True when the model takes a kind of file as content: its scan confirms the capability. No results confirm nothing. */
export function modelTakes(kind: AttachmentKind, entries: CapabilityEntry[] | null): boolean {
  const capability = KIND_RULES[kind].capability;
  if (capability === null) return true;
  return entries !== null && scanConfirmed(capabilityMap(entries)[capability]);
}

/**
 * The kinds that go to the model as a reference line: the readable kinds (their reader tool is on) the model cannot
 * take as content.
 */
export function referenceKindsFor(
  readable: ReadonlySet<AttachmentKind>,
  entries: CapabilityEntry[] | null,
): ReadonlySet<AttachmentKind> {
  return new Set([...readable].filter((kind) => !modelTakes(kind, entries)));
}

/** Whether a model may receive a kind of file, and why not when it may not. */
export interface AttachmentGate {
  allowed: boolean;
  /** Shown beside a disabled menu item or in the send error. */
  reason?: string;
}

/**
 * Gate for one kind of file. A kind the model takes as content is allowed when its scan confirms the capability. A kind
 * whose reader tool is on (`readable`) is allowed whatever the scan says: such a file goes as a reference line, and the
 * reader decides the file (see `refusalOf`). Null entries mean the model's results are not loaded yet.
 */
export function attachmentGate(
  kind: AttachmentKind,
  entries: CapabilityEntry[] | null,
  readable: ReadonlySet<AttachmentKind> = NO_KINDS,
): AttachmentGate {
  const rule = KIND_RULES[kind];
  if (rule.capability === null) return { allowed: true };
  if (rule.reader && readable.has(kind)) return { allowed: true };
  if (entries === null) {
    return { allowed: false, reason: "Model not loaded. Load a model to attach this." };
  }
  if (!modelTakes(kind, entries)) {
    return { allowed: false, reason: "Not confirmed for this model. Run the settings scan." };
  }
  return { allowed: true };
}

/**
 * Why one file cannot go to the model, or null when it can. A file of a readable kind the model cannot take goes as a
 * reference line for its reader, so only a file the reader accepts (by its name) can go; any other file follows the gate.
 */
export function refusalOf(
  file: Pick<AttachmentRef, "kind" | "name">,
  entries: CapabilityEntry[] | null,
  readable: ReadonlySet<AttachmentKind> = NO_KINDS,
): string | null {
  const reader = KIND_RULES[file.kind].reader;
  if (reader && readable.has(file.kind) && !modelTakes(file.kind, entries)) {
    return reader.accepts(file.name) ? null : reader.refusal;
  }
  const gate = attachmentGate(file.kind, entries, readable);
  return gate.allowed ? null : (gate.reason ?? "The model cannot take this file.");
}

/** The distinct reasons the files cannot be sent with this model. Empty when all of them may be sent. */
export function sendRefusals(
  files: Pick<AttachmentRef, "kind" | "name">[],
  entries: CapabilityEntry[] | null,
  readable: ReadonlySet<AttachmentKind> = NO_KINDS,
): string[] {
  const reasons = files.map((file) => refusalOf(file, entries, readable));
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
  /**
   * Kinds that go as a reference line, not as content, because the model cannot take them (their reader tool reads the
   * file from its path). The line carries the path, so such a file gets no second path line.
   */
  asReference?: ReadonlySet<AttachmentKind>;
  /**
   * Kinds whose path a file-reading tool needs. Each such file also gets a line with its path, in addition to its own
   * content (the picture or the audio still goes to the model).
   */
  pathLinesFor?: ReadonlySet<AttachmentKind>;
}

/**
 * The line for a file the model takes as content (its picture or audio goes to the model too). It tells the model it
 * already has the file, and gives the path for the reader tool of its kind only.
 */
export function attachedPathLine(file: {
  kind: AttachmentKind;
  name: string;
  path: string;
}): string {
  const reader = KIND_RULES[file.kind].reader;
  return reader
    ? reader.pathLine(file)
    : `[Attached ${file.kind}: ${file.name}, saved at ${file.path}.]`;
}

/**
 * Content of a user message sent to the server. Text files are inlined with the same delimiters as
 * system prompt files. Images and audio become content parts. Without media the content stays a
 * plain string, so text-only messages are sent as before. The options (see `AttachmentTextOptions`) add
 * the lines that give paths to the model, and send the files the model cannot take as reference lines only.
 */
export function userMessageContent(
  text: string,
  pending: PendingAttachment[],
  options: AttachmentTextOptions = {},
): ChatMessageContent {
  const { asReference = NO_KINDS, pathLinesFor = NO_KINDS } = options;
  const textPieces = [
    text,
    ...pending.flatMap((p): string[] => {
      if (p.kind === "text" && p.text) return [fileSection(p.name, p.text)];
      const reader = KIND_RULES[p.kind].reader;
      if (reader && asReference.has(p.kind)) return [reader.referenceLine(p)];
      if (p.path && pathLinesFor.has(p.kind)) return [attachedPathLine(p)];
      return [];
    }),
  ].filter((piece) => piece.trim() !== "");
  const media = pending.flatMap((p): ChatContentPart[] => {
    if (asReference.has(p.kind)) return [];
    if (p.kind === "image" && p.data) {
      return [{ type: "image_url", image_url: { url: `data:${p.mime};base64,${p.data}` } }];
    }
    if (p.kind === "audio" && p.data) {
      return [{ type: "input_audio", input_audio: { data: p.data, format: audioFormat(p.mime) } }];
    }
    return [];
  });
  const joined = textPieces.join("\n\n");
  if (media.length === 0) return joined;
  return [...(joined ? [{ type: "text" as const, text: joined }] : []), ...media];
}
