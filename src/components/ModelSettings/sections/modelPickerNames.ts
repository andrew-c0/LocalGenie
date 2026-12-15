/**
 * The names the model picker lists. The shown model stays in the list even when it is not among the downloaded
 * models, so the field keeps showing it instead of going blank.
 */
export function modelPickerNames(modelNames: string[], displayModel: string): string[] {
  if (!displayModel || modelNames.includes(displayModel)) return modelNames;
  return [displayModel, ...modelNames];
}
