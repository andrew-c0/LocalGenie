/** A file name cut at its last dot: the part before it, and the extension with its dot ("" when there is none). */
export interface FileNameParts {
  stem: string;
  extension: string;
}

/**
 * Splits a file name for a chip that cuts the stem and keeps the extension, e.g. "photo.final.jpg" gives "photo.final"
 * and ".jpg". A dot at the start ("".gitignore") or at the end ("notes.") does not start an extension.
 */
export function splitFileName(name: string): FileNameParts {
  const dot = name.lastIndexOf(".");
  if (dot <= 0 || dot === name.length - 1) return { stem: name, extension: "" };
  return { stem: name.slice(0, dot), extension: name.slice(dot) };
}
