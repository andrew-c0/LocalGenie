import { ArrowDownloadRegular, OpenRegular } from "@fluentui/react-icons";
import { useNavigate } from "react-router-dom";
import type { UpscaleHubModel } from "../../../types";
import { downloadBlockedReason } from "../../../utils/modelActions";
import {
  UPSCALE_HUB_REPO,
  type UpscaleHubState,
  upscaleHubPathOf,
  upscaleHubRowData,
} from "../../../utils/upscaleHub";
import { downloadUpscaleHubModel } from "../../playground/upscaleHubModels";
import { ModelListRow } from "../../ui/ModelListRow/ModelListRow";
import type { ModelPrimaryActionProps } from "../../ui/ModelPrimaryAction/ModelPrimaryAction";
import { openHubModelPage } from "../openHubModelPage";

interface UpscaleHubRowProps {
  model: UpscaleHubModel;
  state: UpscaleHubState;
  /** Another Playground download is running. Downloads run one at a time. */
  isAnyDownloading: boolean;
}

/**
 * One repo file as a list row. Its Download is the primary action while the model is not installed and the file can
 * run; a file the app cannot run has no download, and its row opens the page that says why.
 */
export function UpscaleHubRow({ model, state, isAnyDownloading }: UpscaleHubRowProps) {
  const navigate = useNavigate();
  const canDownload = !state.installed && model.unsupportedReason === null;
  const primary: ModelPrimaryActionProps | undefined = canDownload
    ? {
        label: state.downloading ? "Downloading" : "Download",
        icon: <ArrowDownloadRegular />,
        onClick: () => void downloadUpscaleHubModel(model),
        blockedReason: downloadBlockedReason({
          cliLock: null,
          isDownloading: state.downloading,
          isAnotherDownloading: isAnyDownloading,
        }),
      }
    : undefined;

  return (
    <ModelListRow
      model={upscaleHubRowData(model, state)}
      onOpen={() => navigate(upscaleHubPathOf(model.fileName))}
      primary={primary}
      menu={[
        {
          label: "Open on Hugging Face",
          icon: <OpenRegular />,
          onClick: () => openHubModelPage(UPSCALE_HUB_REPO),
        },
      ]}
    />
  );
}
