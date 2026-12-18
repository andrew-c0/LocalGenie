import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  MESSAGE_SEARCH_DELAY_MS,
  type MessageSearchOutcome,
  messageSearchStateFor,
  NO_MESSAGE_SEARCH,
  startMessageSearch,
} from "./messageSearch";

/** A promise the test settles by hand, to answer a search after the query has changed. */
function deferred<T>() {
  let resolve: (value: T) => void = () => undefined;
  let reject: (reason: unknown) => void = () => undefined;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

describe("startMessageSearch", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("waits the quiet time before it searches, then reports the ids it found", async () => {
    const search = vi.fn(() => Promise.resolve(["s1", "s2"]));
    const report = vi.fn<(outcome: MessageSearchOutcome) => void>();

    startMessageSearch("hello", search, report);
    await vi.advanceTimersByTimeAsync(MESSAGE_SEARCH_DELAY_MS - 1);
    expect(search).not.toHaveBeenCalled();

    await vi.advanceTimersByTimeAsync(1);
    expect(search).toHaveBeenCalledWith("hello");
    expect(report).toHaveBeenCalledWith({
      query: "hello",
      sessionIds: new Set(["s1", "s2"]),
      failed: false,
    });
  });

  it("searches nothing when it is cancelled during the quiet time", async () => {
    const search = vi.fn(() => Promise.resolve(["s1"]));
    const report = vi.fn();

    const cancel = startMessageSearch("hello", search, report);
    cancel();
    await vi.advanceTimersByTimeAsync(MESSAGE_SEARCH_DELAY_MS * 2);

    expect(search).not.toHaveBeenCalled();
    expect(report).not.toHaveBeenCalled();
  });

  it("drops an answer for a query the user has moved on from", async () => {
    const answer = deferred<string[]>();
    const search = vi.fn(() => answer.promise);
    const report = vi.fn();

    const cancel = startMessageSearch("old", search, report);
    await vi.advanceTimersByTimeAsync(MESSAGE_SEARCH_DELAY_MS);
    expect(search).toHaveBeenCalledWith("old");

    cancel();
    answer.resolve(["s1"]);
    await vi.runAllTimersAsync();

    expect(report).not.toHaveBeenCalled();
  });

  it("reports a failure with no ids, so the page can fall back to the titles", async () => {
    const search = vi.fn(() => Promise.reject(new Error("database closed")));
    const report = vi.fn<(outcome: MessageSearchOutcome) => void>();

    startMessageSearch("hello", search, report);
    await vi.advanceTimersByTimeAsync(MESSAGE_SEARCH_DELAY_MS);

    expect(report).toHaveBeenCalledWith({
      query: "hello",
      sessionIds: new Set(),
      failed: true,
    });
  });
});

describe("messageSearchStateFor", () => {
  const found: MessageSearchOutcome = {
    query: "hello",
    sessionIds: new Set(["s1"]),
    failed: false,
  };

  it("gives the ids of the search for the query on screen", () => {
    expect(messageSearchStateFor(found, "hello")).toEqual({
      sessionIds: new Set(["s1"]),
      failed: false,
    });
  });

  it("gives no ids while the search for this query is pending", () => {
    expect(messageSearchStateFor(found, "hello world")).toEqual(NO_MESSAGE_SEARCH);
    expect(messageSearchStateFor(null, "hello")).toEqual(NO_MESSAGE_SEARCH);
  });

  it("gives no ids for a blank query, whatever the last outcome was", () => {
    expect(messageSearchStateFor(found, "")).toEqual(NO_MESSAGE_SEARCH);
  });

  it("passes a failure through", () => {
    const failed: MessageSearchOutcome = { query: "hello", sessionIds: new Set(), failed: true };
    expect(messageSearchStateFor(failed, "hello").failed).toBe(true);
  });
});
