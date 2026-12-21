/**
 * How this build was installed. "store" is the Microsoft Store (MSIX) package, where the Store installs updates.
 * "direct" is the NSIS installer from GitHub, which updates itself through the Tauri updater.
 */
export type DistributionChannel = "store" | "direct";

/** The LocalGenie listing in the Microsoft Store. */
export const MICROSOFT_STORE_URL = "ms-windows-store://pdp/?productid=9PC8T8VJPFR8";

/** Reads the backend's answer. Anything other than "store" is the direct channel. */
export function parseDistributionChannel(value: unknown): DistributionChannel {
  return value === "store" ? "store" : "direct";
}

/** What an announced update offers on this channel. Both are false while the channel is not read yet. */
export interface UpdateActions {
  /** Download and install inside the app (the Tauri updater, then restart). Direct builds only. */
  installInApp: boolean;
  /** Open the Microsoft Store listing. Store builds only. */
  openStore: boolean;
}

/**
 * The update actions per channel. A Store build never downloads or installs an update itself: the Store does
 * that, so it only links to the listing. An unknown channel (not read yet) offers nothing.
 */
export function updateActions(channel: DistributionChannel | null): UpdateActions {
  return {
    installInApp: channel === "direct",
    openStore: channel === "store",
  };
}
