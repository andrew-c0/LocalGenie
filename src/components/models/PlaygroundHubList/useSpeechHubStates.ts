import { activePlaygroundModelIds, useDownloadStore } from "../../../stores/downloadStore";
import { useSpeechStore } from "../../../stores/speechStore";
import type { SpeechHubRelease } from "../../../types";
import { type SpeechHubState, speechHubStateOf } from "../../../utils/speechHub";

/**
 * Each release's download state, read from the speech catalog and the running Playground downloads. The GenieX
 * models are not counted: a speech file is not a GenieX model.
 */
export function useSpeechHubStates(): (release: SpeechHubRelease) => SpeechHubState {
  const models = useSpeechStore((s) => s.models) ?? [];
  const downloads = useDownloadStore((s) => s.downloads);
  const activeIds = activePlaygroundModelIds(downloads);
  return (release) => speechHubStateOf(release, models, activeIds);
}
