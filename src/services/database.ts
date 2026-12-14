import { invoke } from "@tauri-apps/api/core";
import type {
  AttachmentRef,
  ChatSession,
  GenerationStats,
  Message,
  ReplyUsage,
  ServerSettings,
  SessionKind,
  StoredModelSettings,
} from "../types";
import { chatErrorContent } from "../utils/chatError";
import { cleanOverrides, parseStoredOverrides } from "../utils/chatOverrides";
import {
  DISPATCH_SAMPLING_KEY,
  type DispatchSampling,
  dispatchSamplingProblem,
  parseDispatchSampling,
} from "../utils/dispatchSampling";
import { DEFAULT_SERVER_SETTINGS } from "../utils/modelSettings";
import {
  parseToolCalls,
  parseToolRecord,
  serialiseToolCalls,
  serialiseToolRecord,
} from "../utils/toolRecords";

/** Valid message roles — used to validate DB values at runtime. */
const VALID_ROLES = new Set<Message["role"]>(["user", "assistant", "system", "tool"]);

function toValidRole(raw: string): Message["role"] {
  return VALID_ROLES.has(raw as Message["role"]) ? (raw as Message["role"]) : "assistant";
}

/** The kind of a stored row. Anything but a system line or a tool result is plain text. */
function toKind(raw: string): NonNullable<Message["kind"]> {
  if (raw === "system" || raw === "tool") return raw;
  return "text";
}

// ─── Sessions ────────────────────────────────────────────────────

/** Shape returned by the Rust backend. */
interface DbSessionWithMessages {
  id: string;
  title: string;
  model_id: string | null;
  context_chars: number;
  created_at: number;
  updated_at: number;
  pinned: boolean;
  settings_overrides: string | null;
  /** `chat` or `dispatch`. A row that predates the column reads as `chat`. */
  kind: string;
  messages: DbMessageRow[];
  errors: DbChatErrorRow[];
}

interface DbMessageRow {
  id: string;
  session_id: string;
  role: string;
  content: string;
  model_id: string | null;
  created_at: number;
  finish_reason: string | null;
  time_to_first_token_ms: number | null;
  total_time_ms: number | null;
  token_count: number | null;
  prompt_chars: number | null;
  attachments: string | null;
  prompt_tokens: number | null;
  completion_tokens: number | null;
  kind: string;
  system_type: string | null;
  compute: string | null;
  covers_through_id: string | null;
  /** The reply's tool calls as JSON text, or null. Parse with `parseToolCalls`. */
  toolCalls: string | null;
  /** A tool row's record as JSON text, or null. Parse with `parseToolRecord`. */
  toolRecord: string | null;
}

/** The kind of a stored session. Anything but `dispatch` is a conversation. */
function toSessionKind(raw: string): SessionKind {
  return raw === "dispatch" ? "dispatch" : "chat";
}

/** Exact usage of a reply, when both counts are stored. */
function toUsage(m: DbMessageRow): ReplyUsage | undefined {
  if (m.prompt_tokens === null || m.completion_tokens === null) return undefined;
  return { promptTokens: m.prompt_tokens, completionTokens: m.completion_tokens };
}

/** Reads the stored attachment list. Anything that is not a list of refs reads as none. */
function toAttachments(raw: string | null): AttachmentRef[] | undefined {
  if (!raw) return undefined;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed) || parsed.length === 0) return undefined;
    return parsed as AttachmentRef[];
  } catch {
    return undefined;
  }
}

/** Builds `GenerationStats` from a message row. Undefined unless all four columns are set (older rows have none). */
function toGenerationStats(m: DbMessageRow): GenerationStats | undefined {
  if (
    m.time_to_first_token_ms === null ||
    m.total_time_ms === null ||
    m.token_count === null ||
    m.prompt_chars === null
  ) {
    return undefined;
  }
  return {
    timeToFirstToken: m.time_to_first_token_ms,
    totalTime: m.total_time_ms,
    tokenCount: m.token_count,
    promptChars: m.prompt_chars,
  };
}

/** Row of `chat_errors`. `message_id` is null when the error had no reply. */
interface DbChatErrorRow {
  id: string;
  session_id: string;
  message_id: string | null;
  error: string;
  created_at: number;
}

