import type { AttachmentRef } from "./chat";

// Chat tools: call status and approval, grants, tool specs and risk, tool results and definitions, and approval toasts.

/** How a tool call ended. `error` ran and failed; `denied` and `cancelled` never ran. */
export type ToolStatus = "ok" | "error" | "denied" | "cancelled";

/** How a tool call was approved: `auto` (no prompt), `once` (this call) or `chat` (for this chat). */
export type ToolApproval = "auto" | "once" | "chat";

/**
 * A tool a conversation may run without asking again, for one target. The target is a host (`web_fetch`), a folder
 * (the file tools) or "" for the whole tool. Kept per conversation, in the database, until the conversation goes.
 */
export interface ToolGrant {
  sessionId: string;
  toolName: string;
  target: string;
  /** When the grant was made, in milliseconds since the epoch. */
  createdAt: number;
}

/** The three fields that name a grant. Used to add or remove one. */
export type ToolGrantKey = Pick<ToolGrant, "sessionId" | "toolName" | "target">;

/** The record a `tool` row keeps: the call, its outcome and how it was approved. Stored as JSON. */
export interface ToolRecord {
  callId: string;
  name: string;
  /** The raw JSON string the model sent. */
  arguments: string;
  status: ToolStatus;
  durationMs?: number;
  approval: ToolApproval;
  /** True when the result was cut to the size limit. */
  truncated?: boolean;
  /**
   * Files the tool made for the user to see or play (a picture, a speech clip). Never sent to the model: they are not
   * in the row's attachments.
   */
  displayAttachments?: AttachmentRef[];
}

/** The button a user clicked on an approval toast: "allow" runs the call once, "deny" refuses it. */
export type ApprovalToastAction = "allow" | "deny";

/** Payload of the `approval-toast-action` event. `requestId` is the id of the tool approval the toast asked about. */
export interface ApprovalToastEvent {
  requestId: string;
  action: ApprovalToastAction;
}

/** `read` touches files the user allowed; `write` changes files the user allowed; `network` reaches the internet; `external` runs on an MCP server the user added. */
export type ToolRisk = "read" | "network" | "external" | "write";

/** Where a tool comes from: built into the app (`native`), or an MCP server the user added (`mcp`). */
export type ToolSource = "native" | "mcp";

/** A tool the registry offers, as `tool_list` returns it. `serverId` and `serverName` are set for an MCP tool only. */
export interface ToolSpec {
  id: string;
  name: string;
  description: string;
  /** JSON schema of the arguments. */
  parameters: Record<string, unknown>;
  risk: ToolRisk;
  source: ToolSource;
  serverId?: string;
  serverName?: string;
}

/** One web search source the backend offers (`web_search_sources`). */
export interface SearchSourceInfo {
  id: string;
  label: string;
  /** The host a search sends the query to. */
  host: string;
  /** What the source is good for, one short line. */
  description: string;
}

/** A file a tool read for the model to see, such as an image. The path is read again when the chat sends it. */
export interface ToolResultAttachment {
  path: string;
  name: string;
  mime: string;
}

/**
 * The scheduled run a `web_fetch` call belongs to. `scope` is the schedule id; `run` is the same for every call of one
 * scheduled run and different on the next one, so the backend can say what changed since the previous run.
 */
export interface WatchRun {
  scope: string;
  run: string;
}

/** Outcome of one `tool_execute` call. A failure is a normal result the model can read (`ok: false`). */
export interface ToolResult {
  ok: boolean;
  content: string;
  truncated: boolean;
  durationMs: number;
  /** Set when the tool read a file the model may be shown. Absent otherwise. */
  attachment?: ToolResultAttachment;
}

/** An OpenAI-style tool object, the shape the `tools` argument of `chat_completion` takes. */
export interface ToolDefinition {
  type: "function";
  function: {
    name: string;
    description: string;
    parameters: Record<string, unknown>;
  };
}
