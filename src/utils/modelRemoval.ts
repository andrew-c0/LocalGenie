import { isSameInstalledName } from "./modelListRow";

/** The confirmation of removing one installed model: what goes, what stays, and that it cannot be undone. */
export function removeInstalledCopy(name: string): { title: string; body: string } {
  return {
    title: `Remove ${name}?`,
    body: `The model's files are deleted from this device. Other models stay. It cannot be undone, but you can download the model again from Hugging Face.`,
  };
}

/** The confirmation of Clean cache: every cached model goes, installed ones too. */
export const CLEAN_CACHE_COPY = {
  title: "Clean the model cache?",
  body: "Every model in the GenieX cache is removed to free storage, including the installed ones and the Playground's OCR models. It cannot be undone, but you can download the models again.",
} as const;

/** The download records whose model GenieX no longer lists, so they can be forgotten. */
export function staleDownloadNames(recordNames: string[], installedNames: string[]): string[] {
  return recordNames.filter(
    (record) => !installedNames.some((installed) => isSameInstalledName(installed, record)),
  );
}