export async function loadSessions(): Promise<ChatSession[]> {
  const rows: DbSessionWithMessages[] = await invoke("load_sessions");
  return rows.map((row) => {
    const messages: Message[] = row.messages.map((m) => ({
      id: m.id,
      role: toValidRole(m.role),
      content: m.content,
      modelId: m.model_id ?? undefined,
      timestamp: m.created_at,
      finishReason: m.finish_reason ?? undefined,
      stats: toGenerationStats(m),
      attachments: toAttachments(m.attachments),
      usage: toUsage(m),
      kind: toKind(m.kind),
      systemType: m.system_type ?? undefined,
      compute: m.compute ?? undefined,
      coversThroughId: m.covers_through_id ?? undefined,
      toolCalls: parseToolCalls(m.toolCalls),
      toolRecord: parseToolRecord(m.toolRecord),
    }));
    // Errors come back as their own rows; show them in time order, after the reply they belong to.
    const errors: Message[] = row.errors.map((e) => ({
      id: e.id,
      role: "assistant",
      content: chatErrorContent(e.error),
      timestamp: e.created_at,
      isError: true,
    }));
    return {
      id: row.id,
      title: row.title,
      modelId: row.model_id ?? undefined,
      contextChars: row.context_chars,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
      pinned: row.pinned,
      settingsOverrides: parseStoredOverrides(row.settings_overrides),
      kind: toSessionKind(row.kind),
      // Array sort is stable, so on equal timestamps the stored message stays first.
      messages: [...messages, ...errors].sort((a, b) => a.timestamp - b.timestamp),
    };
  });
}

export async function saveSession(session: ChatSession): Promise<void> {
  await invoke("save_session", {
    session: {
      id: session.id,
      title: session.title,
      model_id: session.modelId ?? null,
      context_chars: session.contextChars,
      created_at: session.createdAt,
      updated_at: session.updatedAt,
      pinned: session.pinned,
      settings_overrides: session.settingsOverrides
        ? JSON.stringify(cleanOverrides(session.settingsOverrides))
        : null,
      kind: session.kind ?? "chat",
    },
  });
}

export async function deleteSession(id: string): Promise<void> {
  await invoke("delete_session", { id });
}

export async function deleteMessage(id: string): Promise<void> {
  await invoke("delete_message", { id });
}

// ─── Messages ────────────────────────────────────────────────────

export async function saveMessage(sessionId: string, message: Message): Promise<void> {
  await invoke("save_message", {
    sessionId,
    message: {
      id: message.id,
      session_id: sessionId,
      role: message.role,
      content: message.content,
      model_id: message.modelId ?? null,
      created_at: message.timestamp,
      finish_reason: message.finishReason ?? null,
      time_to_first_token_ms: message.stats?.timeToFirstToken ?? null,
      total_time_ms: message.stats?.totalTime ?? null,
      token_count: message.stats?.tokenCount ?? null,
      prompt_chars: message.stats?.promptChars ?? null,
      attachments: message.attachments?.length ? JSON.stringify(message.attachments) : null,
      prompt_tokens: message.usage?.promptTokens ?? null,
      completion_tokens: message.usage?.completionTokens ?? null,
      kind: message.kind ?? "text",
      system_type: message.systemType ?? null,
      compute: message.compute ?? null,
      covers_through_id: message.coversThroughId ?? null,
      toolCalls: serialiseToolCalls(message.toolCalls),
      toolRecord: serialiseToolRecord(message.toolRecord),
    },
  });
}

/** A chat error to persist. `messageId` is the reply it belongs to, or null if there was no reply. */
export interface ChatErrorInput {
  id: string;
  messageId: string | null;
  error: string;
  timestamp: number;
}

export async function saveChatError(sessionId: string, error: ChatErrorInput): Promise<void> {
  await invoke("save_chat_error", {
    error: {
      id: error.id,
      session_id: sessionId,
      message_id: error.messageId,
      error: error.error,
      created_at: error.timestamp,
    },
  });
}

export async function deleteChatError(id: string): Promise<void> {
  await invoke("delete_chat_error", { id });
}

// ─── Model Settings ──────────────────────────────────────────────

/** Saved settings for a model. A setting that was never saved is absent. */
export async function loadModelSettings(modelId: string): Promise<Partial<StoredModelSettings>> {
  return invoke("load_model_settings", { modelId });
}

