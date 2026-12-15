import { WarningRegular } from "@fluentui/react-icons";
import type { SelectedRam } from "../../../../../utils/modelRam";
import { Body, Meta } from "../../../../ui/Typography/Typography";
import "./ModelRamBlock.css";

interface ModelRamBlockProps {
  ram: SelectedRam;
}

/**
 * The selected model's RAM: its need (or its use, when loaded), a bar of the RAM already used and this model's
 * share, and one status line. A short status keeps its warning glyph and text, so colour is not the only signal.
 */
export function ModelRamBlock({ ram }: ModelRamBlockProps) {
  const warning = ram.tone === "warning";
  const barLabel = `${Math.round(ram.usedPercent)}% of RAM in use, this model adds ${Math.round(ram.modelPercent)}%`;
  return (
    <div className="model-ram">
      <div className="model-ram__heading">
        <Body>RAM</Body>
        <Meta>{`${ram.needLabel} ${ram.heading}`}</Meta>
      </div>
      <div className="model-ram__bar" role="img" aria-label={barLabel}>
        <span className="model-ram__used" style={{ width: `${ram.usedPercent}%` }} />
        <span
          className={warning ? "model-ram__model model-ram__model--warning" : "model-ram__model"}
          style={{ width: `${ram.modelPercent}%` }}
        />
      </div>
      <Meta
        className={warning ? "model-ram__status model-ram__status--warning" : "model-ram__status"}
      >
        {warning && <WarningRegular aria-hidden />}
        {ram.status}
      </Meta>
    </div>
  );
}
