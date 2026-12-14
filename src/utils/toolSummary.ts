import type { ImageForm } from "../types";
/**
 * The one-line summary of an image tool's advanced settings, shown on the accordion header: steps, CFG scale,
 * the seed (or "random seed") and, for a re-draw, the strength. Values are shown as the user set them.
 */
export function imageSettingsSummary(
  form: Pick<ImageForm, "steps" | "cfgScale" | "seed" | "randomSeed">,
  strength: number | null,
): string {
  const parts = [
    `${form.steps} steps`,
    `CFG ${form.cfgScale}`,
    form.randomSeed ? "random seed" : `seed ${form.seed}`,
  ];
  if (strength !== null) parts.push(`strength ${strength.toFixed(2)}`);
  return parts.join(" · ");
}
