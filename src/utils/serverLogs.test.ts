import { describe, expect, it } from "vitest";
import type { ServerSettings } from "../types";
import {
  EXTERNAL_SERVER_LOGS_MESSAGE,
  emptyLogsMessage,
  isExternalServer,
  NO_SERVER_LOGS_MESSAGE,
} from "./serverLogs";

const OPTIONS = {} as ServerSettings;

describe("isExternalServer", () => {
  it("is true for a running server whose settings are unknown", () => {
    expect(isExternalServer(true, null)).toBe(true);
  });

  it("is false for a server this app started (settings known)", () => {
    expect(isExternalServer(true, OPTIONS)).toBe(false);
  });

  it("is false when no server runs", () => {
    expect(isExternalServer(false, null)).toBe(false);
    expect(isExternalServer(false, OPTIONS)).toBe(false);
  });
});

describe("emptyLogsMessage", () => {
  it("explains an outside server", () => {
    expect(emptyLogsMessage(true)).toBe(EXTERNAL_SERVER_LOGS_MESSAGE);
  });

  it("keeps the normal empty state otherwise", () => {
    expect(emptyLogsMessage(false)).toBe(NO_SERVER_LOGS_MESSAGE);
  });
});
