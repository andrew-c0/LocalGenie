import { useEffect, useRef } from "react";
import type { ServerLogLine } from "../../../../types";
import ServerLogRow from "./ServerLogRow";
import "./ServerLogLines.css";

interface ServerLogLinesProps {
  lines: readonly ServerLogLine[];
  /** Names the log for screen readers, for example "Server output for today". */
  label: string;
}

/**
 * The scrolling list of log lines, each with its time. It shows the newest line whenever the lines change: the live
 * view follows the output, and a stored day (which does not change) opens at its newest line.
 */
export default function ServerLogLines({ lines, label }: ServerLogLinesProps) {
  const boxRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const box = boxRef.current;
    if (box && lines.length > 0) box.scrollTop = box.scrollHeight;
  }, [lines]);

  return (
    <div className="server-log-lines" ref={boxRef} role="log" aria-label={label}>
      {lines.map((line) => (
        <ServerLogRow key={line.seq} line={line} />
      ))}
    </div>
  );
}
