import { beforeEach, describe, expect, it } from "vitest";
import { type ApprovalRequest, useToolApprovalStore } from "../stores/toolApprovalStore";
import { answerToastRequest, decisionForToast } from "./approvalToast";

const OPEN_IDS = ["r1", "r2"];

describe("decisionForToast", () => {
  it("maps Allow to a single run of the call", () => {
    expect(decisionForToast({ requestId: "r1", action: "allow" }, OPEN_IDS)).toBe("once");
  });

  it("maps Deny to a refusal", () => {
    expect(decisionForToast({ requestId: "r2", action: "deny" }, OPEN_IDS)).toBe("deny");
  });

  it("ignores a request that is not open, for either button", () => {
    expect(decisionForToast({ requestId: "gone", action: "allow" }, OPEN_IDS)).toBeNull();
    expect(decisionForToast({ requestId: "gone", action: "deny" }, OPEN_IDS)).toBeNull();
  });

  it("ignores a click when no request is open", () => {
    expect(decisionForToast({ requestId: "r1", action: "allow" }, [])).toBeNull();
  });
});

describe("answerToastRequest", () => {
  const REQUEST: ApprovalRequest = {
    id: "r1",
    sessionId: "s1",
    toolName: "web_fetch",
    arguments: "{}",
  };

  beforeEach(() => {
    useToolApprovalStore.setState({ pending: [] });
  });

  it("resolves the open approval with the mapped decision", async () => {
    const answered = useToolApprovalStore.getState().requestApproval(REQUEST);

    answerToastRequest({ requestId: "r1", action: "allow" });

    await expect(answered).resolves.toBe("once");
    expect(useToolApprovalStore.getState().pending).toHaveLength(0);
  });

  it("ignores an unknown id, and leaves the open request waiting", () => {
    useToolApprovalStore.getState().requestApproval(REQUEST);

    answerToastRequest({ requestId: "unknown", action: "deny" });

    expect(useToolApprovalStore.getState().pending).toHaveLength(1);
  });

  it("ignores a click on an approval the user already answered in the app", async () => {
    const answered = useToolApprovalStore.getState().requestApproval(REQUEST);
    useToolApprovalStore.getState().resolveApproval("r1", "deny");
    await expect(answered).resolves.toBe("deny");

    expect(() => answerToastRequest({ requestId: "r1", action: "allow" })).not.toThrow();
    expect(useToolApprovalStore.getState().pending).toHaveLength(0);
  });
});
