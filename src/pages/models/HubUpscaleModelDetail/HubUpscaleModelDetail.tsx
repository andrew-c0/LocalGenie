import { Button } from "@fluentui/react-components";
import { useNavigate, useParams } from "react-router-dom";
import { ModelDetailLayout } from "../../../components/models/ModelDetailLayout";
import { usePlaygroundCatalogs } from "../../../components/playground/usePlaygroundCatalogs";
import { RetryBlock } from "../../../components/ui/RetryBlock/RetryBlock";
import { SkeletonBlock } from "../../../components/ui/Skeletons/SkeletonBlock";
import { SkeletonRows } from "../../../components/ui/Skeletons/SkeletonRows";
import { StateBlock } from "../../../components/ui/StateBlock/StateBlock";
import { useBreadcrumbLabel } from "../../../navigation/useBreadcrumbLabel";
import { SERVICE_NAMES } from "../../../utils/networkError";
import { hubViewPathOf } from "../../../utils/playgroundHub";
import { UpscaleHubDetailContent } from "./UpscaleHubDetailContent";
import { useUpscaleHubDetail } from "./useUpscaleHubDetail";

/**
 * One repo file of the upscaling tool (`/models/playground/upscale/hub/:fileName`). While the list is read it shows a
 * skeleton; a failed read shows Try again; a file the list does not have says so. The page itself is
 * `UpscaleHubDetailContent`.
 */
export default function HubUpscaleModelDetail() {
  usePlaygroundCatalogs();
  const { fileName = "" } = useParams<{ fileName: string }>();
  const navigate = useNavigate();
  const view = useUpscaleHubDetail(fileName);
  const { model } = view;
  useBreadcrumbLabel(model?.name ?? null);

  if (view.status === "loading") {
    return (
      <ModelDetailLayout
        title="Upscaling model"
        subtitle="Reading the models of the Hugging Face repo."
      >
        <SkeletonBlock height={64} />
        <SkeletonRows count={3} variant="row" />
      </ModelDetailLayout>
    );
  }

  if (view.status === "error") {
    return (
      <ModelDetailLayout title="Upscaling model" subtitle="This model could not be displayed.">
        <RetryBlock error={view.error} subject={SERVICE_NAMES.huggingFace} onRetry={view.retry} />
      </ModelDetailLayout>
    );
  }

  if (!model) {
    return (
      <ModelDetailLayout title="Upscaling model">
        <StateBlock icon="⚠️" message="This model is not in the Hugging Face repo.">
          <Button appearance="secondary" onClick={() => navigate(hubViewPathOf("upscale"))}>
            Back to these models
          </Button>
        </StateBlock>
      </ModelDetailLayout>
    );
  }

  return <UpscaleHubDetailContent model={model} view={view} />;
}
