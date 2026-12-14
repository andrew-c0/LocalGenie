import { SettingsExpander } from "../../ui/SettingsExpander/SettingsExpander";
import { ModelFileLine, type ModelFileRow } from "./ModelFileLine";
import "./ModelFilesSection.css";

interface ModelFilesSectionProps {
  rows: ModelFileRow[];
}

/**
 * The files of a model as a collapsed Files accordion, with the count at its end. Each row has its size
 * and, when it has one, its source link. Renders nothing with no files.
 */
export function ModelFilesSection({ rows }: ModelFilesSectionProps) {
  if (rows.length === 0) return null;
  return (
    <SettingsExpander title="Files" value={String(rows.length)}>
      {rows.map((row) => (
        <ModelFileLine key={row.key} row={row} />
      ))}
    </SettingsExpander>
  );
}
