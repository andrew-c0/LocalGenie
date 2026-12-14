import type { ScheduleDetailRow } from "../../../utils/scheduleDetails";
import { Body, Meta } from "../../ui/Typography/Typography";
import "./ScheduleDetails.css";

interface ScheduleDetailsProps {
  rows: ScheduleDetailRow[];
}

/** A schedule's details as label and value lines, the label in the muted colour, the value wrapping under the label. */
export function ScheduleDetails({ rows }: ScheduleDetailsProps) {
  return (
    <dl className="schedule-details">
      {rows.map((row) => (
        <div key={row.label} className="schedule-details__row">
          <dt>
            <Meta>{row.label}</Meta>
          </dt>
          <dd>
            <Body>{row.value}</Body>
          </dd>
        </div>
      ))}
    </dl>
  );
}
