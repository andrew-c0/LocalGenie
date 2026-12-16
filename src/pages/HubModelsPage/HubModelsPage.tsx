import { useSearchParams } from "react-router-dom";
import HubModelBrowser from "../../components/models/HubModelBrowser/HubModelBrowser";
import { PageHeader } from "../../components/ui/PageHeader/PageHeader";
import { useHubBrowseStore } from "../../stores/hubBrowseStore";
import "./HubModelsPage.css";

/** The detail page of a Hugging Face repo in the Models section. */
const hubDetailPathOf = (repoId: string) => `/models/huggingface/${encodeURIComponent(repoId)}`;

/**
 * Hugging Face library page: search and filters. A `?search=` in the address opens it with that search filled
 * in and run, which is how the Installed page hands over a name it did not find.
 */
export default function HubModelsPage() {
  const [params] = useSearchParams();

  return (
    <div className="hub-models-page__page">
      <div className="hub-models-page__inner">
        <PageHeader
          title="Hugging Face"
          subtitle="Search Hugging Face for GGUF models and download them to this device."
        />
        <HubModelBrowser
          useBrowse={useHubBrowseStore}
          detailPathOf={hubDetailPathOf}
          initialSearch={params.get("search")}
        />
      </div>
    </div>
  );
}
