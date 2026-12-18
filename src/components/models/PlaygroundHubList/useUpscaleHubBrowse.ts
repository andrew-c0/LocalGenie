import { useEffect } from "react";
import { useUpscaleHubStore } from "../../../stores/upscaleHubStore";
import type { UpscaleHubModel } from "../../../types";
import {
  DEFAULT_UPSCALE_HUB_SORT,
  shapeUpscaleHubModels,
  UPSCALE_HUB_PAGE_SIZE,
  type UpscaleHubSort,
} from "../../../utils/upscaleHub";
import { type ListBrowse, useListBrowse } from "./useListBrowse";

/** The upscaling list on screen: its paged rows and controls, and the read state. This is what `useUpscaleHubBrowse` returns. */
export interface UpscaleHubBrowseState extends ListBrowse<UpscaleHubModel, UpscaleHubSort> {
  /** The first read has not finished and has not failed: a skeleton stands for the rows. */
  isLoading: boolean;
  /** Why the list did not read, or null. */
  error: string | null;
  /** Reads the list again from Hugging Face. */
  retry: () => void;
}

/**
 * The upscaling list of the Hugging Face view. The list is read once (the store reads it when it is not read yet);
 * the search, the sort and the paging happen in the browser.
 */
export function useUpscaleHubBrowse(): UpscaleHubBrowseState {
  const items = useUpscaleHubStore((s) => s.items);
  const error = useUpscaleHubStore((s) => s.error);
  const load = useUpscaleHubStore((s) => s.load);
  const loadIfNeeded = useUpscaleHubStore((s) => s.loadIfNeeded);
  const browse = useListBrowse({
    items,
    shape: shapeUpscaleHubModels,
    defaultSort: DEFAULT_UPSCALE_HUB_SORT,
    pageSize: UPSCALE_HUB_PAGE_SIZE,
  });

  useEffect(() => {
    loadIfNeeded();
  }, [loadIfNeeded]);

  return {
    ...browse,
    isLoading: items === null && error === null,
    error,
    retry: () => void load(true),
  };
}
