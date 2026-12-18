import { useEffect, useState } from "react";
import { getSystemUsage, type SystemUsageSample } from "../../../services/system";

/** Seconds between samples. The native probe waits one second per reading. */
export const USAGE_SAMPLE_SECONDS = 1;

/** Samples kept for the chart: one minute at one sample per second. */
export const USAGE_HISTORY_LENGTH = 60;

const RETRY_DELAY_MS = 2000;

/** The least time between the starts of two polls, so a probe that fails at once does not loop back to back. */
const MIN_POLL_INTERVAL_MS = USAGE_SAMPLE_SECONDS * 1000;

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/**
 * Poll CPU, GPU and NPU utilization while the component is mounted. Each call takes about a second; the next
 * call starts when the last one returns, but never less than `MIN_POLL_INTERVAL_MS` after the last one started.
 * Returns the latest samples, oldest first.
 */
export function useSystemUsage(port: number): SystemUsageSample[] {
  const [samples, setSamples] = useState<SystemUsageSample[]>([]);

  useEffect(() => {
    let active = true;

    const poll = async () => {
      while (active) {
        const startedAt = Date.now();
        try {
          const usage = await getSystemUsage(port);
          if (active) setSamples((prev) => [...prev, usage].slice(-USAGE_HISTORY_LENGTH));
        } catch (err) {
          console.warn("[system] usage sample failed", err);
          await sleep(RETRY_DELAY_MS);
        }
        const waitMs = MIN_POLL_INTERVAL_MS - (Date.now() - startedAt);
        if (active && waitMs > 0) await sleep(waitMs);
      }
    };

    void poll();
    return () => {
      active = false;
    };
  }, [port]);

  return samples;
}
