import { readInputImage } from "../../services/playground";
import type { InputImage } from "../../types";
import { useSavedDataUrl } from "./useSavedDataUrl";

/** The input picture as a data URL, for the composer's chip and the stage. Null while it loads or when there is none. */
export function useInputPicture(input: InputImage | null): {
  dataUrl: string | null;
  error: string | null;
} {
  return useSavedDataUrl(input?.path ?? null, readInputImage, "Could not open the image.");
}
