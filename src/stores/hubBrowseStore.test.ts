import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { HubModel, HubQuery } from "../services/hubApi";

const listHubModels = vi.fn();
vi.mock("../services/hubApi", () => ({
  listHubModels: (query: HubQuery) => listHubModels(query),
}));

import { createHubBrowseStore, type HubBrowseStore } from "./hubBrowseStore";

const repo = (id: string): HubModel => ({ _id: id, id });
const page = (ids: string[]) => ({ models: ids.map(repo), nextCursor: null });

/** Runs one debounced refresh to its end under fake timers. */
async function runRefresh(store: HubBrowseStore): Promise<void> {
  const pending = store.getState().refresh();
  await vi.advanceTimersByTimeAsync(400);
  await pending;
}

beforeEach(() => {
  vi.useFakeTimers();
  listHubModels.mockReset();
});

afterEach(() => {
  vi.useRealTimers();
});

describe("createHubBrowseStore", () => {
  it("sends the default search, the fixed tags and the file list of its options", async () => {
    const store = createHubBrowseStore({
      defaultSearch: "ocr",
      fixedTags: ["image-text-to-text"],
      withSiblings: true,
    });
    listHubModels.mockResolvedValue(page(["owner/ocr-model"]));

    await runRefresh(store);

    expect(listHubModels).toHaveBeenCalledWith(
      expect.objectContaining({
        search: "ocr",
        tags: ["image-text-to-text", "gguf"],
        siblings: true,
      }),
    );
    expect(store.getState().models.map((m) => m.id)).toEqual(["owner/ocr-model"]);
  });

  it("uses the typed search in place of the default", async () => {
    const store = createHubBrowseStore({ defaultSearch: "ocr" });
    listHubModels.mockResolvedValue(page([]));

    store.getState().setSearch("trocr");
    await runRefresh(store);

    expect(listHubModels).toHaveBeenCalledWith(expect.objectContaining({ search: "trocr" }));
  });

  it("sends no default search, fixed tag or file list without options, as the Hugging Face tab", async () => {
    const store = createHubBrowseStore();
    listHubModels.mockResolvedValue(page([]));

    await runRefresh(store);

    const query = listHubModels.mock.calls[0]?.[0] as HubQuery;
    expect(query.search).toBeUndefined();
    expect(query.tags).toEqual(["gguf"]);
    expect(query.siblings).toBeUndefined();
  });

  it("keeps the search and the results of each instance apart", async () => {
    const hub = createHubBrowseStore();
    const ocr = createHubBrowseStore({ defaultSearch: "ocr" });
    listHubModels.mockResolvedValueOnce(page(["hub/one"])).mockResolvedValueOnce(page(["ocr/one"]));

    hub.getState().setSearch("llama");
    await runRefresh(hub);
    await runRefresh(ocr);

    expect(hub.getState().search).toBe("llama");
    expect(ocr.getState().search).toBe("");
    expect(hub.getState().models.map((m) => m.id)).toEqual(["hub/one"]);
    expect(ocr.getState().models.map((m) => m.id)).toEqual(["ocr/one"]);
  });

  it("caches the first page per instance, so one instance does not serve another's results", async () => {
    const first = createHubBrowseStore({ defaultSearch: "ocr" });
    const second = createHubBrowseStore({ defaultSearch: "ocr" });
    listHubModels.mockResolvedValue(page(["owner/a"]));

    await runRefresh(first);
    await runRefresh(first);
    expect(listHubModels).toHaveBeenCalledTimes(1);

    await runRefresh(second);
    expect(listHubModels).toHaveBeenCalledTimes(2);
  });

  it("keeps a failed first page on its own instance", async () => {
    const failing = createHubBrowseStore({ defaultSearch: "ocr" });
    const healthy = createHubBrowseStore({ defaultSearch: "ocr" });
    listHubModels.mockRejectedValueOnce(new Error("offline"));
    listHubModels.mockResolvedValueOnce(page(["owner/ok"]));

    await runRefresh(failing);
    await runRefresh(healthy);

    expect(failing.getState().error).toContain("offline");
    expect(failing.getState().models).toEqual([]);
    expect(healthy.getState().error).toBeNull();
    expect(healthy.getState().models.map((m) => m.id)).toEqual(["owner/ok"]);
  });
});
