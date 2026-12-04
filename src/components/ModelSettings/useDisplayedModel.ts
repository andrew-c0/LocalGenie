import { useState } from "react";

export interface DisplayedModel {
  /** The model the per-model view shows, or null when no model is downloaded. */
  displayModel: string | null;
  /** Shows another model. Loading a model never changes what is shown. */
  selectModel: (name: string) => void;
}

/**
 * The model the per-model view shows. It starts with the loaded model, else the first downloaded one,
 * and then stays on the model the user picked.
 *
 * @param activeModelId the loaded model, or null when none is loaded
 * @param firstDownloaded the first downloaded model, or null when there is none
 */
export function useDisplayedModel(
  activeModelId: string | null,
  firstDownloaded: string | null,
): DisplayedModel {
  const [selectedModel, setSelectedModel] = useState<string | null>(null);
  // Chosen once, when the page first has a model to show.
  const [startModel, setStartModel] = useState<string | null>(null);
  const startCandidate = activeModelId ?? firstDownloaded;
  if (startModel === null && startCandidate !== null) {
    setStartModel(startCandidate);
  }
  return { displayModel: selectedModel ?? startModel, selectModel: setSelectedModel };
}
