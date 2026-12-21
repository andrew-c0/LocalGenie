import { invoke } from "@tauri-apps/api/core";
import { type DistributionChannel, parseDistributionChannel } from "../utils/distribution";

/** The channel read from the backend, kept for the session. Null until the first read starts. */
let channelRead: Promise<DistributionChannel> | null = null;

/**
 * How this build was installed ("store" or "direct"). Read once per session. A failed read counts as "direct",
 * so the app keeps its direct update behaviour and never waits on this call.
 */
export function getDistributionChannel(): Promise<DistributionChannel> {
  if (!channelRead) {
    channelRead = invoke<string>("distribution_channel")
      .then(parseDistributionChannel)
      .catch((err: unknown): DistributionChannel => {
        console.warn("[distribution] Channel unavailable, using direct:", err);
        return "direct";
      });
  }
  return channelRead;
}
