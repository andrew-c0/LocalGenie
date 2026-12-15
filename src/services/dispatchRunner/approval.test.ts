import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useToolApprovalStore } from "../../stores/toolApprovalStore";
import type { ChatToolCall } from "../../types";
import {
  APPROVAL_TIMEOUT_MS,
  freshStallState,
  freshSummaryCount,
} from "../../utils/dispatchGuards";
import { readingMeasureOf } from "../../utils/readingProgress";
import { askWhileNeedsYou } from "./approval";
import type { Turn } from "./state";

// The approval queue is real. The Dispatch state, the approval toast and the chat's request are stubbed.
const showApprovalToast = vi.fn();
vi.mock("../approvalToast", () => ({
  showApprovalToast: (...args: unknown[]) => showApprovalToast(...args),
}));

const updateTask = vi.fn();
vi.mock("../../stores/dispatchStore", () => ({
  dispatchTitleNow: () => "Morning news",
  useDispatchStore: {
    getState: () => ({
      update: (...args: unknown[]) => updateTask(...args),
      applyTask: () => undefined,
    }),
  },
}));

vi.mock("../../stores/toolStore", () => ({
  useToolStore: { getState: () => ({ tools: [] }) },
}));

vi.mock("../toolLoop", () => ({
  requestToolApproval: (sessionId: string, call: ChatToolCall, id: string) =>
    useToolApprovalStore.getState().requestApproval({
      id,
      sessionId,
      toolName: call.name,
      arguments: call.arguments,
    }),
}));

vi.mock("./state", () => ({
  findTask: () => undefined,
  taskNamed: () => ({ id: "t1" }),
}));

const CALL: ChatToolCall = {
  id: "c1",
  name: "web_fetch",
  arguments: '{"url":"https://a.example"}',
};

function turnOf(): Turn {
  return {
    taskId: "t1",
    sessionId: "s1",
    modelId: null,
    stopRequested: false,
    approvalTimedOut: false,
    errorShown: false,
    guard: freshStallState(),
    samplingLogged: false,
    summaryCount: freshSummaryCount(),
    reading: readingMeasureOf([]),
    watch: null,
  };
}

/** Lets the question reach the approval queue: its status write is awaited before it is asked. */
async function flush(): Promise<void> {
  await vi.advanceTimersByTimeAsync(0);
}

function pendingCount(): number {
  return useToolApprovalStore.getState().pending.length;
}

function answerFirst(decision: "once" | "deny"): void {
  const [first] = useToolApprovalStore.getState().pending;
  if (!first) throw new Error("no question is open");
  useToolApprovalStore.getState().resolveApproval(first.request.id, decision);
}

/** The status the conversation was written with, in order. */
function statusWrites(): unknown[] {
  return updateTask.mock.calls.map(([, patch]) => (patch as { status?: unknown }).status);
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.clearAllMocks();
  useToolApprovalStore.setState({ pending: [] });
});

afterEach(() => {
  vi.useRealTimers();
});

describe("askWhileNeedsYou: the approval timeout", () => {
  it("is 30 minutes", () => {
    expect(APPROVAL_TIMEOUT_MS).toBe(30 * 60 * 1000);
  });

  it("returns the answer when the user answers in time, and clears the timer", async () => {
    const turn = turnOf();
    const asked = askWhileNeedsYou(turn, CALL);
    await flush();
    expect(pendingCount()).toBe(1);

    answerFirst("once");

    await expect(asked).resolves.toBe("once");
    expect(vi.getTimerCount()).toBe(0);
    expect(turn.approvalTimedOut).toBe(false);
    expect(statusWrites()).toEqual(["needs_you", "running"]);
  });

  it("resolves as timeout after 30 minutes, closes the question and sets the turn's flag", async () => {
    const turn = turnOf();
    const asked = askWhileNeedsYou(turn, CALL);
    await flush();

    await vi.advanceTimersByTimeAsync(APPROVAL_TIMEOUT_MS - 1);
    expect(pendingCount()).toBe(1);

    await vi.advanceTimersByTimeAsync(1);

    await expect(asked).resolves.toBe("timeout");
    expect(pendingCount()).toBe(0);
    expect(turn.approvalTimedOut).toBe(true);
    expect(statusWrites()).toEqual(["needs_you", "running"]);
  });

  it("shows one toast when the question opens, under the id of the queued request", async () => {
    const asked = askWhileNeedsYou(turnOf(), CALL);
    await flush();
    const [first] = useToolApprovalStore.getState().pending;

    expect(showApprovalToast).toHaveBeenCalledTimes(1);
    expect(showApprovalToast).toHaveBeenCalledWith(
      first?.request.id,
      "Dispatch needs your approval",
      "Fetched page in Morning news. Answer with the buttons, or open the app.",
    );
    answerFirst("deny");
    await asked;
  });

  it("refuses a later question of the same turn at once, without asking or notifying", async () => {
    const turn = turnOf();
    const first = askWhileNeedsYou(turn, CALL);
    await flush();
    await vi.advanceTimersByTimeAsync(APPROVAL_TIMEOUT_MS);
    await expect(first).resolves.toBe("timeout");
    const writesAfterFirst = updateTask.mock.calls.length;
    const toastsAfterFirst = showApprovalToast.mock.calls.length;

    await expect(askWhileNeedsYou(turn, CALL)).resolves.toBe("timeout");
    await flush();

    expect(pendingCount()).toBe(0);
    expect(updateTask).toHaveBeenCalledTimes(writesAfterFirst);
    expect(showApprovalToast).toHaveBeenCalledTimes(toastsAfterFirst);
  });

  it("a new turn asks again, even after a timeout in an earlier turn", async () => {
    const earlier = askWhileNeedsYou(turnOf(), CALL);
    await flush();
    await vi.advanceTimersByTimeAsync(APPROVAL_TIMEOUT_MS);
    await expect(earlier).resolves.toBe("timeout");

    const next = askWhileNeedsYou(turnOf(), CALL);
    await flush();

    expect(pendingCount()).toBe(1);
    answerFirst("once");
    await expect(next).resolves.toBe("once");
  });

  it("a stop cancels the question and its timer is cleared", async () => {
    const turn = turnOf();
    const asked = askWhileNeedsYou(turn, CALL);
    await flush();

    useToolApprovalStore.getState().cancelApprovalsFor("s1");

    await expect(asked).resolves.toBe("cancel");
    expect(vi.getTimerCount()).toBe(0);
    expect(turn.approvalTimedOut).toBe(false);
  });

  it("a stop before the question is asked answers cancel without opening it", async () => {
    const turn = { ...turnOf(), stopRequested: true };

    await expect(askWhileNeedsYou(turn, CALL)).resolves.toBe("cancel");

    expect(pendingCount()).toBe(0);
    expect(vi.getTimerCount()).toBe(0);
    expect(showApprovalToast).not.toHaveBeenCalled();
  });
});
