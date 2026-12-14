import type { ServerSettings } from "../types";

/** The ports a user may give the GenieX server. */
export const PORT_VALID_RANGE = { min: 1024, max: 65535 };

export function isValidPort(port: number): boolean {
  return Number.isInteger(port) && port >= PORT_VALID_RANGE.min && port <= PORT_VALID_RANGE.max;
}

/** Why the port text cannot be saved, or null when it can. Empty or non-numeric text is not a port. */
export function portProblem(text: string): string | null {
  return isValidPort(Number(text))
    ? null
    : `Port must be ${PORT_VALID_RANGE.min}–${PORT_VALID_RANGE.max}`;
}

/** The line shown on the port row when another process already serves the port. */
export function portInUseMessage(port: number): string {
  return `Port ${port} is already in use by another process`;
}

/** Why the allowed origins cannot be saved, or null when they can. */
export function originsProblem(origins: string): string | null {
  return origins.trim() ? null : "Enter * or at least one origin.";
}

/** Why the keepalive cannot be saved, or null when it can. Whole seconds from 0 up. */
export function keepaliveProblem(keepalive: number): string | null {
  return Number.isInteger(keepalive) && keepalive >= 0
    ? null
    : "Keepalive must be 0 seconds or more.";
}

/**
 * Whether a patch would change any saved field. The save skips the write when it would not, so a
 * repeated commit of the same value does nothing.
 */
export function serverSettingsChanged(
  saved: ServerSettings,
  patch: Partial<ServerSettings>,
): boolean {
  return (Object.keys(patch) as (keyof ServerSettings)[]).some(
    (key) => patch[key] !== undefined && patch[key] !== saved[key],
  );
}
