import { useChatStore } from "../stores/chatStore";
import { COMPUTE_TARGETS, type ComputeChoice, useModelStore } from "../stores/modelStore";
import type { ForceStopResult, ModelLoadParams, ModelLoadSettings, ServerSettings } from "../types";
import { shortModelKey } from "../utils/modelKey";
import {
  DEFAULT_CONTEXT_WINDOW,
  engineOf,
  modelSettingsKey,
  resolveLoadParams,
  sameServerOptions,
} from "../utils/modelSettings";
import { ServerWaitStoppedError, ToolBusyError } from "../utils/serverLease";
import * as db from "./database";
import * as geniex from "./geniex";
import { acquireShared, releaseShared, tryAcquireShared } from "./serverLease";

/**
 * Every call here that stops the server or loads a model holds the server lease (see `services/serverLease.ts`). A
 * tool swap holds it exclusively while it unloads the chat model and restores it, so these calls cannot cut into the
 * memory a tool job uses. The check lives in this file, so no caller can skip it.
 */

/** Who waits for a swap to end, and the conversation the wait is shown on. */
interface LeaseWait {
  sessionId: string;
  /** True once the user stopped the conversation. The wait then ends. */
  isStopped: () => boolean;
}

/** How a model-layer call treats a tool swap that holds the server. */
export interface ServerCallOptions {
  /** The swap's own unload and restore. They run under the swap's exclusive lease, so they skip the check. */
  duringToolSwap?: boolean;
  /** An automated caller (Dispatch). It waits for the swap to end. Without it, the call is refused while a swap runs. */
  waitFor?: LeaseWait;
}

/**
 * Runs one call under the server lease. A user's call is refused with `ToolBusyError` while a swap holds or waits for
 * the server. An automated call (`waitFor`) waits for the swap to end, and rejects with `ServerWaitStoppedError` when
 * the user stops it first. The lease is held shared for the whole call.
 */
async function underServerLease<T>(options: ServerCallOptions, run: () => Promise<T>): Promise<T> {
  if (options.duringToolSwap) return run();
  if (options.waitFor) {
    const { sessionId, isStopped } = options.waitFor;
    if (!(await acquireShared(sessionId, isStopped))) throw new ServerWaitStoppedError();
  } else if (!tryAcquireShared()) {
    throw new ToolBusyError();
  }
  try {
    return await run();
  } finally {
    releaseShared();
  }
}

/**
 * The load parameters of `name` from its saved settings and native context, resolved against the store's model
 * and compute target.
 */
function loadParamsFor(
  name: string,
  saved: ModelLoadSettings,
  nativeContext: number | null,
): ModelLoadParams {
  const store = useModelStore.getState();
  const model = store.models.find((m) => m.name === name);
  return resolveLoadParams(saved, engineOf(model), store.compute, nativeContext);
}

/**
 * Load parameters a model is started and chatted with, from its saved settings. Read from storage,
 * so unsaved edits in the settings screen are not used.
 */
export async function savedLoadParams(name: string): Promise<ModelLoadParams> {
  const key = modelSettingsKey(name);
  const saved = await db.loadModelSettings(key);
  const nativeContext = await db.loadNativeContext(key);
  return loadParamsFor(name, saved, nativeContext);
}

/**
 * The saved settings and native context of `name` for a load that must not fail on them: a settings read that
 * errors counts as none.
 */
async function readSavedSettings(
  name: string,
): Promise<{ saved: ModelLoadSettings; nativeContext: number | null }> {
  const key = modelSettingsKey(name);
  const [saved, nativeContext] = await Promise.all([
    db.loadModelSettings(key).catch((): ModelLoadSettings => ({})),
    db.loadNativeContext(key).catch(() => null),
  ]);
  return { saved, nativeContext };
}

async function unloadModelsNow(): Promise<void> {
  const store = () => useModelStore.getState();
  const stopped = await geniex.unloadAllModels(store().serverPort);
  store().setServerStatus(stopped);
  store().setServerOptions(null);
  store().setActiveModel(null);
}

/**
 * Unloads every model. The server has no per-model unload, so this stops the server, and the store is cleared to
 * match. Rejects when the server cannot be stopped, or with `ToolBusyError` while a swap holds the server (unless the
 * call is the swap's own, `duringToolSwap`).
 */
export function unloadModels(options: ServerCallOptions = {}): Promise<void> {
  return underServerLease(options, unloadModelsNow);
}

async function forceStopNow(): Promise<ForceStopResult> {
  const store = () => useModelStore.getState();
  const port = store().serverPort;
  const result = await geniex.forceStopServer(port);
  store().setServerStatus({ running: false, port, models: [] });
  store().setServerOptions(null);
  store().setActiveModel(null);
  store().setLoadedCompute(null);
  store().setLoadedContext(null);
  return result;
}

/**
 * Stops the GenieX server on its port, including one started outside this app, and clears the store to match a
 * stopped server: no models, no active model, no loaded compute or context, and no start settings. Rejects with the
 * raw error when the server cannot be stopped; the store is then left as it was. Rejects with `ToolBusyError` while a
 * tool swap holds the server.
 */
export function forceStopServerAndReset(): Promise<ForceStopResult> {
  return underServerLease({}, forceStopNow);
}

/** Starts the server on `port` with `settings`, and records its status and the settings it runs with. */
async function startServerWith(port: number, settings: ServerSettings): Promise<void> {
  const store = () => useModelStore.getState();
  const started = await geniex.startServer({ port, ...settings });
  store().setServerStatus(started);
  store().setServerOptions(settings);
}

