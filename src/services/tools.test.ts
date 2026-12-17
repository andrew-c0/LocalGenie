import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ToolResult } from "../types";

const invokeMock = vi.hoisted(() => vi.fn());
vi.mock("@tauri-apps/api/core", () => ({ invoke: invokeMock }));

import { executeTool, toToolResult } from "./tools";

const base: ToolResult = { ok: true, content: "done", truncated: false, durationMs: 4 };

describe("toToolResult", () => {
  it("keeps a complete image attachment", () => {
    const attachment = { path: "C:\\a.png", name: "a.png", mime: "image/png" };
    expect(toToolResult({ ...base, attachment })).toEqual({ ...base, attachment });
  });

  it("leaves the attachment off a result that has none", () => {
    expect(toToolResult(base)).toEqual(base);
    expect(toToolResult(base)).not.toHaveProperty("attachment");
  });

  it("drops an attachment without a path, since it cannot be read again", () => {
    const result = toToolResult({
      ...base,
      attachment: { path: "", name: "a.png", mime: "image/png" },
    });
    expect(result).toEqual(base);
  });

  it("drops an attachment with a missing field", () => {
    expect(toToolResult({ ...base, attachment: { path: "C:\\a.png", name: "a.png" } })).toEqual(
      base,
    );
  });
});

describe("executeTool", () => {
  beforeEach(() => {
    invokeMock.mockReset();
    invokeMock.mockResolvedValue(base);
  });

  it("sends no result budget when none is given, so the backend default applies", async () => {
    await executeTool("web_fetch", "{}", ["C:/notes"], null);
    const payload = invokeMock.mock.calls[0][1] as Record<string, unknown>;
    expect(payload).toEqual({
      name: "web_fetch",
      arguments: "{}",
      allowedFolders: ["C:/notes"],
      options: { enabledSearchSources: null },
    });
    expect(payload.options).not.toHaveProperty("resultMaxChars");
  });

  it("sends the budget as resultMaxChars in options when one is given", async () => {
    await executeTool("web_fetch", "{}", [], null, 4301);
    expect(invokeMock).toHaveBeenCalledWith("tool_execute", {
      name: "web_fetch",
      arguments: "{}",
      allowedFolders: [],
      options: { enabledSearchSources: null, resultMaxChars: 4301 },
    });
  });

  it("sends no render flag when none is given, so the backend default applies", async () => {
    await executeTool("web_fetch", "{}", [], null, undefined);
    const payload = invokeMock.mock.calls[0][1] as { options: Record<string, unknown> };
    expect(payload.options).not.toHaveProperty("renderPages");
  });

  it("sends renderPages as given, on or off", async () => {
    await executeTool("web_fetch", "{}", [], null, undefined, false);
    expect(invokeMock).toHaveBeenLastCalledWith("tool_execute", {
      name: "web_fetch",
      arguments: "{}",
      allowedFolders: [],
      options: { enabledSearchSources: null, renderPages: false },
    });

    await executeTool("web_fetch", "{}", [], null, 4301, true);
    expect(invokeMock).toHaveBeenLastCalledWith("tool_execute", {
      name: "web_fetch",
      arguments: "{}",
      allowedFolders: [],
      options: { enabledSearchSources: null, resultMaxChars: 4301, renderPages: true },
    });
  });

  it("sends no robots flag when none is given, so the backend default (respect robots.txt) applies", async () => {
    await executeTool("web_fetch", "{}", [], null, undefined, undefined, undefined);
    const payload = invokeMock.mock.calls[0][1] as { options: Record<string, unknown> };
    expect(payload.options).not.toHaveProperty("ignoreRobots");
  });

  it("sends no watch fields when no scheduled run is given (chat and hand-started Dispatch)", async () => {
    await executeTool("web_fetch", "{}", [], null, undefined, undefined, true);
    const payload = invokeMock.mock.calls[0][1] as { options: Record<string, unknown> };
    expect(payload.options).not.toHaveProperty("watchScope");
    expect(payload.options).not.toHaveProperty("watchRun");
  });

  it("sends watchScope and watchRun in options when a scheduled run is given", async () => {
    await executeTool("web_fetch", "{}", [], null, undefined, undefined, true, {
      scope: "sched-1",
      run: "run-9",
    });
    expect(invokeMock).toHaveBeenLastCalledWith("tool_execute", {
      name: "web_fetch",
      arguments: "{}",
      allowedFolders: [],
      options: {
        enabledSearchSources: null,
        ignoreRobots: true,
        watchScope: "sched-1",
        watchRun: "run-9",
      },
    });
  });

  it("sends ignoreRobots as given, on or off", async () => {
    await executeTool("web_fetch", "{}", [], null, undefined, undefined, true);
    expect(invokeMock).toHaveBeenLastCalledWith("tool_execute", {
      name: "web_fetch",
      arguments: "{}",
      allowedFolders: [],
      options: { enabledSearchSources: null, ignoreRobots: true },
    });

    await executeTool("web_fetch", "{}", [], null, undefined, true, false);
    expect(invokeMock).toHaveBeenLastCalledWith("tool_execute", {
      name: "web_fetch",
      arguments: "{}",
      allowedFolders: [],
      options: { enabledSearchSources: null, renderPages: true, ignoreRobots: false },
    });
  });
});
