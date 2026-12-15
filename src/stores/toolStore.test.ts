import { beforeEach, describe, expect, it, vi } from "vitest";
import { APP_TOOLS } from "../utils/appTools";

const listTools = vi.fn();
const listSearchSources = vi.fn();
vi.mock("../services/tools", () => ({
  listTools: () => listTools(),
  listSearchSources: () => listSearchSources(),
}));

const loadAllowedFolders = vi.fn();
const loadToolStates = vi.fn();
const saveAllowedFolders = vi.fn();
const saveToolState = vi.fn();
const loadSearchSourceIds = vi.fn();
const saveSearchSourceIds = vi.fn();
const loadDispatchToolStates = vi.fn();
const saveDispatchToolState = vi.fn();
const loadRenderPages = vi.fn();
const saveRenderPages = vi.fn();
const loadGroupMemory = vi.fn();
const saveGroupMemory = vi.fn();
vi.mock("../services/toolSettings", () => ({
  loadGroupMemory: (scope: string, groupKey: string) => loadGroupMemory(scope, groupKey),
  saveGroupMemory: (scope: string, groupKey: string, memory: unknown) =>
    saveGroupMemory(scope, groupKey, memory),
  loadAllowedFolders: () => loadAllowedFolders(),
  loadRenderPages: () => loadRenderPages(),
  saveRenderPages: (on: boolean) => saveRenderPages(on),
  loadToolStates: (names: string[]) => loadToolStates(names),
  loadDispatchToolStates: (names: string[]) => loadDispatchToolStates(names),
  loadSearchSourceIds: () => loadSearchSourceIds(),
  saveAllowedFolders: (folders: string[]) => saveAllowedFolders(folders),
  saveSearchSourceIds: (ids: string[]) => saveSearchSourceIds(ids),
  saveToolState: (name: string, state: string) => saveToolState(name, state),
  saveDispatchToolState: (name: string, state: string) => saveDispatchToolState(name, state),
}));

const toastError = vi.fn();
const addToolGrant = vi.fn();
const listToolGrants = vi.fn();
const removeToolGrant = vi.fn();
vi.mock("../services/toolGrants", () => ({
  addToolGrant: (grant: unknown) => addToolGrant(grant),
  listToolGrants: () => listToolGrants(),
  removeToolGrant: (grant: unknown) => removeToolGrant(grant),
}));

vi.mock("../utils/toast", () => ({
  toast: { error: (title: string, body?: string) => toastError(title, body) },
}));

import type { SearchSourceInfo, ToolSpec } from "../types";
import { useToolStore } from "./toolStore";

const sources: SearchSourceInfo[] = [
  { id: "wikipedia", label: "Wikipedia", host: "en.wikipedia.org", description: "Facts." },
  { id: "hacker_news", label: "Hacker News", host: "hn.algolia.com", description: "Tech." },
];

const specs: ToolSpec[] = [
  {
    id: "list_directory",
    name: "list_directory",
    description: "List a folder.",
    parameters: {},
    risk: "read",
    source: "native",
  },
  {
    id: "read_text_file",
    name: "read_text_file",
    description: "Read a text file.",
    parameters: {},
    risk: "read",
    source: "native",
  },
];

const initialState = {
  states: {},
  dispatchStates: {},
  allowedFolders: [],
  tools: [],
  searchSources: [],
  enabledSearchSources: [],
  renderPages: true,
  loaded: false,
  loadError: null,
  chatGrants: {},
  chatDisabled: {},
};

/** A store that has loaded: one folder allowed, one tool on. */
function loadedState() {
  useToolStore.setState({
    ...initialState,
    tools: specs,
    states: { list_directory: "on", read_text_file: "off" },
    allowedFolders: ["C:\\Work"],
    loaded: true,
  });
}

