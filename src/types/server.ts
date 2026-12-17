// GenieX server: status, start options, app-wide server settings, runtime versions and log lines.

export interface ServerStatus {
  running: boolean;
  port: number;
  models: string[];
}

/** Result of `force_stop_server`: whether the server this app started was stopped, and how many outside servers were. */
export interface ForceStopResult {
  stoppedOwn: boolean;
  stoppedExternal: number;
}

/** Runtime versions reported by `geniex version`. Null when the CLI does not report one. */
export interface RuntimeVersions {
  llamaCpp: string | null;
  qairt: string | null;
}

/** App-wide server settings (Application & Runtime). Applied when the server starts. */
export interface ServerSettings {
  origins: string;
  keepalive: number;
}

export interface ServerStartOptions {
  port?: number;
  compute?: string;
  nctx?: number;
  ngl?: number;
  origins?: string;
  keepalive?: number;
}

/** One line of `geniex serve` output, as sent by the backend. */
export interface ServerLogLine {
  /** Order within the live buffer. In a stored day it is only the index within that day. */
  seq: number;
  /** When the line was captured, in epoch milliseconds. */
  timestamp: number;
  stream: "stdout" | "stderr";
  message: string;
}
