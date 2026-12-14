/** The size a model has when the backend cannot give one: the em dash (no GenieX CLI) or the word "unknown". */
const UNKNOWN_MODEL_SIZE = "—";

const UNIT_BYTES: Record<string, number> = {
  B: 1,
  KB: 1024,
  MB: 1024 ** 2,
  GB: 1024 ** 3,
  KiB: 1024,
  MiB: 1024 ** 2,
  GiB: 1024 ** 3,
};

/** A size label as the backend writes it: `4.1 GiB`, `512.0 MiB`, `123 B`, or the GB/MB/KB forms. */
const SIZE_LABEL = /^(\d+(?:\.\d+)?)\s*(B|KB|MB|GB|KiB|MiB|GiB)$/;

/** The size in bytes of a size label, or null when the label is not a size (an em dash, "unknown"). */
export function sizeBytesOfLabel(label: string): number | null {
  const match = SIZE_LABEL.exec(label.trim());
  if (!match) return null;
  const factor = UNIT_BYTES[match[2]];
  return factor === undefined ? null : Number(match[1]) * factor;
}

/** The total bytes of the size labels that can be read. Labels that are not sizes add nothing. */
export function diskTotalBytes(labels: string[]): number {
  return labels.reduce((total, label) => total + (sizeBytesOfLabel(label) ?? 0), 0);
}

/** The disk size to show for an installed model, or null when its size is not known (no disk fact then). */
export function diskSizeOf(size: string): string | null {
  const trimmed = size.trim();
  return trimmed === "" || trimmed === UNKNOWN_MODEL_SIZE || trimmed === "unknown" ? null : size;
}
