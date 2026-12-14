import type { MouseEvent } from "react";
import {
  donutArc,
  donutGap,
  type StorageLegendRow,
  sliceIdAt,
} from "../../../../utils/storageChart";
import { Flex } from "../../../ui/Flex/Flex";
import { BodyStrong, Meta } from "../../../ui/Typography/Typography";
import "./StorageDonut.css";

/** The ring is drawn on a 120-unit box; the stroke and the radius are in the same units. */
const VIEW_SIZE = 120;
const CENTRE = 60;
const RADIUS = 50;
const STROKE = 14;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

interface StorageDonutProps {
  /** One slice per location, in legend order. */
  rows: StorageLegendRow[];
  /** The total, in the middle of the ring. */
  total: string;
  /** The text a screen reader gets for the whole ring. */
  description: string;
  /** The location under the pointer, shared with the legend. Null when none is hovered. */
  hoveredId: string | null;
  /** Called with the location of the slice under the pointer, or null when the pointer is off the ring. */
  onHover: (id: string | null) => void;
}

/**
 * The storage ring: one slice per location, sized by its share of the total. A zero total draws only the
 * empty track. The names and sizes are in the legend below, so the slices never need colour alone. Hovering
 * the ring highlights the slice's legend row and dims the other slices. The pointer is read from the ring's
 * stroke alone, so the total in the middle never blocks it.
 */
export function StorageDonut({ rows, total, description, hoveredId, onHover }: StorageDonutProps) {
  const gap = donutGap(rows.map((row) => row.share));

  const handleMove = (event: MouseEvent<SVGSVGElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    const scale = VIEW_SIZE / box.width;
    const dx = (event.clientX - box.left) * scale - CENTRE;
    const dy = (event.clientY - box.top) * scale - CENTRE;
    onHover(sliceIdAt(rows, dx, dy, RADIUS, STROKE / 2));
  };

  return (
    <div className="storage-donut">
      <svg
        className="storage-donut__svg"
        viewBox={`0 0 ${VIEW_SIZE} ${VIEW_SIZE}`}
        role="img"
        aria-label={description}
        onMouseMove={handleMove}
        onMouseLeave={() => onHover(null)}
      >
        <g transform={`rotate(-90 ${CENTRE} ${CENTRE})`}>
          <circle
            className="storage-donut__track"
            cx={CENTRE}
            cy={CENTRE}
            r={RADIUS}
            fill="none"
            strokeWidth={STROKE}
          />
          {rows.map((row) => {
            const arc = donutArc(row, CIRCUMFERENCE, gap);
            if (arc.length <= 0) return null;
            const dimmed = hoveredId !== null && hoveredId !== row.id;
            return (
              <circle
                key={row.id}
                className={
                  dimmed
                    ? "storage-donut__slice storage-donut__slice--dimmed"
                    : "storage-donut__slice"
                }
                cx={CENTRE}
                cy={CENTRE}
                r={RADIUS}
                fill="none"
                strokeWidth={STROKE}
                // The fill is a Fluent token from data, so it goes in the style rather than the attribute.
                style={{ stroke: row.fill }}
                strokeDasharray={`${arc.length} ${CIRCUMFERENCE}`}
                strokeDashoffset={arc.offset}
              />
            );
          })}
        </g>
      </svg>
      <Flex direction="column" align="center" justify="center" className="storage-donut__centre">
        <BodyStrong>{total}</BodyStrong>
        <Meta>on this device</Meta>
      </Flex>
    </div>
  );
}
