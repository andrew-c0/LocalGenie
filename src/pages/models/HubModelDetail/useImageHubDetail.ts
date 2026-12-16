import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { downloadHubImageVariant } from "../../../components/playground/imageHubModels";
import { selectToolModel } from "../../../components/playground/playgroundSelection";
import { activePlaygroundModelIds, useDownloadStore } from "../../../stores/downloadStore";
import { usePlaygroundStore } from "../../../stores/playgroundStore";
import {
  type ImageHubGroup,
  imageHubFamilyOf,
  imageHubModelIdOf,
  imageHubRepoOf,
  imageHubSupportReason,
  imageHubVariantStateOf,
  imageHubVariantsOf,
  SHARED_FILES_NOTE,
} from "../../../utils/imageHub";
import type { PlaygroundToolId } from "../../../utils/playgroundSelector";
import type { HubDetailInput, HubPlaygroundDetail } from "./hubPlaygroundDetail";

/** The tool each image group opens in after "Open", and its page. */
const TOOL_OF_GROUP: Record<ImageHubGroup, { toolId: PlaygroundToolId; path: string }> = {
  imageGeneration: { toolId: "playground-text-to-image", path: "/playground/text-to-image" },
  imageToImage: { toolId: "playground-image-to-image", path: "/playground/image-to-image" },
};

/**
 * The image context of a Hugging Face repo's detail page, for one image tool. Each GGUF file is a model of its own
 * (`hub:<repo>:<file>`): its state comes from the image catalog and the drawer, and "Open" selects it in the tool.
 */
export function useImageHubDetail(
  repoId: string,
  group: ImageHubGroup,
  input: HubDetailInput,
): HubPlaygroundDetail {
  const navigate = useNavigate();
  const models = usePlaygroundStore((s) => s.models);
  const downloads = useDownloadStore((s) => s.downloads);
  const [adding, setAdding] = useState(false);

  const tags = input.model?.tags ?? [];
  const family = imageHubFamilyOf(tags);
  const repoReason = imageHubSupportReason({
    gated: Boolean(input.model?.gated),
    tags,
    filenames: input.filenames,
  });
  const activeModelIds = activePlaygroundModelIds(downloads);
  const { toolId, path } = TOOL_OF_GROUP[group];
  // Downloads run one at a time: another model's download, of any tool, holds this one back.
  const isAnotherRunning = [...activeModelIds].some((id) => imageHubRepoOf(id) !== repoId);

  return {
    reason: repoReason,
    reasonTitle: "Not available for this tool",
    adding,
    blockedReason: isAnotherRunning ? "Another Playground model is downloading" : null,
    note: family ? SHARED_FILES_NOTE : null,
    variantsOf: imageHubVariantsOf,
    stateOf: (variant) =>
      imageHubVariantStateOf({
        repo: repoId,
        fileName: variant.main.filename,
        sizeBytes: variant.main.size,
        family,
        repoReason,
        models: models ?? [],
        activeModelIds,
      }),
    loadActionOf: (variant) => ({
      label: "Open",
      onClick: () => {
        selectToolModel(toolId, imageHubModelIdOf(repoId, variant.main.filename));
        navigate(path);
      },
    }),
    downloadVariant: (variant) => {
      if (!family) return;
      setAdding(true);
      void downloadHubImageVariant({
        repo: repoId,
        fileName: variant.main.filename,
        sizeBytes: variant.main.size ?? 0,
        family,
      }).finally(() => setAdding(false));
    },
  };
}
