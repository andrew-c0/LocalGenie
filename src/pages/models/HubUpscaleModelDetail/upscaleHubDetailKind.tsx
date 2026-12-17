import { openHubModelPage } from "../../../components/models/openHubModelPage";
import type { PlaygroundHubKind } from "../../../components/models/PlaygroundHubDetail/playgroundHubDetail";
import { ExternalLink } from "../../../components/ui/ExternalLink/ExternalLink";
import { routeById } from "../../../navigation/routeUtils";
import type { UpscaleHubModel } from "../../../types";
import { SERVICE_NAMES } from "../../../utils/networkError";
import { hubViewPathOf } from "../../../utils/playgroundHub";
import { UPSCALE_HUB_REPO, UPSCALE_HUB_URL, upscaleHubFactsOf } from "../../../utils/upscaleHub";
import { UPSCALE_TAB_LABEL } from "../../../utils/upscaleText";

/** The labels, source and facts of an upscaling repo file's page. */
export function upscaleHubDetailKind(): PlaygroundHubKind<UpscaleHubModel> {
  return {
    title: "Upscaling model",
    loadingSubtitle: "Reading the models of the Hugging Face repo.",
    subject: SERVICE_NAMES.huggingFace,
    notListedMessage: "This model is not in the Hugging Face repo.",
    backPath: hubViewPathOf("upscale"),
    toolTitle: routeById("playground-image-upscaling")?.title ?? UPSCALE_TAB_LABEL,
    subtitle: `Upscaling model from the Hugging Face repo ${UPSCALE_HUB_REPO}.`,
    fileNameOf: (model) => model.fileName,
    source: { label: "Hugging Face", url: UPSCALE_HUB_URL },
    openSource: {
      label: "Open on Hugging Face",
      open: () => openHubModelPage(UPSCALE_HUB_REPO),
    },
    factsOf: (model) => [
      ...upscaleHubFactsOf(model),
      {
        label: "Original model",
        value: model.originalUrl ? (
          <ExternalLink url={model.originalUrl}>Open original model</ExternalLink>
        ) : null,
      },
      {
        label: "Repository",
        value: <ExternalLink url={UPSCALE_HUB_URL}>Open on Hugging Face</ExternalLink>,
      },
    ],
    showListError: true,
  };
}
