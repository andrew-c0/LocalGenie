import { splitFileName } from "../../../utils/fileName";
import "./FileNameText.css";

interface FileNameTextProps {
  name: string;
}

/**
 * A file name on one line for a chip: the stem is cut with an ellipsis when the chip is narrow, and the extension
 * stays whole ("elevate-your-des….jpg"). The full name is in the title; the chip gives it its accessible name.
 */
export function FileNameText({ name }: FileNameTextProps) {
  const { stem, extension } = splitFileName(name);

  return (
    <span className="file-name-text" title={name}>
      <span className="file-name-text__stem">{stem}</span>
      {extension !== "" && <span className="file-name-text__extension">{extension}</span>}
    </span>
  );
}
