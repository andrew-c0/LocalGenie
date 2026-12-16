import { ArrowDownloadRegular, OpenRegular } from "@fluentui/react-icons";
import { useNavigate } from "react-router-dom";
import type { SpeechHubRelease } from "../../../types";
import { downloadBlockedReason } from "../../../utils/modelActions";
import { hubPlaygroundPathOf } from "../../../utils/playgroundHub";
import {
  type SpeechHubState,
  type SpeechHubTool,
  speechHubRowData,
  speechHubToolInfoOf,
} from "../../../utils/speechHub";
import { downloadSpeechHubRelease } from "../../playground/speechHubModels";
import { ModelListRow } from "../../ui/ModelListRow/ModelListRow";
import type { ModelPrimaryActionProps } from "../../ui/ModelPrimaryAction/ModelPrimaryAction";
import { openSpeechHubReleasesPage } from "../openSpeechHubReleasesPage";

interface SpeechHubRowProps {
  /** The tool whose list the row is in: its release kind and its detail page. */
  tool: SpeechHubTool;
  release: SpeechHubRelease;
  state: SpeechHubState;
  /** Another Playground download is running. Downloads run one at a time. */
  isAnyDownloading: boolean;
}

/**
 * One release asset as a list row. Its Download is the primary action while the model is not installed and the
 * asset can run; an asset the app cannot run has no download, and its row opens the page that says why.
 */
export function SpeechHubRow({ tool, release, state, isAnyDownloading }: SpeechHubRowProps) {
  const navigate = useNavigate();
  const info = speechHubToolInfoOf(tool);
  const canDownload = !state.installed && release.unsupportedReason === null;
  const primary: ModelPrimaryActionProps | undefined = canDownload
    ? {
        label: state.downloading ? "Downloading" : "Download",
        icon: <ArrowDownloadRegular />,
        onClick: () => void downloadSpeechHubRelease(release, info.kind),
        blockedReason: downloadBlockedReason({
          cliLock: null,
          isDownloading: state.downloading,
          isAnotherDownloading: isAnyDownloading,
        }),
      }
    : undefined;

  return (
    <ModelListRow
      model={speechHubRowData(release, state)}
      onOpen={() => navigate(hubPlaygroundPathOf(tool, release.assetName))}
      primary={primary}
      menu={[
        {
          label: "Open on GitHub",
          icon: <OpenRegular />,
          onClick: () => openSpeechHubReleasesPage(info.releasesUrl),
        },
      ]}
    />
  );
}
