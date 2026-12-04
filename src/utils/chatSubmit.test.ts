import { describe, expect, it } from "vitest";
import { type ChatSubmitState, canSubmitChat } from "./chatSubmit";

const ready: ChatSubmitState = {
  busy: false,
  dispatchRunning: false,
  cliLock: null,
  serverRunning: true,
};

describe("canSubmitChat", () => {
  it("is true when nothing is busy, the CLI is installed and the server runs", () => {
    expect(canSubmitChat(ready)).toBe(true);
  });

  it("is false while a reply or summary runs, in any chat", () => {
    expect(canSubmitChat({ ...ready, busy: true })).toBe(false);
  });

  it("is false while a Dispatch turn holds the model", () => {
    expect(canSubmitChat({ ...ready, dispatchRunning: true })).toBe(false);
  });

  it("is false when the CLI is missing, with the reason kept out of the answer", () => {
    expect(canSubmitChat({ ...ready, cliLock: "Install the GenieX CLI" })).toBe(false);
  });

  it("is false when the server is stopped", () => {
    expect(canSubmitChat({ ...ready, serverRunning: false })).toBe(false);
  });
});
