import { useMemo } from "react";
import { useSearchParams } from "react-router-dom";
import HubModelBrowser from "../../components/models/HubModelBrowser/HubModelBrowser";
import { PageHeader } from "../../components/ui/PageHeader/PageHeader";
import { isDownloadActive, useDownloadStore } from "../../stores/downloadStore";
import "./HubModelsPage.css";

/**
 * Hugging Face library page: search and filters. A `?search=` in the address opens it with that search filled
 * in and run, which is how the Installed page hands over a name it did not find.
 */
export default function HubModelsPage() {
  const downloads = useDownloadStore((s) => s.downloads);
  const [params] = useSearchParams();
  const activeIds = useMemo(
    () => new Set(downloads.filter((d) => isDownloadActive(d.status)).map((d) => d.id)),
    [downloads],
  );

  return (
    <div className="hub-models-page__page">
      <div className="hub-models-page__inner">
        <PageHeader
          title="Hugging Face"
          subtitle="Search Hugging Face for GGUF models and download them to this device."
        />
        <HubModelBrowser downloading={activeIds} initialSearch={params.get("search")} />
      </div>
    </div>
  );
}
