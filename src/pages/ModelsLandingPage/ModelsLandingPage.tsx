import { useMemo } from "react";
import { ModelsSteps } from "../../components/models/ModelsSteps/ModelsSteps";
import { ModelsSummary } from "../../components/models/ModelsSummary/ModelsSummary";
import { usePlaygroundStoredCatalogs } from "../../components/models/usePlaygroundStoredCatalogs";
import { usePlaygroundCatalogs } from "../../components/playground/usePlaygroundCatalogs";
import { SectionLanding } from "../../components/ui/SectionLanding/SectionLanding";
import { isDownloadActive, useDownloadStore } from "../../stores/downloadStore";
import { useModelStore } from "../../stores/modelStore";
import { modelsSummaryOf } from "../../utils/modelsSummary";
import { collectInstalledPlaygroundModels } from "../../utils/playgroundLocalModels";
import { playgroundModelsFactOf } from "../../utils/playgroundModelsCatalog";

/** The landing's summary, or the steps when nothing is installed yet. */
function landingSlotOf(
  installedSizes: string[],
  loaded: string[],
  downloadLabels: string[],
  nothingInstalled: boolean,
) {
  if (nothingInstalled) return <ModelsSteps />;
  return <ModelsSummary lines={modelsSummaryOf({ installedSizes, loaded, downloadLabels })} />;
}

/**
 * Models landing: what the user came to check (the installed models and their disk use, the loaded model, the
 * downloads in progress), then one row per library page with its count. With nothing installed it shows steps.
 * The Playground catalogs are read here so the Playground count is known on arrival.
 */
export default function ModelsLandingPage() {
  const installed = useModelStore((s) => s.models);
  const loaded = useModelStore((s) => s.serverStatus.models);
  const downloads = useDownloadStore((s) => s.downloads);
  usePlaygroundCatalogs();
  const playground = usePlaygroundStoredCatalogs();
  const playgroundInstalled = collectInstalledPlaygroundModels(playground).length;

  const activeLabels = useMemo(
    () => downloads.filter((d) => isDownloadActive(d.status)).map((d) => d.label),
    [downloads],
  );
  const installedSizes = useMemo(() => installed.map((m) => m.size), [installed]);
  const nothingInstalled = installed.length === 0 && playgroundInstalled === 0;

  return (
    <SectionLanding
      sectionId="models"
      title="Models"
      subtitle="Find, download and manage the models GenieX runs on this device."
      facts={{
        "models-local": `${installed.length} installed`,
        "models-playground": playgroundModelsFactOf(playground),
      }}
      slot={landingSlotOf(installedSizes, loaded, activeLabels, nothingInstalled)}
    />
  );
}
