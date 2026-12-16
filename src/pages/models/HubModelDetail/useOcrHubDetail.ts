import { useState } from "react";
import { useNavigate } from "react-router-dom";
import type { GGUFLoadAction } from "../../../components/models/GGUFVariantList/GGUFVariantList";
import {
  downloadHubVariantForOcr,
  listHubModelForOcr,
} from "../../../components/playground/ocrHubModels";
import { selectToolModel } from "../../../components/playground/playgroundSelection";
import type { GGUFVariant } from "../../../stores/downloadStore";
import { useOcrStore } from "../../../stores/ocrStore";
import { ocrSupportReason } from "../../../utils/ocrHub";

/** What the detail page of a Hugging Face repo shows and does in the OCR context. */
export interface OcrHubDetailState {
  /** Why the repo cannot be used for OCR, or null when it can. Disables download and use. */
  reason: string | null;
  /** True while the repo is being listed for OCR (before its download starts). */
  adding: boolean;
  /** The action of a downloaded variant: Open OCR when the repo is listed, else Use for OCR. */
  loadAction: GGUFLoadAction;
  /** Downloads a variant: lists the repo for OCR first, then runs the normal download. */
  downloadVariant: (variant: GGUFVariant) => void;
}

/** What the page knows about the repo: its gate and its top-level files (null while they are not read). */
interface OcrHubInput {
  gated: boolean;
  filenames: string[] | null;
}

/**
 * The OCR context of a Hugging Face repo's detail page. The repo is listed for OCR when the OCR catalog has a
 * model with its repo. Until the catalog is read, "Use for OCR" is offered; listing again is harmless.
 */
export function useOcrHubDetail(repoId: string, input: OcrHubInput): OcrHubDetailState {
  const navigate = useNavigate();
  const ocrModels = useOcrStore((s) => s.models);
  const [adding, setAdding] = useState(false);

  const listed = ocrModels?.find((model) => model.repo === repoId) ?? null;
  const reason = ocrSupportReason(input);

  const loadAction: GGUFLoadAction = listed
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
      };

  return {
    reason,
    adding,
    loadAction,
    downloadVariant: (variant) => {
      setAdding(true);
      void downloadHubVariantForOcr(variant).finally(() => setAdding(false));
    },
  };
}