describe("toolStore", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(console, "warn").mockImplementation(() => undefined);
    saveToolState.mockResolvedValue(undefined);
    saveDispatchToolState.mockResolvedValue(undefined);
    loadDispatchToolStates.mockResolvedValue({});
    saveAllowedFolders.mockResolvedValue(undefined);
    saveSearchSourceIds.mockResolvedValue(undefined);
    addToolGrant.mockResolvedValue(undefined);
    removeToolGrant.mockResolvedValue(undefined);
    listToolGrants.mockResolvedValue([]);
    listSearchSources.mockResolvedValue([]);
    loadSearchSourceIds.mockResolvedValue([]);
    loadRenderPages.mockResolvedValue(true);
    useToolStore.setState(initialState);
  });

  describe("load", () => {
    it("reads the tools, the saved states, the folders and the search sources", async () => {
      listTools.mockResolvedValue(specs);
      loadAllowedFolders.mockResolvedValue(["C:\\Work"]);
      loadToolStates.mockResolvedValue({ list_directory: "ask", read_text_file: "off" });
      loadDispatchToolStates.mockResolvedValue({ list_directory: "on" });
      listSearchSources.mockResolvedValue(sources);
      loadSearchSourceIds.mockResolvedValue(["wikipedia"]);
      loadRenderPages.mockResolvedValue(false);

      await useToolStore.getState().load();

      const state = useToolStore.getState();
      const appNames = APP_TOOLS.map((tool) => tool.name);
      expect(loadToolStates).toHaveBeenCalledWith([
        "list_directory",
        "read_text_file",
        ...appNames,
      ]);
      expect(loadDispatchToolStates).toHaveBeenCalledWith([
        "list_directory",
        "read_text_file",
        ...appNames,
      ]);
      expect(state.tools).toEqual([...specs, ...APP_TOOLS]);
      expect(state.states).toEqual({ list_directory: "ask", read_text_file: "off" });
      expect(state.dispatchStates).toEqual({ list_directory: "on" });
      expect(state.allowedFolders).toEqual(["C:\\Work"]);
      expect(state.searchSources).toEqual(sources);
      expect(state.enabledSearchSources).toEqual(["wikipedia"]);
      expect(state.renderPages).toBe(false);
      expect(state.loaded).toBe(true);
      expect(state.loadError).toBeNull();
    });

    it("stays unloaded when the search sources fail to load, so a retry shows them", async () => {
      const failure = new Error("sources unavailable");
      listTools.mockResolvedValue(specs);
      loadAllowedFolders.mockResolvedValue([]);
      listSearchSources.mockRejectedValue(failure);
      loadSearchSourceIds.mockResolvedValue([]);

      await useToolStore.getState().load();

      expect(useToolStore.getState().loaded).toBe(false);
      expect(useToolStore.getState().loadError).toBe(failure);
    });

    it("keeps the error and stays unloaded when the tool list fails", async () => {
      const failure = "tool registry unavailable";
      listTools.mockRejectedValue(failure);
      loadAllowedFolders.mockResolvedValue([]);

      await useToolStore.getState().load();

      const state = useToolStore.getState();
      expect(state.loaded).toBe(false);
      expect(state.loadError).toBe(failure);
      expect(state.states).toEqual({});
    });

    it("clears the error when a retry starts and then succeeds", async () => {
      useToolStore.setState({ loadError: "old failure" });
      listTools.mockResolvedValue(specs);
      loadAllowedFolders.mockResolvedValue([]);
      loadToolStates.mockResolvedValue({});

      await useToolStore.getState().load();

      expect(useToolStore.getState().loadError).toBeNull();
      expect(useToolStore.getState().loaded).toBe(true);
    });
  });

  describe("ensureLoaded", () => {
    function readsSucceed(): void {
      listTools.mockResolvedValue(specs);
      loadAllowedFolders.mockResolvedValue([]);
      loadToolStates.mockResolvedValue({});
    }

    it("loads the settings when they are not loaded", async () => {
      readsSucceed();

      await useToolStore.getState().ensureLoaded();

      expect(listTools).toHaveBeenCalledTimes(1);
      expect(useToolStore.getState().loaded).toBe(true);
      expect(useToolStore.getState().tools).toEqual([...specs, ...APP_TOOLS]);
    });

    it("shares one load between parallel callers", async () => {
      readsSucceed();

      await Promise.all([
        useToolStore.getState().ensureLoaded(),
        useToolStore.getState().ensureLoaded(),
      ]);

      expect(listTools).toHaveBeenCalledTimes(1);
      expect(useToolStore.getState().loaded).toBe(true);
    });

    it("does nothing when the settings are already loaded", async () => {
      loadedState();

      await useToolStore.getState().ensureLoaded();

      expect(listTools).not.toHaveBeenCalled();
    });

    it("resolves without throwing when the load fails, keeps the error, and loads again on the next call", async () => {
      const failure = "tool registry unavailable";
      listTools.mockRejectedValue(failure);
      loadAllowedFolders.mockResolvedValue([]);

      await expect(useToolStore.getState().ensureLoaded()).resolves.toBeUndefined();

      expect(useToolStore.getState().loaded).toBe(false);
      expect(useToolStore.getState().loadError).toBe(failure);

      readsSucceed();
      await useToolStore.getState().ensureLoaded();

      expect(listTools).toHaveBeenCalledTimes(2);
      expect(useToolStore.getState().loaded).toBe(true);
      expect(useToolStore.getState().loadError).toBeNull();
    });
  });

  describe("setState", () => {
    it("saves the state and shows it", async () => {
      loadedState();

      await useToolStore.getState().setState("read_text_file", "ask");

      expect(saveToolState).toHaveBeenCalledWith("read_text_file", "ask");
      expect(useToolStore.getState().states.read_text_file).toBe("ask");
      expect(useToolStore.getState().states.list_directory).toBe("on");
    });

    it("keeps the old state and shows a toast when the save fails", async () => {
      loadedState();
      saveToolState.mockRejectedValue(new Error("disk full"));

      await useToolStore.getState().setState("list_directory", "off");

      expect(useToolStore.getState().states.list_directory).toBe("on");
      expect(toastError).toHaveBeenCalledWith(
        "Could not save the setting for Listed folder",
        "disk full",
      );
    });
  });

  describe("setDispatchState", () => {
    it("saves the Dispatch state and shows it, leaving the chat state as it was", async () => {
      loadedState();

      await useToolStore.getState().setDispatchState("list_directory", "ask");

      expect(saveDispatchToolState).toHaveBeenCalledWith("list_directory", "ask");
      expect(useToolStore.getState().dispatchStates).toEqual({ list_directory: "ask" });
      expect(useToolStore.getState().states.list_directory).toBe("on");
      expect(saveToolState).not.toHaveBeenCalled();
    });

    it("keeps the old Dispatch state and shows a toast when the save fails", async () => {
      loadedState();
      saveDispatchToolState.mockRejectedValue(new Error("disk full"));

      await useToolStore.getState().setDispatchState("list_directory", "off");

      expect(useToolStore.getState().dispatchStates).toEqual({});
      expect(toastError).toHaveBeenCalledWith(
        "Could not save the Dispatch setting for Listed folder",
        "disk full",
      );
    });

    it("changing the chat state later does not change a Dispatch state that was set", async () => {
      loadedState();
      await useToolStore.getState().setDispatchState("list_directory", "ask");

      await useToolStore.getState().setState("list_directory", "off");

      expect(useToolStore.getState().dispatchStates.list_directory).toBe("ask");
      expect(useToolStore.getState().states.list_directory).toBe("off");
    });

    it("keeps the Dispatch state across a restart: a load reads back what was saved", async () => {
      const saved = new Map<string, string>();
      saveDispatchToolState.mockImplementation((name: string, state: string) => {
        saved.set(name, state);
        return Promise.resolve();
      });
      loadDispatchToolStates.mockImplementation((names: string[]) =>
        Promise.resolve(
          Object.fromEntries(names.filter((n) => saved.has(n)).map((n) => [n, saved.get(n)])),
        ),
      );
      listTools.mockResolvedValue(specs);
      loadAllowedFolders.mockResolvedValue([]);
      loadToolStates.mockResolvedValue({});
      listSearchSources.mockResolvedValue([]);
      loadSearchSourceIds.mockResolvedValue([]);
      loadedState();
      await useToolStore.getState().setDispatchState("read_text_file", "on");

      useToolStore.setState(initialState);
      await useToolStore.getState().load();

      expect(useToolStore.getState().dispatchStates).toEqual({ read_text_file: "on" });
    });
  });

  describe("addFolder", () => {
    it("adds and saves a new absolute folder", async () => {
      loadedState();

      const added = await useToolStore.getState().addFolder("D:\\Notes\\");

      expect(added).toBe(true);
      expect(saveAllowedFolders).toHaveBeenCalledWith(["C:\\Work", "D:\\Notes"]);
      expect(useToolStore.getState().allowedFolders).toEqual(["C:\\Work", "D:\\Notes"]);
    });

    it("does not save a folder that is already allowed", async () => {
      loadedState();

      const added = await useToolStore.getState().addFolder("c:\\work");

      expect(added).toBe(false);
      expect(saveAllowedFolders).not.toHaveBeenCalled();
    });

    it("does not save before the settings have loaded, so saved folders are not overwritten", async () => {
      loadedState();
      useToolStore.setState({ loaded: false, allowedFolders: [] });

      const added = await useToolStore.getState().addFolder("D:\\Notes");

      expect(added).toBe(false);
      expect(saveAllowedFolders).not.toHaveBeenCalled();
      expect(toastError).toHaveBeenCalled();
    });

    it("keeps the old list when the save fails", async () => {
      loadedState();
      saveAllowedFolders.mockRejectedValue(new Error("locked"));

      const added = await useToolStore.getState().addFolder("D:\\Notes");

      expect(added).toBe(false);
      expect(useToolStore.getState().allowedFolders).toEqual(["C:\\Work"]);
      expect(toastError).toHaveBeenCalledWith("Could not save the allowed folders", "locked");
    });
  });

  describe("removeFolder", () => {
    it("removes and saves the folder", async () => {
      loadedState();
      useToolStore.setState({ allowedFolders: ["C:\\Work", "D:\\Notes"] });

      await useToolStore.getState().removeFolder("C:\\Work\\");

      expect(saveAllowedFolders).toHaveBeenCalledWith(["D:\\Notes"]);
      expect(useToolStore.getState().allowedFolders).toEqual(["D:\\Notes"]);
    });

    it("does nothing for a folder that is not allowed", async () => {
      loadedState();

      await useToolStore.getState().removeFolder("E:\\Other");

      expect(saveAllowedFolders).not.toHaveBeenCalled();
    });

    it("keeps the folder when the save fails", async () => {
      loadedState();
      saveAllowedFolders.mockRejectedValue(new Error("locked"));

      await useToolStore.getState().removeFolder("C:\\Work");

      expect(useToolStore.getState().allowedFolders).toEqual(["C:\\Work"]);
    });

    it("does not save before the settings have loaded", async () => {
      loadedState();
      useToolStore.setState({ loaded: false });

      await useToolStore.getState().removeFolder("C:\\Work");

      expect(saveAllowedFolders).not.toHaveBeenCalled();
    });
  });

  describe("setRenderPages", () => {
    it("is on before any load", () => {
      expect(useToolStore.getState().renderPages).toBe(true);
    });

    it("saves the new value and shows it", async () => {
      await useToolStore.getState().setRenderPages(false);
      expect(saveRenderPages).toHaveBeenCalledWith(false);
      expect(useToolStore.getState().renderPages).toBe(false);
    });

    it("keeps the old value and shows a toast when the save fails", async () => {
      saveRenderPages.mockRejectedValue(new Error("db locked"));
      await useToolStore.getState().setRenderPages(false);
      expect(useToolStore.getState().renderPages).toBe(true);
      expect(toastError).toHaveBeenCalledWith(
        "Could not save the setting for reading pages",
        "db locked",
      );
    });
  });

  describe("setSourceEnabled", () => {
    /** A loaded store with the two sources and `wikipedia` turned on. */
    function withSources(enabled: string[]) {
      loadedState();
      useToolStore.setState({ searchSources: sources, enabledSearchSources: enabled });
    }

    it("saves the list with the source added, then shows it", async () => {
      withSources(["wikipedia"]);

      await useToolStore.getState().setSourceEnabled("hacker_news", true);

      expect(saveSearchSourceIds).toHaveBeenCalledWith(["wikipedia", "hacker_news"]);
      expect(useToolStore.getState().enabledSearchSources).toEqual(["wikipedia", "hacker_news"]);
    });

    it("saves the list with the source removed when turned off", async () => {
      withSources(["wikipedia", "hacker_news"]);

      await useToolStore.getState().setSourceEnabled("wikipedia", false);

      expect(saveSearchSourceIds).toHaveBeenCalledWith(["hacker_news"]);
      expect(useToolStore.getState().enabledSearchSources).toEqual(["hacker_news"]);
    });

    it("saves nothing when the source is already in that state", async () => {
      withSources(["wikipedia"]);

      await useToolStore.getState().setSourceEnabled("wikipedia", true);

      expect(saveSearchSourceIds).not.toHaveBeenCalled();
    });

    it("keeps the old list and shows a toast when the save fails", async () => {
      withSources(["wikipedia"]);
      saveSearchSourceIds.mockRejectedValue(new Error("locked"));

      await useToolStore.getState().setSourceEnabled("hacker_news", true);

      expect(useToolStore.getState().enabledSearchSources).toEqual(["wikipedia"]);
      expect(toastError).toHaveBeenCalledWith("Could not save the search sources", "locked");
    });

    it("refuses before the settings have loaded, so the saved list is not overwritten", async () => {
      withSources([]);
      useToolStore.setState({ loaded: false });

      await useToolStore.getState().setSourceEnabled("wikipedia", true);

      expect(saveSearchSourceIds).not.toHaveBeenCalled();
      expect(toastError).toHaveBeenCalledWith(
        "Could not change the search source",
        "The tool settings have not loaded yet.",
      );
    });

    it("queues quick toggles so each one starts from the list the last one saved", async () => {
      withSources([]);
      let release: () => void = () => undefined;
      saveSearchSourceIds.mockImplementationOnce(
        () =>
          new Promise<void>((resolve) => {
            release = () => resolve();
          }),
      );

      const first = useToolStore.getState().setSourceEnabled("wikipedia", true);
      const second = useToolStore.getState().setSourceEnabled("hacker_news", true);
      await vi.waitFor(() => expect(saveSearchSourceIds).toHaveBeenCalledTimes(1));
      expect(saveSearchSourceIds).toHaveBeenCalledTimes(1);
      release();
      await Promise.all([first, second]);

      expect(saveSearchSourceIds).toHaveBeenNthCalledWith(1, ["wikipedia"]);
      expect(saveSearchSourceIds).toHaveBeenNthCalledWith(2, ["wikipedia", "hacker_news"]);
      expect(useToolStore.getState().enabledSearchSources).toEqual(["wikipedia", "hacker_news"]);
    });
  });

  describe("chat grants", () => {
    const READ_DOCS = JSON.stringify({ path: "C:\\Work\\docs\\a.txt" });
    const FETCH_EXAMPLE = JSON.stringify({ url: "https://example.com/page" });

    it("grants a folder for one conversation only, and covers the calls inside it", async () => {
      await useToolStore.getState().grantForChat("chat-1", "read_text_file", "C:\\Work\\docs");

      const state = useToolStore.getState();
      expect(state.hasGrantFor("chat-1", "read_text_file", READ_DOCS)).toBe(true);
      expect(state.hasGrantFor("chat-2", "read_text_file", READ_DOCS)).toBe(false);
      expect(state.hasGrantFor("chat-1", "list_directory", READ_DOCS)).toBe(false);
    });

    it("does not cover a sibling folder that shares the grant's name as a prefix", async () => {
      await useToolStore.getState().grantForChat("chat-1", "read_text_file", "C:\\Work\\docs");

      const sibling = JSON.stringify({ path: "C:\\Work\\docs-private\\a.txt" });
      expect(useToolStore.getState().hasGrantFor("chat-1", "read_text_file", sibling)).toBe(false);
    });

    it("covers a host's pages for web_fetch, and not another host", async () => {
      await useToolStore.getState().grantForChat("chat-1", "web_fetch", "example.com");

      const state = useToolStore.getState();
      expect(state.hasGrantFor("chat-1", "web_fetch", FETCH_EXAMPLE)).toBe(true);
      expect(
        state.hasGrantFor("chat-1", "web_fetch", JSON.stringify({ url: "https://a.example.com" })),
      ).toBe(false);
    });

    it("a whole-tool grant covers every call of that tool", async () => {
      await useToolStore.getState().grantForChat("chat-1", "web_search", "");

      expect(useToolStore.getState().hasGrantFor("chat-1", "web_search", '{"query":"x"}')).toBe(
        true,
      );
    });

    it("saves the grant with its conversation, tool and target", async () => {
      await useToolStore.getState().grantForChat("chat-1", "web_fetch", "example.com");

      expect(addToolGrant).toHaveBeenCalledWith({
        sessionId: "chat-1",
        toolName: "web_fetch",
        target: "example.com",
      });
      expect(useToolStore.getState().grantsOf("chat-1")).toEqual([
        expect.objectContaining({ toolName: "web_fetch", target: "example.com" }),
      ]);
    });

    it("does not save the same grant twice", async () => {
      const store = useToolStore.getState();
      await store.grantForChat("chat-1", "read_text_file", "C:\\Work\\docs");
      await store.grantForChat("chat-1", "read_text_file", "C:\\Work\\docs");

      expect(useToolStore.getState().grantsOf("chat-1")).toHaveLength(1);
      expect(addToolGrant).toHaveBeenCalledTimes(1);
    });

    it("keeps the grant for the running session when its save fails, and says so", async () => {
      addToolGrant.mockRejectedValue(new Error("database is locked"));

      await useToolStore.getState().grantForChat("chat-1", "web_fetch", "example.com");

      expect(useToolStore.getState().hasGrantFor("chat-1", "web_fetch", FETCH_EXAMPLE)).toBe(true);
      expect(toastError).toHaveBeenCalledWith("Could not save the approval", expect.any(String));
    });

    it("revokes a grant at once and saves the removal", async () => {
      await useToolStore.getState().grantForChat("chat-1", "web_fetch", "example.com");

      await useToolStore.getState().revokeGrant("chat-1", "web_fetch", "example.com");

      expect(useToolStore.getState().grantsOf("chat-1")).toEqual([]);
      expect(useToolStore.getState().hasGrantFor("chat-1", "web_fetch", FETCH_EXAMPLE)).toBe(false);
      expect(removeToolGrant).toHaveBeenCalledWith({
        sessionId: "chat-1",
        toolName: "web_fetch",
        target: "example.com",
      });
    });

    it("keeps a removal in memory when its save fails, and says so", async () => {
      await useToolStore.getState().grantForChat("chat-1", "web_fetch", "example.com");
      removeToolGrant.mockRejectedValue(new Error("database is locked"));

      await useToolStore.getState().revokeGrant("chat-1", "web_fetch", "example.com");

      expect(useToolStore.getState().grantsOf("chat-1")).toEqual([]);
      expect(toastError).toHaveBeenCalledWith(
        "Could not save the removed approval",
        expect.any(String),
      );
    });

    it("clears only the given chat's grants", async () => {
      const store = useToolStore.getState();
      await store.grantForChat("chat-1", "read_text_file", "C:\\Work\\docs");
      await store.grantForChat("chat-2", "read_text_file", "C:\\Work\\docs");

      store.clearChatGrants("chat-1");

      expect(useToolStore.getState().chatGrants).toEqual({
        "chat-2": [expect.objectContaining({ sessionId: "chat-2" })],
      });
    });

    it("never writes grants to the preference table", async () => {
      await useToolStore.getState().grantForChat("chat-1", "read_text_file", "C:\\Work\\docs");
      await useToolStore.getState().setState("list_directory", "on");

      expect(saveToolState).toHaveBeenCalledTimes(1);
      expect(saveToolState).toHaveBeenCalledWith("list_directory", "on");
      expect(saveAllowedFolders).not.toHaveBeenCalled();
    });
  });

  describe("loadGrants", () => {
    const saved = (sessionId: string, toolName: string, target: string) => ({
      sessionId,
      toolName,
      target,
      createdAt: 1,
    });

    it("loads the saved grants of every conversation, grouped by conversation", async () => {
      listToolGrants.mockResolvedValue([
        saved("chat-1", "web_fetch", "example.com"),
        saved("chat-2", "list_directory", "C:\\Work"),
      ]);

      await useToolStore.getState().loadGrants();

      expect(useToolStore.getState().chatGrants).toEqual({
        "chat-1": [saved("chat-1", "web_fetch", "example.com")],
        "chat-2": [saved("chat-2", "list_directory", "C:\\Work")],
      });
    });

    it("keeps a grant made before the load finished once", async () => {
      await useToolStore.getState().grantForChat("chat-1", "web_fetch", "example.com");
      listToolGrants.mockResolvedValue([saved("chat-1", "web_fetch", "example.com")]);

      await useToolStore.getState().loadGrants();

      expect(useToolStore.getState().grantsOf("chat-1")).toHaveLength(1);
    });

    it("leaves no grants and does not reject when the read fails", async () => {
      listToolGrants.mockRejectedValue(new Error("no database"));

      await expect(useToolStore.getState().loadGrants()).resolves.toBeUndefined();

      expect(useToolStore.getState().chatGrants).toEqual({});
      expect(console.warn).toHaveBeenCalled();
    });
  });

  describe("per-chat tool settings", () => {
    it("is on for every tool until a chat switches it off", () => {
      expect(useToolStore.getState().isToolEnabledInChat("chat-1", "read_text_file")).toBe(true);
    });

    it("switches a tool off for one chat only, and leaves the global state alone", () => {
      useToolStore.setState({ states: { list_directory: "on" } });
      useToolStore.getState().setChatToolEnabled("chat-1", "list_directory", false);

      expect(useToolStore.getState().isToolEnabledInChat("chat-1", "list_directory")).toBe(false);
      expect(useToolStore.getState().isToolEnabledInChat("chat-2", "list_directory")).toBe(true);
      expect(useToolStore.getState().states.list_directory).toBe("on");
      expect(saveToolState).not.toHaveBeenCalled();
    });

    it("does not repeat a switched-off tool", () => {
      const store = useToolStore.getState();
      store.setChatToolEnabled("chat-1", "list_directory", false);
      store.setChatToolEnabled("chat-1", "list_directory", false);

      expect(useToolStore.getState().chatDisabled).toEqual({ "chat-1": ["list_directory"] });
    });

    it("turns a tool back on for the chat and drops the entry when none is off", () => {
      const store = useToolStore.getState();
      store.setChatToolEnabled("chat-1", "list_directory", false);
      store.setChatToolEnabled("chat-1", "read_text_file", false);
      store.setChatToolEnabled("chat-1", "list_directory", true);

      expect(useToolStore.getState().chatDisabled).toEqual({ "chat-1": ["read_text_file"] });

      store.setChatToolEnabled("chat-1", "read_text_file", true);

      expect(useToolStore.getState().chatDisabled).toEqual({});
    });

    it("clears only the given chat's per-chat settings", () => {
      const store = useToolStore.getState();
      store.setChatToolEnabled("chat-1", "list_directory", false);
      store.setChatToolEnabled("chat-2", "list_directory", false);

      store.clearChatToolSettings("chat-1");

      expect(useToolStore.getState().chatDisabled).toEqual({ "chat-2": ["list_directory"] });
      expect(useToolStore.getState().isToolEnabledInChat("chat-1", "list_directory")).toBe(true);
    });

    it("clears the deleted chat's grants and switched-off tools, and keeps another chat's", async () => {
      const store = useToolStore.getState();
      await store.grantForChat("chat-1", "web_fetch", "example.com");
      await store.grantForChat("chat-2", "web_fetch", "example.com");
      store.setChatToolEnabled("chat-1", "list_directory", false);
      store.setChatToolEnabled("chat-2", "list_directory", false);

      store.clearChatToolSettings("chat-1");

      expect(useToolStore.getState().grantsOf("chat-1")).toEqual([]);
      expect(useToolStore.getState().grantsOf("chat-2")).toHaveLength(1);
      expect(useToolStore.getState().chatDisabled).toEqual({ "chat-2": ["list_directory"] });
    });

    it("clears only the switches when reset for a reused conversation, and keeps its grants", async () => {
      const store = useToolStore.getState();
      await store.grantForChat("chat-1", "web_fetch", "example.com");
      store.setChatToolEnabled("chat-1", "list_directory", false);

      store.clearChatSwitches("chat-1");

      expect(useToolStore.getState().chatDisabled).toEqual({});
      expect(useToolStore.getState().grantsOf("chat-1")).toHaveLength(1);
    });
  });

  describe("refreshTools", () => {
    const mcpSpec: ToolSpec = {
      id: "mcp__files__read",
      name: "mcp__files__read",
      description: "Read.",
      parameters: {},
      risk: "external",
      source: "mcp",
      serverId: "srv-1",
      serverName: "Files",
    };

    it("re-reads the tool list and gives a new tool its saved state", async () => {
      loadedState();
      listTools.mockResolvedValue([...specs, mcpSpec]);
      loadToolStates.mockResolvedValue({ mcp__files__read: "ask" });

      await useToolStore.getState().refreshTools();

      const state = useToolStore.getState();
      expect(state.tools).toEqual([...specs, mcpSpec, ...APP_TOOLS]);
      expect(state.states.mcp__files__read).toBe("ask");
    });

    it("keeps the states it already knows, even when the saved value differs", async () => {
      loadedState();
      listTools.mockResolvedValue(specs);
      loadToolStates.mockResolvedValue({ list_directory: "off", read_text_file: "off" });

      await useToolStore.getState().refreshTools();

      expect(useToolStore.getState().states.list_directory).toBe("on");
    });

    it("shows only the tools the backend lists now, and keeps the other settings", async () => {
      loadedState();
      listTools.mockResolvedValue([specs[0]]);
      loadToolStates.mockResolvedValue({});

      await useToolStore.getState().refreshTools();

      const state = useToolStore.getState();
      expect(state.tools).toEqual([specs[0], ...APP_TOOLS]);
      expect(state.allowedFolders).toEqual(["C:\\Work"]);
      expect(state.loaded).toBe(true);
    });

    it("keeps the old list and logs when the read fails, without a toast", async () => {
      loadedState();
      listTools.mockRejectedValue(new Error("registry busy"));

      await useToolStore.getState().refreshTools();

      expect(useToolStore.getState().tools).toEqual(specs);
      expect(console.warn).toHaveBeenCalled();
      expect(toastError).not.toHaveBeenCalled();
    });
  });

  describe("setGroupOn", () => {
    const webTools: ToolSpec[] = [
      { ...specs[0], name: "web_fetch", id: "web_fetch", risk: "network" },
      { ...specs[0], name: "web_search", id: "web_search", risk: "network" },
    ];

    beforeEach(() => {
      loadGroupMemory.mockResolvedValue({});
      saveGroupMemory.mockResolvedValue(undefined);
    });

    it("turns the group off in chats: remembers each state, then sets the non-off ones to off", async () => {
      useToolStore.setState({
        ...initialState,
        loaded: true,
        states: { web_fetch: "on", web_search: "off" },
      });

      await useToolStore.getState().setGroupOn("chat", "category:web", webTools, false);

      expect(saveGroupMemory).toHaveBeenCalledWith("chat", "category:web", {
        web_fetch: "on",
        web_search: "off",
      });
      expect(saveToolState).toHaveBeenCalledWith("web_fetch", "off");
      expect(saveToolState).not.toHaveBeenCalledWith("web_search", expect.anything());
      expect(useToolStore.getState().states).toEqual({ web_fetch: "off", web_search: "off" });
    });

    it("turns the group on in chats: restores the remembered states and forgets them", async () => {
      loadedState();
      useToolStore.setState({
        states: { web_fetch: "off", web_search: "off" },
        searchSources: sources,
        enabledSearchSources: ["wikipedia"],
      });
      loadGroupMemory.mockResolvedValue({ web_fetch: "on", web_search: "ask" });

      await useToolStore.getState().setGroupOn("chat", "category:web", webTools, true);

      expect(loadGroupMemory).toHaveBeenCalledWith("chat", "category:web");
      expect(saveToolState).toHaveBeenCalledWith("web_fetch", "on");
      expect(saveToolState).toHaveBeenCalledWith("web_search", "ask");
      expect(saveGroupMemory).toHaveBeenLastCalledWith("chat", "category:web", {});
      expect(useToolStore.getState().states).toEqual({ web_fetch: "on", web_search: "ask" });
    });

    it("turns a group on in Dispatch to the Dispatch default, never straight to On for a file-changing tool", async () => {
      loadedState();
      const dispatchTools: ToolSpec[] = [
        { ...specs[0], name: "write_text_file", id: "write_text_file", risk: "write" },
      ];

      await useToolStore.getState().setGroupOn("dispatch", "category:files", dispatchTools, true);

      expect(saveDispatchToolState).toHaveBeenCalledWith("write_text_file", "ask");
      expect(useToolStore.getState().dispatchStates).toEqual({ write_text_file: "ask" });
    });

    it("writes nothing and remembers nothing when the group is already off", async () => {
      useToolStore.setState({ ...initialState, loaded: true, states: {} });

      await useToolStore.getState().setGroupOn("chat", "category:web", webTools, false);

      expect(saveGroupMemory).not.toHaveBeenCalled();
      expect(saveToolState).not.toHaveBeenCalled();
    });

    it("refuses before the settings have loaded, so the states are not written from empty ones", async () => {
      useToolStore.setState({ ...initialState, loaded: false });

      await useToolStore.getState().setGroupOn("chat", "category:web", webTools, false);

      expect(saveGroupMemory).not.toHaveBeenCalled();
      expect(toastError).toHaveBeenCalled();
    });

    it("keeps the states and shows a toast when the memory cannot be saved", async () => {
      useToolStore.setState({ ...initialState, loaded: true, states: { web_fetch: "on" } });
      saveGroupMemory.mockRejectedValue(new Error("disk full"));

      await useToolStore.getState().setGroupOn("chat", "category:web", webTools, false);

      expect(saveToolState).not.toHaveBeenCalled();
      expect(useToolStore.getState().states).toEqual({ web_fetch: "on" });
      expect(toastError).toHaveBeenCalled();
    });
  });
});
