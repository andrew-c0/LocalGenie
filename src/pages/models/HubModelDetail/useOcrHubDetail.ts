import { useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  downloadHubVariantForOcr,
  listHubModelForOcr,
} from "../../../components/playground/ocrHubModels";
import { selectToolModel } from "../../../components/playground/playgroundSelection";
import { convertToGGUFFiles, groupGGUFFiles } from "../../../services/hubModels";
import type { GGUFVariant } from "../../../stores/downloadStore";
import { useOcrStore } from "../../../stores/ocrStore";
import { facetSummaryFromModel } from "../../../utils/hubModelInfo";
import { ocrSupportReason } from "../../../utils/ocrHub";
import type { HubDetailInput, HubPlaygroundDetail } from "./hubPlaygroundDetail";

/**
 * The OCR context of a Hugging Face repo's detail page. The repo is listed for OCR when the OCR catalog has a
 * model with its repo. Until the catalog is read, "Use for OCR" is offered; listing again is harmless.
 */
export function useOcrHubDetail(repoId: string, input: HubDetailInput): HubPlaygroundDetail {
  const navigate = useNavigate();
  const ocrModels = useOcrStore((s) => s.models);
  const [adding, setAdding] = useState(false);

  const listed = ocrModels?.find((model) => model.repo === repoId) ?? null;
  const reason = ocrSupportReason({
    gated: Boolean(input.model?.gated),
    filenames: input.filenames,
  });

  return {
    reason,
    reasonTitle: "Not available for OCR",
    adding,
    blockedReason: null,
    note: null,
    variantsOf: (entries) => groupGGUFFiles(convertToGGUFFiles(entries)),
    stateOf: (group) => ({ ...input.installedStateOf(group), unavailable: reason }),
    loadActionOf: () =>
      listed
        ? {
            label: "Open OCR",
            onClick: () => {
              selectToolModel("playground-ocr", listed.id);
              navigate("/playground/ocr");
            },
          }
        : {
            label: "Use for OCR",
            onClick: () => {
              setAdding(true);
              void listHubModelForOcr(repoId).finally(() => setAdding(false));
            },
          },
    downloadVariant: (group) => {
      const model = input.model;
      if (!model) return;
      setAdding(true);
      const variant: GGUFVariant = {
        repoId,
        main: group.main,
        sidecars: group.sidecars,
        facets: facetSummaryFromModel(model),
      };
      void downloadHubVariantForOcr(variant).finally(() => setAdding(false));
    },
  };
}
