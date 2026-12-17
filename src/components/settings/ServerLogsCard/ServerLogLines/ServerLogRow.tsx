import { memo } from "react";
import type { ServerLogLine } from "../../../../types";
import { formatLogTime } from "../../../../utils/serverLogHistory";

interface ServerLogRowProps {
  line: ServerLogLine;
}

/** One line of the log, with its time. Memoised: when new lines arrive, only the new rows render. */
function ServerLogRow({ line }: ServerLogRowProps) {
  return (
    <div
      className={
        line.stream === "stderr"
          ? "server-log-lines__row server-log-lines__row--stderr"
          : "server-log-lines__row"
      }
    >
      <span className="server-log-lines__time">{formatLogTime(line.timestamp)}</span>
      <span className="server-log-lines__text">{line.message}</span>
    </div>
  );
}

export default memo(ServerLogRow);
