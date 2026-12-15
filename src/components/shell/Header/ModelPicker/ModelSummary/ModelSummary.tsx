import type { CapabilityBadge } from "../../../../../utils/modelCapabilities";
import { ModelCapabilityIcons } from "../../../../ui/ModelCapabilityIcons/ModelCapabilityIcons";
import { Body, Meta } from "../../../../ui/Typography/Typography";
import "./ModelSummary.css";

interface ModelSummaryProps {
  /** The model's name as the list shows it. Also the tooltip of the name. */
  name: string;
  /** Muted lines under the name, for example "Q4 · 2.0 GB" and "Loaded on NPU". Empty lines are left out. */
  lines: string[];
  /** Confirmed capability icons. The row keeps its height when empty, so the column does not jump when they load. */
  badges?: CapabilityBadge[];
}

/** The selected model's name, its facts and its capability icons, at the top of the details column. */
export function ModelSummary({ name, lines, badges = [] }: ModelSummaryProps) {
  const shownLines = lines.filter((line) => line.length > 0);
  return (
    <div className="model-summary">
      <Body as="span" truncate title={name} className="model-summary__name">
        {name}
      </Body>
      {shownLines.map((line) => (
        <Meta key={line} className="model-summary__line">
          {line}
        </Meta>
      ))}
      <div className="model-summary__icons">
        <ModelCapabilityIcons badges={badges} />
      </div>
    </div>
  );
}
