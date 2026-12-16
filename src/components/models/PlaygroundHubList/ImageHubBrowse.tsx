import {
  useImageToImageHubBrowseStore,
  useTextToImageHubBrowseStore,
} from "../../../stores/imageHubBrowseStore";
import type { ImageHubGroup } from "../../../utils/imageHub";
import { hubPlaygroundPathOf } from "../../../utils/playgroundHub";
import { HubToolBrowse } from "./HubToolBrowse";
import { useImageHubRows } from "./useImageHubRows";

/** An image tool's Hugging Face list: its own browse state, and each repo's row with the image catalog's state. */
export function ImageHubBrowse({ tool }: { tool: ImageHubGroup }) {
  const decorateRow = useImageHubRows();
  const useBrowse =
    tool === "imageGeneration" ? useTextToImageHubBrowseStore : useImageToImageHubBrowseStore;
  return (
    <HubToolBrowse
      tool={tool}
      useBrowse={useBrowse}
      detailPathOf={(repo) => hubPlaygroundPathOf(tool, repo)}
      decorateRow={decorateRow}
    />
  );
}
