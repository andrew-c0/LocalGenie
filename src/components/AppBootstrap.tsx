import { type ReactNode, useEffect } from "react";
import * as db from "../services/database";
import { startDispatchScheduler } from "../services/dispatchScheduler";
import * as geniex from "../services/geniex";
import { backfillModelRam } from "../services/modelRam";
import { useAppUpdateStore } from "../stores/appUpdateStore";
import { useBackgroundStore } from "../stores/backgroundStore";
import { useChatStore } from "../stores/chatStore";
import { useDispatchMemoryStore } from "../stores/dispatchMemoryStore";
import { useDispatchScheduleStore } from "../stores/dispatchScheduleStore";
import { useDispatchSkillStore } from "../stores/dispatchSkillStore";
import { useDispatchStore } from "../stores/dispatchStore";
import { useMcpStore } from "../stores/mcpStore";
import { useModelStore } from "../stores/modelStore";
import { useRamEstimateStore } from "../stores/ramEstimateStore";
import { useReplyStatsStore } from "../stores/replyStatsStore";
import { useRuntimeNoticeStore } from "../stores/runtimeNoticeStore";
import { useRuntimeStore } from "../stores/runtimeStore";
import { useSetupStore } from "../stores/setupStore";
import { useSidebarStore } from "../stores/sidebarStore";
import { useStartupStore } from "../stores/startupStore";
import { useThemeStore } from "../stores/themeStore";
import { useToolStore } from "../stores/toolStore";
import { readChipset } from "../utils/deviceChipset";

/**
 * Startup only: loads the runtime list (which also sets the CLI state), saved sessions, installed
 * models, server status, the sidebar's saved state, the saved theme mode, the runtime update checks, the saved runtime notice state and the
 * saved app update notified version, the tool settings (states, allowed folders), the saved tool grants of every conversation, the MCP server list, the background settings, the reply statistics switch, the Dispatch tasks, skills, memory and schedules and the first-run setup check once. The Dispatch scheduler starts after the skills, memory and schedules are read. The
 * named reads (setup, conversations, models, server) run as startup steps (`useStartupStore`), which `StartupStatus` shows while the setup check runs. It marks the model and server reads done
 * when they finish (`startupRead`), which the Dispatch resume offer waits for. Everything that runs afterwards is owned by
 * the component that uses it (model loading in the header, downloads in the drawer, streaming in `ChatRuntime`, MCP status events in `McpRuntime`).
 */
export default function AppBootstrap({ children }: { children: ReactNode }) {
  const loadSessions = useChatStore((s) => s.loadSessions);
  const setModels = useModelStore((s) => s.setModels);
  const setServerStatus = useModelStore((s) => s.setServerStatus);
  const setServerPort = useModelStore((s) => s.setServerPort);
  const setChipset = useModelStore((s) => s.setChipset);
  const models = useModelStore((s) => s.models);

  // The stored RAM figures are read when the local model list changes (startup, a finished download, a
  // removal), so the model selector only shows them.
  // biome-ignore lint/correctness/useExhaustiveDependencies: the model list is the trigger, the figures are read from the database
  useEffect(() => {
    void useRamEstimateStore.getState().refresh();
  }, [models]);

  useEffect(() => {
    // The sidebar's saved collapsed state, so it opens as the user left it.
    void useSidebarStore.getState().loadCollapsed();
    // The saved theme mode replaces the one mirrored in localStorage at first render.
    void useThemeStore.getState().loadMode();
    void useRuntimeNoticeStore.getState().load();
    void useAppUpdateStore.getState().loadNotifiedVersion();
    void useToolStore.getState().load();
    void useToolStore.getState().loadGrants();
    void useMcpStore.getState().load();
    void useBackgroundStore.getState().load();
    void useReplyStatsStore.getState().load();
    void useDispatchStore.getState().load();
    // The first-run check decides whether the setup guide opens; the shell waits for the answer (`SetupGuard`),
    // and `StartupStatus` shows the step while it runs.
    void useStartupStore.getState().runStep("setup", () => useSetupStore.getState().decide());

    // Saved conversations load on their own, in parallel with the model and server reads.
    void useStartupStore.getState().runStep("conversations", async () => {
      try {
        loadSessions(await db.loadSessions());
      } catch (err) {
        console.error("[init] Failed to load sessions:", err);
        useChatStore.getState().failSessionsLoad(err);
        throw err;
      }
    });

    (async () => {
      // The release checks call GitHub and can be slow, so they start once the list is read and do not
      // hold up the rest of startup. They run without the CLI too, so Settings > Runtimes can show the
      // latest version before an install.
      void useRuntimeStore
        .getState()
        .refresh()
        .then(() => useRuntimeStore.getState().checkUpdates());

      // Independent reads run in parallel. The CLI may not be installed, so a missing list or chipset is not a failure.
      await useStartupStore.getState().runStep("models", async () => {
        const [models, port, chipset] = await Promise.all([
          geniex.listModels().catch(() => null), // CLI may not be installed
          db.getPreference<number>("server_port").catch(() => null),
          // Chipset comes from the CLI host probe. It is null when the CLI is missing; runtime changes re-read it.
          readChipset(),
        ]);

        if (models) setModels(models);
        // Models downloaded before the RAM figures were kept get them now, then the selector shows them.
        backfillModelRam()
          .then(() => useRamEstimateStore.getState().refresh())
          .catch((err: unknown) => console.warn("[init] RAM backfill failed:", err));
        if (port && port > 0) setServerPort(port);
        setChipset(chipset);
      });

      // The server check needs the port read above. A missing CLI or an unreachable server is the normal
      // "stopped" state, so it is not a failed step.
      await useStartupStore.getState().runStep("server", async () => {
        const status = await geniex
          .getServerStatus(useModelStore.getState().serverPort)
          .catch(() => null);
        if (status) setServerStatus(status);
      });
      useModelStore.getState().markStartupRead();
    })();
  }, [loadSessions, setModels, setServerStatus, setServerPort, setChipset]);

  // The Dispatch scheduler starts once the skills, the memory and the schedules are read, so a run never sees an empty
  // list. It runs while the app is open (or in the tray) and stops when this component unmounts.
  useEffect(() => {
    let isMounted = true;
    let stopScheduler: (() => void) | null = null;
    void Promise.all([
      useDispatchSkillStore.getState().load(),
      useDispatchMemoryStore.getState().load(),
      useDispatchScheduleStore.getState().load(),
    ]).then(() => {
      if (isMounted) stopScheduler = startDispatchScheduler();
    });
    return () => {
      isMounted = false;
      stopScheduler?.();
    };
  }, []);

  return <>{children}</>;
}
