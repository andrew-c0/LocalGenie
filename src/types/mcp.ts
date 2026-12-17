// MCP servers: saved config, live status and test results.

/** How an MCP server is reached: a program run on this computer (`stdio`), or a streamable HTTP endpoint. */
export type McpTransport = "stdio" | "http";

/** Where an MCP server is in its life. `failed` carries the reason in `McpServerInfo.error`. */
export type McpStatus = "stopped" | "starting" | "running" | "failed";

/**
 * A saved MCP server, as the Rust side keeps it. `id` is empty when a new server is saved; the backend
 * makes the id. Env values and headers are stored as plain text on this computer.
 */
export interface McpServerConfig {
  id: string;
  name: string;
  transport: McpTransport;
  /** stdio: the program to run. */
  command?: string;
  /** stdio: the arguments, in order. */
  args: string[];
  /** stdio: environment variables the program gets. */
  env: Record<string, string>;
  /** http: the endpoint address. */
  url?: string;
  /** http: headers sent with every request. */
  headers: Record<string, string>;
  /** Connect when the app starts. */
  enabled: boolean;
  /** stdio: the working folder the program starts in. Null or empty uses LocalGenie's folder. */
  cwd?: string | null;
  /** Backend-owned short name used in tool names. Kept as the backend sent it; absent for a new server. */
  slug?: string;
}

/** One tool a test connection listed: its name and the description the server gave, if any. */
export interface McpToolSummary {
  name: string;
  description?: string;
}

/** The result of testing an unsaved server. A server that does not connect is `ok: false` with the reason in `error`. */
export interface McpTestResult {
  ok: boolean;
  error?: string;
  tools: McpToolSummary[];
}

/** A saved MCP server with its live status, as `mcp_server_list` and the status event send it. */
export interface McpServerInfo {
  config: McpServerConfig;
  status: McpStatus;
  /** The reason the server failed. Set when `status` is `failed`. */
  error?: string;
  /** Tools the server offers while it is running. */
  toolCount: number;
}
