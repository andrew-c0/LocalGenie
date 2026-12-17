import { activePlaygroundModelIds, useDownloadStore } from "../../../stores/downloadStore";
import { useSpeechStore } from "../../../stores/speechStore";
import type { SpeechHubRelease, SpeechModel } from "../../../types";
import { type SpeechHubState, speechHubStateOf } from "../../../utils/speechHub";

/** No models yet. One constant, so the selector returns the same reference on every read. */
const NO_MODELS: SpeechModel[] = [];

/**
 * Each release's download state, read from the speech catalog and the running Playground downloads. The GenieX
 * models are not counted: a speech file is not a GenieX model.
 */
export function useSpeechHubStates(): (release: SpeechHubRelease) => SpeechHubState {
  const models = useSpeechStore((s) => s.models ?? NO_MODELS);
  const downloads = useDownloadStore((s) => s.downloads);
  const activeIds = activePlaygroundModelIds(downloads);
  return (release) => speechHubStateOf(release, models, activeIds);
}
