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
import { type SpeechHubTool, speechHubViewPathOf } from "../../../utils/speechHub";
import { SpeechHubDetailContent } from "./SpeechHubDetailContent";
import { useSpeechHubDetail } from "./useSpeechHubDetail";

/**
 * One sherpa-onnx speech model of a tool (`/models/playground/<tool>/hub/:assetName`). While the release list is read
 * it shows a skeleton; a failed read shows Try again; an asset the list does not have says so. The page itself is
 * `SpeechHubDetailContent`.
 */
export default function HubSpeechModelDetail({ tool }: { tool: SpeechHubTool }) {
  usePlaygroundCatalogs();
  const { assetName = "" } = useParams<{ assetName: string }>();
  const navigate = useNavigate();
  const view = useSpeechHubDetail(tool, assetName);
  const { release } = view;
  useBreadcrumbLabel(release?.name ?? null);

  if (view.status === "loading") {
    return (
      <ModelDetailLayout
        title="Speech model"
        subtitle="Reading the sherpa-onnx releases on GitHub."
      >
        <SkeletonBlock height={64} />
        <SkeletonRows count={3} variant="row" />
      </ModelDetailLayout>
    );
  }

  if (view.status === "error") {
    return (
      <ModelDetailLayout title="Speech model" subtitle="This model could not be displayed.">
        <RetryBlock error={view.error} subject={SERVICE_NAMES.github} onRetry={view.retry} />
      </ModelDetailLayout>
    );
  }

  if (!release) {
    return (
      <ModelDetailLayout title="Speech model">
        <StateBlock icon="⚠️" message="This model is not in the sherpa-onnx releases.">
          <Button appearance="secondary" onClick={() => navigate(speechHubViewPathOf(tool))}>
            Back to these models
          </Button>
        </StateBlock>
      </ModelDetailLayout>
    );
  }

  return <SpeechHubDetailContent tool={tool} release={release} view={view} />;
}