/** Replaces the saved settings for a model. Unset fields are left out, so they are removed. */
export async function saveModelSettings(
  modelId: string,
  settings: StoredModelSettings,
): Promise<void> {
  const set = Object.fromEntries(Object.entries(settings).filter(([, v]) => v !== undefined));
  await invoke("save_model_settings", { modelId, settings: set });
}

/**
 * The context window the model was downloaded with (read from its GGUF), or null when unknown.
 * Rows are keyed by repo id, so a short model name also matches its repo.
 */
export async function loadNativeContext(modelKey: string): Promise<number | null> {
  const rows = await listDownloadedModels();
  const row = rows.find((r) => r.name === modelKey || r.name.endsWith(`/${modelKey}`));
  return row?.context_size ?? null;
}

// ─── User Preferences ──────────────────────────────────────────

export async function getPreference<T = string>(key: string): Promise<T | null> {
  const raw: string | null = await invoke("get_preference", { key });
  if (raw === null) return null;

  // Values are stored as JSON. Rows written before that are plain text, so fall back to the raw string.
  try {
    return JSON.parse(raw) as T;
  } catch {
    return raw as T;
  }
}

/** Store a preference as JSON, so `getPreference` returns the same type it was given. */
export async function setPreference(key: string, value: unknown, type = "string"): Promise<void> {
  await invoke("set_preference", { key, value: JSON.stringify(value), prefType: type });
}

/** App-wide server settings (Application & Runtime). Falls back to the defaults when unset. */
export async function getServerSettings(): Promise<ServerSettings> {
  const origins = await getPreference<string>("server_origins").catch(() => null);
  const keepalive = await getPreference<number>("server_keepalive").catch(() => null);
  return {
    origins: origins ?? DEFAULT_SERVER_SETTINGS.origins,
    keepalive: keepalive ?? DEFAULT_SERVER_SETTINGS.keepalive,
  };
}

export async function saveServerSettings(settings: ServerSettings): Promise<void> {
  await setPreference("server_origins", settings.origins, "string");
  await setPreference("server_keepalive", settings.keepalive, "number");
}

// ─── Dispatch sampling profile ─────────────────────────────────────

/**
 * The saved Dispatch sampling profile. A missing, unreadable or invalid value reads as the defaults, so a
 * Dispatch conversation always has a profile.
 */
export async function loadDispatchSampling(): Promise<DispatchSampling> {
  const stored = await getPreference<unknown>(DISPATCH_SAMPLING_KEY).catch(() => null);
  return parseDispatchSampling(stored);
}

/** Saves the Dispatch sampling profile as JSON. Rejects a profile with a value out of range. */
export async function saveDispatchSampling(profile: DispatchSampling): Promise<void> {
  const problem = dispatchSamplingProblem(profile);
  if (problem) throw new Error(problem);
  await setPreference(DISPATCH_SAMPLING_KEY, profile, "json");
}

// ─── Downloaded model metadata ─────────────────────────────────────

/** Row returned by the Rust backend. */
export interface DbDownloadedModel {
  name: string;
  precision: string | null;
  context_size: number | null;
  param_count: number | null;
  repo_url: string | null;
  model_card: string | null;
  /** Facet summary as JSON text, or null. Parse with `parseFacets`. */
  facets: string | null;
  /** When the model was first kept on this device (epoch ms). */
  created_at: number;
  /** RAM the model needs apart from the context window, in bytes. Null until computed. */
  base_ram_bytes: number | null;
  /** KV-cache RAM for the model's saved context window, in bytes. Null until computed. */
  context_ram_bytes: number | null;
  /** True when the RAM figures use a flat factor or the model's files could not be read. */
  ram_approximate: boolean | null;
}

export async function listDownloadedModels(): Promise<DbDownloadedModel[]> {
  return invoke("list_downloaded_models");
}

export async function upsertDownloadedModel(
  name: string,
  precision: string | null,
  contextSize: number | null,
  paramCount: number | null,
  repoUrl?: string | null,
  modelCard?: string | null,
  facets?: string | null,
): Promise<void> {
  const params: Record<string, unknown> = { name, precision, contextSize, paramCount };
  if (repoUrl !== undefined) params.repoUrl = repoUrl;
  if (modelCard !== undefined) params.modelCard = modelCard;
  if (facets !== undefined) params.facets = facets;
  await invoke("upsert_downloaded_model", params);
}

export async function deleteDownloadedModel(name: string): Promise<void> {
  await invoke("delete_downloaded_model", { name });
}
