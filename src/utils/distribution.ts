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

/**
 * True when the app asks the GitHub update feed and installs updates itself. Only a direct build does: a Store
 * build makes no request for updates and never downloads or installs one. An unknown channel (not read yet) is false.
 */
export function checksUpdateFeed(channel: DistributionChannel | null): boolean {
  return channel === "direct";
}
