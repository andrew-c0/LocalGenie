import type { RuntimeVersions } from "../types";

/** One label and value on a runtime's details, for example "QAIRT 2.x". */
export interface RuntimeDetail {
  label: string;
  value: string;
}

/** The read of the runtime versions: still loading, read, or failed. */
export type VersionRead =
  | { status: "loading" }
  | { status: "done"; versions: RuntimeVersions }
  | { status: "failed" };

/** Shown while the versions are read. */
const LOADING_TEXT = "…";
/** Shown when the read worked but the backend has no value for this version. */
const NOT_REPORTED_TEXT = "Not reported";
/** Shown when the read itself failed. */
const FAILED_TEXT = "Could not read";

/**
 * The llama.cpp and QAIRT lines of the GenieX row. A value is "…" only while the read runs; after it, a missing value
 * reads "Not reported" and a failed read reads "Could not read".
 */
export function versionDetails(read: VersionRead): RuntimeDetail[] {
  const valueFor = (pick: (versions: RuntimeVersions) => string | null): string => {
    switch (read.status) {
      case "loading":
        return LOADING_TEXT;
      case "failed":
        return FAILED_TEXT;
      case "done":
        return pick(read.versions) ?? NOT_REPORTED_TEXT;
    }
  };
  return [
    { label: "llama.cpp", value: valueFor((versions) => versions.llamaCpp) },
    { label: "QAIRT", value: valueFor((versions) => versions.qairt) },
  ];
}
