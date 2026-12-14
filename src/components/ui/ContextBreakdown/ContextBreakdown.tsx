import type { ContextBreakdownData } from "../../../utils/contextBreakdown";
import { formatWhole } from "../../../utils/format";
import { Flex } from "../Flex/Flex";
import { Meta } from "../Typography/Typography";
import { BreakdownRow } from "./BreakdownRow";
import "./ContextBreakdown.css";

interface ContextBreakdownProps {
  breakdown: ContextBreakdownData;
}

/** The share of the window a row's tokens fill, as a width for its bar segment. Capped at the whole bar. */
function segmentWidth(tokens: number, windowTokens: number): number {
  if (windowTokens <= 0) return 0;
  return Math.min(100, (tokens / windowTokens) * 100);
}

/**
 * What fills a request's context: a thin stacked bar of the window, then one row per part with its estimated tokens.
 * A part with no tokens is left out, Free always shows when the window is known. The figures are estimates at 4
 * characters per token. Shared by the chat and Dispatch.
 */
export function ContextBreakdown({ breakdown }: ContextBreakdownProps) {
  const rows = breakdown.rows.filter((row) => row.tokens > 0 || row.id === "free");
  const filled = rows.filter((row) => row.id !== "free");
  const { windowTokens } = breakdown;

  return (
    <Flex direction="column" gap="s" className="context-breakdown">
      {windowTokens !== null && (
        <div
          className="context-breakdown__bar"
          role="img"
          aria-label={`${breakdown.percentUsed}% of the window used`}
        >
          {filled.map((row) => (
            <span
              key={row.id}
              className={`context-breakdown__segment context-breakdown__segment--${row.id}`}
              style={{ width: `${segmentWidth(row.tokens, windowTokens)}%` }}
            />
          ))}
        </div>
      )}
      <Flex direction="column" gap="xs">
        {rows.map((row) => (
          <BreakdownRow key={row.id} row={row} />
        ))}
      </Flex>
      <Meta>
        Estimates, 4 characters per token.{" "}
        {windowTokens === null
          ? `${formatWhole(breakdown.usedTokens)} tokens. The window is not known.`
          : `${formatWhole(breakdown.usedTokens)} of ${formatWhole(windowTokens)} tokens (${breakdown.percentUsed}%).`}
      </Meta>
    </Flex>
  );
}
