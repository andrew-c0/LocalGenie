import { describe, expect, it, vi } from "vitest";
import { createHubListStore } from "./hubListStore";

interface Item {
  id: string;
}

const ITEM: Item = { id: "one" };
const FALLBACK = "Could not read the items.";

/** A store over a read the test controls. */
function storeWith(read: (refresh: boolean) => Promise<Item[]>) {
  return createHubListStore(read, FALLBACK);
}

describe("createHubListStore", () => {
  it("reads the list with the refresh flag it is given", async () => {
    const calls: boolean[] = [];
    const store = storeWith(async (refresh) => {
      calls.push(refresh);
      return [ITEM];
    });
    store.getState().loadIfNeeded();
    await vi.waitFor(() => expect(store.getState().isLoading).toBe(false));
    expect(calls).toEqual([false]);
    expect(store.getState().items).toEqual([ITEM]);
    await store.getState().load(true);
    expect(calls).toEqual([false, true]);
  });

  it("does not read again once a read has succeeded, when loadIfNeeded runs", async () => {
    let reads = 0;
    const store = storeWith(async () => {
      reads += 1;
      return [ITEM];
    });
    await store.getState().load(false);
    store.getState().loadIfNeeded();
    expect(reads).toBe(1);
  });

  it("keeps the first-read error apart from the items, with the text of the failure", async () => {
    const store = storeWith(async () => {
      throw "connection refused";
    });
    await store.getState().load(false);
    expect(store.getState().items).toBeNull();
    expect(store.getState().error).toBe("connection refused");
  });

  it("uses the fallback message when the failure has no text", async () => {
    const store = storeWith(async () => {
      throw new Error("");
    });
    await store.getState().load(false);
    expect(store.getState().error).toBe(FALLBACK);
  });

  it("keeps the rows when a refresh fails, and shows the error beside them", async () => {
    let fail = false;
    const store = storeWith(async () => {
      if (fail) throw "network is unreachable";
      return [ITEM];
    });
    await store.getState().load(false);
    fail = true;
    await store.getState().load(true);
    expect(store.getState().items).toEqual([ITEM]);
    expect(store.getState().error).toBe("network is unreachable");
  });

  it("clears the error when a later read succeeds", async () => {
    let fail = true;
    const store = storeWith(async () => {
      if (fail) throw "offline";
      return [ITEM];
    });
    await store.getState().load(false);
    fail = false;
    await store.getState().load(true);
    expect(store.getState().error).toBeNull();
    expect(store.getState().items).toEqual([ITEM]);
  });

  it("ignores a read asked for while one is running", async () => {
    let reads = 0;
    let finish: () => void = () => {};
    const store = storeWith(
      () =>
        new Promise<Item[]>((resolve) => {
          reads += 1;
          finish = () => resolve([ITEM]);
        }),
    );
    const first = store.getState().load(false);
    await store.getState().load(true);
    expect(reads).toBe(1);
    finish();
    await first;
  });
});
