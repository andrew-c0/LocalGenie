import { beforeEach, describe, expect, it, vi } from "vitest";
import type { DispatchMemory } from "../types";
import { useDispatchMemoryStore, withMemory, withoutMemory } from "./dispatchMemoryStore";

const listDispatchMemory = vi.fn();
const saveDispatchMemory = vi.fn();
const suggestDispatchMemory = vi.fn();
const deleteDispatchMemory = vi.fn();
const loadDispatchMemoryEnabled = vi.fn();
const saveDispatchMemoryEnabled = vi.fn();
vi.mock("../services/dispatchMemory", () => ({
  listDispatchMemory: () => listDispatchMemory(),
  saveDispatchMemory: (...args: unknown[]) => saveDispatchMemory(...args),
  suggestDispatchMemory: (...args: unknown[]) => suggestDispatchMemory(...args),
  deleteDispatchMemory: (...args: unknown[]) => deleteDispatchMemory(...args),
  loadDispatchMemoryEnabled: () => loadDispatchMemoryEnabled(),
  saveDispatchMemoryEnabled: (...args: unknown[]) => saveDispatchMemoryEnabled(...args),
}));

function entry(
  id: string,
  content: string,
  createdAt: number,
  status: DispatchMemory["status"] = "active",
): DispatchMemory {
  return { id, content, status, sourceTaskId: null, createdAt, updatedAt: createdAt };
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(console, "warn").mockImplementation(() => undefined);
  useDispatchMemoryStore.setState({ memories: [], loaded: false, loadError: null, enabled: true });
});

describe("the list helpers", () => {
  it("puts an entry in place of the one with its id, or adds it, oldest first", () => {
    const list = [entry("a", "A", 1), entry("c", "C", 3)];
    expect(withMemory(list, entry("b", "B", 2)).map((item) => item.id)).toEqual(["a", "b", "c"]);
    expect(withMemory(list, entry("a", "A2", 1)).map((item) => item.content)).toEqual(["A2", "C"]);
  });

  it("removes the entry with the id and keeps the rest", () => {
    expect(
      withoutMemory([entry("a", "A", 1), entry("b", "B", 2)], "a").map((item) => item.id),
    ).toEqual(["b"]);
  });
});

describe("load", () => {
  it("reads the list oldest first and the saved switch", async () => {
    listDispatchMemory.mockResolvedValue([entry("b", "B", 2), entry("a", "A", 1)]);
    loadDispatchMemoryEnabled.mockResolvedValue(false);

    await useDispatchMemoryStore.getState().load();

    const state = useDispatchMemoryStore.getState();
    expect(state.loaded).toBe(true);
    expect(state.memories.map((item) => item.id)).toEqual(["a", "b"]);
    expect(state.enabled).toBe(false);
  });

  it("is on when the switch was never saved", async () => {
    listDispatchMemory.mockResolvedValue([]);
    loadDispatchMemoryEnabled.mockResolvedValue(null);

    await useDispatchMemoryStore.getState().load();

    expect(useDispatchMemoryStore.getState().enabled).toBe(true);
  });

  it("keeps the first-load failure as the raw error, and can load again", async () => {
    const failure = new Error("database locked");
    listDispatchMemory.mockRejectedValueOnce(failure);
    await useDispatchMemoryStore.getState().load();
    expect(useDispatchMemoryStore.getState().loaded).toBe(false);
    expect(useDispatchMemoryStore.getState().loadError).toBe(failure);

    listDispatchMemory.mockResolvedValueOnce([entry("a", "A", 1)]);
    loadDispatchMemoryEnabled.mockResolvedValue(true);
    await useDispatchMemoryStore.getState().load();
    expect(useDispatchMemoryStore.getState().loadError).toBeNull();
    expect(useDispatchMemoryStore.getState().loaded).toBe(true);
  });
});

