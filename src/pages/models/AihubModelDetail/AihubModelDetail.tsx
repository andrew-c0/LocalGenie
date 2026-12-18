import { OpenRegular, WarningRegular } from "@fluentui/react-icons";
import type { ReactNode } from "react";
import { useParams } from "react-router-dom";
import { CapabilitiesSection } from "../../../components/models/CapabilitiesSection";
import { ModelCardPanel } from "../../../components/models/ModelCardPanel/ModelCardPanel";
import { ModelDetailActions } from "../../../components/models/ModelDetailActions/ModelDetailActions";
import { ModelDetailLayout } from "../../../components/models/ModelDetailLayout";
import { ModelFacts } from "../../../components/models/ModelFacts/ModelFacts";
import { ModelSpecSection } from "../../../components/models/ModelSpecSection/ModelSpecSection";
import type { ItemRowMenuItem } from "../../../components/ui/ItemRowMenu/ItemRowMenu";
import { MarkdownContent } from "../../../components/ui/MarkdownContent/MarkdownContent";
import { RetryBlock } from "../../../components/ui/RetryBlock/RetryBlock";
import { SettingsRowCard } from "../../../components/ui/SettingsRowCard/SettingsRowCard";
import { SkeletonBlock } from "../../../components/ui/Skeletons/SkeletonBlock";
import { SkeletonLines } from "../../../components/ui/Skeletons/SkeletonLines";
import { SkeletonRows } from "../../../components/ui/Skeletons/SkeletonRows";
import { StateBlock } from "../../../components/ui/StateBlock/StateBlock";
import type { AsyncData } from "../../../hooks/useAsyncData";
import { useBreadcrumbLabel } from "../../../navigation/useBreadcrumbLabel";
import type { AihubAsset } from "../../../services/aihub";
import { openExternal } from "../../../services/system";
import { aihubDetailCapabilityBadges, hfFileOf } from "../../../utils/aihub";
import { aihubCompatibilityCells, aihubSpecCells } from "../../../utils/modelSpecs";
import { SERVICE_NAMES } from "../../../utils/networkError";
import { AihubAboutSection } from "./AihubAboutSection/AihubAboutSection";
import { AihubAssetPicker } from "./AihubAssetPicker";
import { useAihubModelDetail } from "./useAihubModelDetail";

/** Shown on the assets block when the release assets could not be read. Not a network text, so it shows as written. */
const ASSETS_UNAVAILABLE = "Could not read this model's assets from Qualcomm AI Hub.";

/** Detail of a Qualcomm AI Hub model: the assets to download first, then facts, accordions and the model card. */
export default function AihubModelDetail() {
  const { id = "" } = useParams<{ id: string }>();
  // Keyed by id so switching models starts from a clean state.
  return <AihubModelDetailView key={id} id={id} />;
}

/** The AI Hub runtime label of a model's assets: QAIRT for zips, GGUF for Hugging Face files. Not the Hugging Face library (`hfLibraryOf`). */
function assetLibraryLabelOf(assets: AihubAsset[]): string | null {
  const gguf = assets.some((a) => hfFileOf(a.downloadUrl) !== null);
  const zip = assets.some((a) => hfFileOf(a.downloadUrl) === null);
  if (gguf && zip) return "QAIRT, GGUF";
  if (gguf) return "GGUF";
  return zip ? "QAIRT" : null;
}

function openLink(url: string) {
  openExternal(url).catch((err) => console.error("Failed to open browser:", err));
}

/** The model card panel's body: a skeleton while it loads, a retry for a failed read, else the text. */
function readmeBody(readme: AsyncData<string | null>): ReactNode {
  if (readme.status === "loading") return <SkeletonLines lines={6} />;
  if (readme.status === "error") {
    return (
      <RetryBlock
        compact
        error={readme.error}
        subject={SERVICE_NAMES.aihub}
        onRetry={readme.retry}
      />
    );
  }
  // The Hub has no card (null): the panel says so.
  return readme.data ? <MarkdownContent>{readme.data}</MarkdownContent> : undefined;
}

function AihubModelDetailView({ id }: { id: string }) {
  const { detail: detailLoad, readme } = useAihubModelDetail(id);
  const detail = detailLoad.data;
  // The trail's last crumb shows the model's name; until it loads, the id from the URL.
  useBreadcrumbLabel(detail?.name || null);

  if (detailLoad.status === "error") {
    return (
      <ModelDetailLayout title={id} subtitle="This model could not be displayed.">
        <RetryBlock
          error={detailLoad.error}
          subject={SERVICE_NAMES.aihub}
          onRetry={detailLoad.retry}
        />
      </ModelDetailLayout>
    );
  }
  if (!detail) {
    return (
      <ModelDetailLayout title={id}>
        <SkeletonBlock height={120} />
        <SkeletonRows count={3} variant="row" />
      </ModelDetailLayout>
    );
  }

  const quantisation = [...new Set(detail.assets?.map((a) => a.precision))].join(", ");
  const assets = detail.assets ?? [];
  const menu: ItemRowMenuItem[] = [
    ...(detail.licenseUrl
      ? [
          {
            label: "Open licence",
            icon: <OpenRegular />,
            onClick: () => openLink(detail.licenseUrl ?? ""),
          },
        ]
      : []),
    ...(detail.sourceRepo
      ? [
          {
            label: "Open source repo",
            icon: <OpenRegular />,
            onClick: () => openLink(detail.sourceRepo ?? ""),
          },
        ]
      : []),
  ];

  return (
    <ModelDetailLayout
      title={detail.name || detail.id}
      subtitle={detail.headline || undefined}
      actions={<ModelDetailActions name={detail.name || detail.id} menu={menu} />}
    >
      {detail.restrictModelSharing && (
        <SettingsRowCard
          title="Sharing restricted"
          description="The model's assets should not be redistributed."
          icon={<WarningRegular />}
        />
      )}

      {/* What the user came for first: the asset to download. */}
      {detail.assets === null ? (
        <RetryBlock
          compact
          error={ASSETS_UNAVAILABLE}
          subject={SERVICE_NAMES.aihub}
          onRetry={detailLoad.retry}
        />
      ) : assets.length === 0 ? (
        <StateBlock icon="📦" message="No QAIRT assets for this model." />
      ) : (
        <AihubAssetPicker model={detail} assets={assets} />
      )}

      <ModelFacts
        facts={[
          { label: "Library", value: assetLibraryLabelOf(assets) },
          { label: "Licence", value: detail.licenseType },
          { label: "Quantisation", value: quantisation },
        ]}
      />
      <CapabilitiesSection badges={aihubDetailCapabilityBadges(detail)} />

      <ModelSpecSection
        title="Specifications"
        cells={[...aihubCompatibilityCells(detail), ...aihubSpecCells(detail)]}
      />
      <AihubAboutSection detail={detail} />

      <ModelCardPanel>{readmeBody(readme)}</ModelCardPanel>
    </ModelDetailLayout>
  );
}