/**
 * Starts the server on the configured port with `settings`, and records its status. Unlike the bare command `startServer` in geniex.ts, it also holds the server lease. Used by the OCR tab, which needs
 * the server the same way a model load does. Rejects with `ToolBusyError` while a tool swap holds the server.
 */
export function startConfiguredServer(
  settings: ServerSettings,
  options: ServerCallOptions = {},
): Promise<void> {
  return underServerLease(options, () =>
    startServerWith(useModelStore.getState().serverPort, settings),
  );
}

/** Loads `name` on the server at `port` with `params`, and records the server status the load returns. */
async function loadOnServer(name: string, params: ModelLoadParams, port: number): Promise<void> {
  const status = await geniex.loadModel(name, params, geniex.serverBaseUrl(port));
  useModelStore.getState().setServerStatus(status);
}

/** Records the compute target and context window a model was loaded with, for the header and the usage gauges. */
function recordLoaded(load: ModelLoadParams): ComputeChoice | null {
  const store = useModelStore.getState();
  const compute = COMPUTE_TARGETS.find((c) => c === load.compute) ?? null;
  store.setLoadedCompute(compute);
  // Without a saved or native value the server applies its default window.
  store.setLoadedContext(load.nctx ?? DEFAULT_CONTEXT_WINDOW);
  return compute;
}

async function reloadNow(name: string, load?: ModelLoadParams): Promise<void> {
  const store = () => useModelStore.getState();
  const port = store().serverPort;

  await unloadModelsNow();
  await startServerWith(port, await db.getServerSettings());

  const params = load ?? (await savedLoadParams(name));
  await loadOnServer(name, params, port);
  recordLoaded(params);
  store().setActiveModel(name);
  const activeId = useChatStore.getState().activeSessionId;
  if (activeId) useChatStore.getState().setSessionModel(activeId, name);
}

/**
 * Reloads a model. The server has no per-model unload, so this stops the server (which unloads every
 * model), starts it again, and loads `name` with `load`, or with its saved settings when `load` is
 * not given. Reads the stores at each step, so it does not depend on a React render having happened
 * in between. Rejects with `ToolBusyError` while a tool swap holds the server.
 */
export function reloadModel(
  name: string,
  load?: ModelLoadParams,
  options: ServerCallOptions = {},
): Promise<void> {
  return underServerLease(options, () => reloadNow(name, load));
}

/** What `activateModel` loaded: the compute target it loaded on, or null when none was set. */
interface ActivatedModel {
  compute: ComputeChoice | null;
}

/** True when the model is loaded on another compute target than the one it would load on now (its own setting, else the store's). */
async function loadedOnOtherCompute(name: string): Promise<boolean> {
  const loadedAs = useModelStore.getState().loadedCompute;
  if (loadedAs === null) return false;
  const { saved, nativeContext } = await readSavedSettings(name);
  const wanted = loadParamsFor(name, saved, nativeContext).compute;
  return wanted !== undefined && wanted !== loadedAs;
}

/** True when the server already has `name` loaded on the compute target it would load on now. */
async function isLoadedHere(name: string): Promise<boolean> {
  const key = shortModelKey(name);
  const listed = useModelStore
    .getState()
    .serverStatus.models.some((lm) => shortModelKey(lm) === key);
  return listed && !(await loadedOnOtherCompute(name));
}

/**
 * Makes sure the server runs with the saved server settings. A server started with other origins or keepalive is
 * restarted; an external server (settings unknown) is reused as it is.
 */
async function ensureServer(): Promise<void> {
  const store = () => useModelStore.getState();
  const serverSettings = await db.getServerSettings();
  const { serverStatus, serverOptions, serverPort } = store();
  const needsRestart =
    serverStatus.running &&
    serverOptions !== null &&
    !sameServerOptions(serverOptions, serverSettings);
  if (needsRestart) await geniex.stopServer(serverPort);
  if (needsRestart || !serverStatus.running) {
    await startServerWith(serverPort, serverSettings);
  }
}

async function activateNow(name: string, onLoadStart?: () => void): Promise<ActivatedModel | null> {
  const store = () => useModelStore.getState();
  if (await isLoadedHere(name)) {
    store().setActiveModel(name);
    return null;
  }
  onLoadStart?.();

  const { saved, nativeContext } = await readSavedSettings(name);
  await ensureServer();
  const load = loadParamsFor(name, saved, nativeContext);
  await loadOnServer(name, load, store().serverPort);

  const compute = recordLoaded(load);
  store().setActiveModel(name);
  return { compute };
}

/**
 * Makes `name` the loaded model: the one path the header's selector and the Dispatch runner both use. It does not
 * record the model on any conversation; the caller does that. A model the server already has, on the compute
 * target it would load on now, is only made active (resolves null).
 * Otherwise the server is started, or restarted when its options differ, and the model is loaded with its saved
 * settings. `onLoadStart` runs right before that work, so a caller can show progress. Rejects with the raw error,
 * with `ToolBusyError` while a tool swap holds the server, or with `ServerWaitStoppedError` when `waitFor` is stopped.
 */
export function activateModel(
  name: string,
  onLoadStart?: () => void,
  options: ServerCallOptions = {},
): Promise<ActivatedModel | null> {
  return underServerLease(options, () => activateNow(name, onLoadStart));
}