describe("save", () => {
  it("puts the saved entry into the list", async () => {
    const saved = entry("a", "Lives in Lisbon", 1);
    saveDispatchMemory.mockResolvedValue(saved);

    const result = await useDispatchMemoryStore
      .getState()
      .save({ id: null, content: "Lives in Lisbon" });

    expect(saveDispatchMemory).toHaveBeenCalledWith({ id: null, content: "Lives in Lisbon" });
    expect(result).toBe(saved);
    expect(useDispatchMemoryStore.getState().memories).toEqual([saved]);
  });

  it("leaves the list as it was when the save is refused, and rejects with the reason", async () => {
    const existing = entry("a", "A", 1);
    useDispatchMemoryStore.setState({ memories: [existing] });
    saveDispatchMemory.mockRejectedValue(new Error("The memory keeps at most 50 entries."));

    await expect(
      useDispatchMemoryStore.getState().save({ id: null, content: "B" }),
    ).rejects.toThrow("at most 50");
    expect(useDispatchMemoryStore.getState().memories).toEqual([existing]);
  });
});

describe("suggest", () => {
  it("adds the suggestion for the conversation", async () => {
    suggestDispatchMemory.mockResolvedValue(entry("s", "Prefers tea", 5, "suggested"));

    await useDispatchMemoryStore.getState().suggest("Prefers tea", "task-1");

    expect(suggestDispatchMemory).toHaveBeenCalledWith("Prefers tea", "task-1");
    expect(useDispatchMemoryStore.getState().memories.map((item) => item.status)).toEqual([
      "suggested",
    ]);
  });

  it("does not add a second row for a fact suggested before (the backend returns the existing one)", async () => {
    useDispatchMemoryStore.setState({ memories: [entry("s", "Prefers tea", 5, "suggested")] });
    suggestDispatchMemory.mockResolvedValue(entry("s", "Prefers tea", 5, "suggested"));

    await useDispatchMemoryStore.getState().suggest("Prefers tea", "task-2");

    expect(useDispatchMemoryStore.getState().memories).toHaveLength(1);
  });

  it("rejects with the backend's reason and adds nothing", async () => {
    suggestDispatchMemory.mockRejectedValue(new Error("Too many suggestions are waiting."));

    await expect(useDispatchMemoryStore.getState().suggest("A", "task-1")).rejects.toThrow(
      "Too many",
    );
    expect(useDispatchMemoryStore.getState().memories).toEqual([]);
  });
});

describe("remove", () => {
  it("removes the entry, and keeps it when the delete is refused", async () => {
    useDispatchMemoryStore.setState({ memories: [entry("a", "A", 1), entry("b", "B", 2)] });
    deleteDispatchMemory.mockResolvedValueOnce(undefined);
    await useDispatchMemoryStore.getState().remove("a");
    expect(useDispatchMemoryStore.getState().memories.map((item) => item.id)).toEqual(["b"]);

    deleteDispatchMemory.mockRejectedValueOnce(new Error("not found"));
    await expect(useDispatchMemoryStore.getState().remove("b")).rejects.toThrow("not found");
    expect(useDispatchMemoryStore.getState().memories.map((item) => item.id)).toEqual(["b"]);
  });
});

describe("setEnabled", () => {
  it("saves the switch and shows it", async () => {
    saveDispatchMemoryEnabled.mockResolvedValue(undefined);
    await useDispatchMemoryStore.getState().setEnabled(false);
    expect(saveDispatchMemoryEnabled).toHaveBeenCalledWith(false);
    expect(useDispatchMemoryStore.getState().enabled).toBe(false);
  });

  it("keeps the switch as it was when the save fails", async () => {
    saveDispatchMemoryEnabled.mockRejectedValue(new Error("disk full"));
    await expect(useDispatchMemoryStore.getState().setEnabled(false)).rejects.toThrow("disk full");
    expect(useDispatchMemoryStore.getState().enabled).toBe(true);
  });
});
