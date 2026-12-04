import { useDownloadPipeline } from "./useDownloadPipeline";

/**
 * Keeps the download pipeline running for the whole app. Mounted once in `App.tsx`, so a download or a
 * runtime install keeps going on every layout: the main shell and the first-run setup screens alike.
 * Renders nothing; the Downloads drawer only reads the store.
 */
export function DownloadRuntime() {
  useDownloadPipeline();
  return null;
}
