/**
 * The values Fluent's Dropdown is told is selected. An empty string is a real option (for example "Default"),
 * so only null means that nothing is selected.
 */
export function selectedOptionValues(value: string | null): string[] {
  return value === null ? [] : [value];
}
