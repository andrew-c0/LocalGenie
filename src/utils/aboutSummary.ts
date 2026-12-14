import type { AppInfo, RuntimeInfo } from "../types";
import type { RuntimeSource } from "./aboutInfo";
import type { StorageView } from "./storageUsage";

/** One label and value line of the About page, also used for the Copy button's text. */
export interface AboutRow {
  label: string;
  value: string;
}

/** The text of a summary tile: the value and one line under it. */
export interface TileText {
  value: string;
  sub: string;
}

/** The app's facts as rows: name, versions, operating system, architecture and build. */
export function appInfoRows(info: AppInfo, buildMode: string): AboutRow[] {
  return [
    { label: "Name", value: info.versions.name },
    { label: "Version", value: info.versions.version },
    { label: "Tauri version", value: info.versions.tauriVersion },
    { label: "Operating system", value: info.platform.osVersion || info.platform.os },
    { label: "Architecture", value: info.platform.arch },
    { label: "Build", value: `${buildMode} build` },
  ];
}

/** Each runtime as a row: its name, and its installed version with the page of its source. */
export function runtimeCopyRows(sources: RuntimeSource[]): AboutRow[] {
  return sources.map((runtime) => ({
    label: runtime.name,
    value: `${runtime.version} (${runtime.url})`,
  }));
}

/** Rows as plain text, one `label: value` line each, for the clipboard. */
export function rowsToText(rows: AboutRow[]): string {
  return rows.map((row) => `${row.label}: ${row.value}`).join("\n");
}

/** The installed runtimes out of all the runtimes the app knows about. */
export function installedRuntimesTile(runtimes: RuntimeInfo[]): TileText {
  const installed = runtimes.filter((runtime) => runtime.installedVersion !== null).length;
  return { value: String(installed), sub: `of ${runtimes.length} in total` };
}

/**
 * The processor tile. The chip name comes from the GenieX host probe; without it the tile shows the CPU
 * architecture, and the line under it says why the chip is missing. `cliInstalled` is null while unread.
 */
export function processorTile({
  chipset,
  arch,
  cliInstalled,
}: {
  chipset: string | null;
  arch: string;
  cliInstalled: boolean | null;
}): TileText {
  if (chipset) return { value: chipset, sub: `Architecture ${arch}` };
  let sub: string;
  if (cliInstalled === null) sub = "Reading the chipset";
  else if (cliInstalled) sub = "Not reported by GenieX";
  else sub = "Install the GenieX CLI to read it";
  return { value: arch, sub };
}

/** The line under the storage total: how many locations the total adds up. */
export function dataTileSub(view: StorageView): string {
  const count = view.groups.reduce((sum, group) => sum + group.rows.length, 0);
  return count === 1 ? "1 location" : `${count} locations`;
}
