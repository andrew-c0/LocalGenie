import { useRef } from "react";
import { useElementWidth } from "../../../hooks/useElementWidth";
import { SPARK_HEIGHT, sparklineGeometry } from "../../../utils/compareHistory";

interface HistorySparklineProps {
  /** The row's figures for the measure, oldest run first. */
  values: number[];
}

/**
 * A row's trend in a measure cell: the runs oldest to newest, evenly spaced, with a dot on the latest run.
 * The line fills the cell's width. It is decoration; the tooltip around it gives the figures.
 */
export function HistorySparkline({ values }: HistorySparklineProps) {
  const boxRef = useRef<HTMLSpanElement>(null);
  const width = useElementWidth(boxRef);
  const geometry = width > 0 ? sparklineGeometry(values, width, SPARK_HEIGHT) : null;
  const latest = geometry?.points[geometry.points.length - 1];

  return (
    <span ref={boxRef} className="compare-history__spark">
      {geometry && (
        <svg width={width} height={SPARK_HEIGHT} aria-hidden="true" focusable="false">
          {geometry.path && <path d={geometry.path} className="compare-history__spark-line" />}
          {latest && (
            <circle cx={latest.x} cy={latest.y} r={3} className="compare-history__spark-dot" />
          )}
        </svg>
      )}
    </span>
  );
}
