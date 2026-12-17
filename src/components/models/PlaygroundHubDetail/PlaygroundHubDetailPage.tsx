import { Button } from "@fluentui/react-components";
import { useNavigate } from "react-router-dom";
import { useBreadcrumbLabel } from "../../../navigation/useBreadcrumbLabel";
import { RetryBlock } from "../../ui/RetryBlock/RetryBlock";
import { SkeletonBlock } from "../../ui/Skeletons/SkeletonBlock";
import { SkeletonRows } from "../../ui/Skeletons/SkeletonRows";
import { StateBlock } from "../../ui/StateBlock/StateBlock";
import { ModelDetailLayout } from "../ModelDetailLayout";
import { PlaygroundHubDetailContent } from "./PlaygroundHubDetailContent";
import type {
  PlaygroundHubDetailView,
  PlaygroundHubItem,
  PlaygroundHubKind,
} from "./playgroundHubDetail";

interface PlaygroundHubDetailPageProps<T extends PlaygroundHubItem> {
  kind: PlaygroundHubKind<T>;
  view: PlaygroundHubDetailView<T>;
}

/**
 * One item of a Playground hub (a sherpa-onnx release or an upscaling repo file). While the list is read it shows a
 * skeleton; a failed read shows Try again; an item the list does not have says so. Otherwise it shows the item's page.
 */
export function PlaygroundHubDetailPage<T extends PlaygroundHubItem>({
  kind,
  view,
}: PlaygroundHubDetailPageProps<T>) {
  const navigate = useNavigate();
  const { item } = view;
  useBreadcrumbLabel(item?.name ?? null);

  if (view.status === "loading") {
    return (
      <ModelDetailLayout title={kind.title} subtitle={kind.loadingSubtitle}>
        <SkeletonBlock height={64} />
        <SkeletonRows count={3} variant="row" />
      </ModelDetailLayout>
    );
  }

  if (view.status === "error") {
    return (
      <ModelDetailLayout title={kind.title} subtitle="This model could not be displayed.">
        <RetryBlock error={view.error} subject={kind.subject} onRetry={view.retry} />
      </ModelDetailLayout>
    );
  }

  if (!item) {
    return (
      <ModelDetailLayout title={kind.title}>
        <StateBlock icon="⚠️" message={kind.notListedMessage}>
          <Button appearance="secondary" onClick={() => navigate(kind.backPath)}>
            Back to these models
          </Button>
        </StateBlock>
      </ModelDetailLayout>
    );
  }

  return <PlaygroundHubDetailContent kind={kind} item={item} view={view} />;
}
