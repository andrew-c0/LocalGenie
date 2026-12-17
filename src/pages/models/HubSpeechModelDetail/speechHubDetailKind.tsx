import { openSpeechHubReleasesPage } from "../../../components/models/openSpeechHubReleasesPage";
import type { PlaygroundHubKind } from "../../../components/models/PlaygroundHubDetail/playgroundHubDetail";
import { ExternalLink } from "../../../components/ui/ExternalLink/ExternalLink";
import { routeById } from "../../../navigation/routeUtils";
import type { SpeechHubRelease } from "../../../types";
import { SERVICE_NAMES } from "../../../utils/networkError";
import {
  type SpeechHubTool,
  speechHubFactsOf,
  speechHubToolInfoOf,
  speechHubViewPathOf,
} from "../../../utils/speechHub";

/** The labels, source and facts of a sherpa-onnx release's page, for one speech tool. */
export function speechHubDetailKindOf(tool: SpeechHubTool): PlaygroundHubKind<SpeechHubRelease> {
  const releasesUrl = speechHubToolInfoOf(tool).releasesUrl;
  return {
    title: "Speech model",
    loadingSubtitle: "Reading the sherpa-onnx releases on GitHub.",
    subject: SERVICE_NAMES.github,
    notListedMessage: "This model is not in the sherpa-onnx releases.",
    backPath: speechHubViewPathOf(tool),
    toolTitle: routeById("playground-audio")?.title ?? "Audio",
    subtitle: "Model from the sherpa-onnx releases on GitHub.",
    fileNameOf: (release) => release.assetName,
    source: { label: "GitHub releases", url: releasesUrl },
    openSource: {
      label: "Open on GitHub",
      open: () => openSpeechHubReleasesPage(releasesUrl),
    },
    factsOf: (release) => [
      ...speechHubFactsOf(release),
      {
        label: "Source",
        value: <ExternalLink url={releasesUrl}>Open on GitHub</ExternalLink>,
      },
    ],
    showListError: false,
  };
}
