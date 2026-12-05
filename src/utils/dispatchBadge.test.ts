import { describe, expect, it } from "vitest";
import type { DispatchStatus, DispatchTask } from "../types";
import { dispatchBadgeOf } from "./dispatchBadge";

const withStatus = (status: DispatchStatus): DispatchTask =>
  ({ id: status, status }) as DispatchTask;

describe("dispatchBadgeOf", () => {
  it("is null when no conversation works or waits", () => {
    expect(dispatchBadgeOf([])).toBeNull();
    expect(dispatchBadgeOf([withStatus("done"), withStatus("failed")])).toBeNull();
  });

  it("counts running and queued conversations, with no attention", () => {
    expect(
      dispatchBadgeOf([withStatus("running"), withStatus("queued"), withStatus("done")]),
    ).toEqual({
      count: 2,
      attention: false,
      tooltip: "2 working",
    });
  });

  it("uses the attention state and names both counts when one needs the user", () => {
    expect(
      dispatchBadgeOf([withStatus("running"), withStatus("running"), withStatus("needs_you")]),
    ).toEqual({ count: 2, attention: true, tooltip: "2 working, 1 needs you" });
  });

  it("shows the number that need the user when none is working", () => {
    expect(dispatchBadgeOf([withStatus("needs_you"), withStatus("needs_you")])).toEqual({
      count: 2,
      attention: true,
      tooltip: "2 needs you",
    });
  });

  it("does not count a stopped or interrupted conversation", () => {
    expect(dispatchBadgeOf([withStatus("stopped"), withStatus("interrupted")])).toBeNull();
  });
});
