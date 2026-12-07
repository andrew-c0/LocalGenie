import { Button } from "@fluentui/react-components";
import { useState } from "react";
import { useDispatchToolDefinitions } from "../../../hooks/useDispatchToolDefinitions";
import type { AttachedSkill } from "../../../types";
import {
  dispatchContextBreakdown,
  fixedBudgetLine,
  rulesTokens,
  toolsTokens,
} from "../../../utils/dispatchContextBreakdown";
import { skillsTokens } from "../../../utils/dispatchSkills";
import { Flex } from "../../ui/Flex/Flex";
import { Meta } from "../../ui/Typography/Typography";
import { ContextBreakdown } from "../ContextBreakdown/ContextBreakdown";

interface ContextBudgetLineProps {
  /** The skills picked for the next conversation. */
  skills: AttachedSkill[];
  /** The tools switched off in the new conversation's draft. */
  switchedOff: readonly string[];
  /** The Dispatch window the conversation would run with, or null when it is not known. */
  windowTokens: number | null;
}

/**
 * The new conversation's budget, in the skills panel: what the rules, the tools it would offer and the picked skills
 * take, and their share of the window. Details opens the rows behind the figure. Estimates.
 */
export function ContextBudgetLine({ skills, switchedOff, windowTokens }: ContextBudgetLineProps) {
  const [detailsOpen, setDetailsOpen] = useState(false);
  const tools = useDispatchToolDefinitions(switchedOff);
  const tokens = rulesTokens() + toolsTokens(tools) + skillsTokens(skills);
  const breakdown =
    windowTokens === null
      ? null
      : dispatchContextBreakdown({
          windowTokens,
          modelBlocks: [],
          tools,
          skills,
          notes: "",
          messages: [],
        });

  return (
    <Flex direction="column" gap="xs">
      <Meta>{fixedBudgetLine(tokens, windowTokens)}</Meta>
      {breakdown && (
        <Button
          type="button"
          size="small"
          appearance="subtle"
          aria-expanded={detailsOpen}
          onClick={() => setDetailsOpen((open) => !open)}
        >
          {detailsOpen ? "Hide details" : "Details"}
        </Button>
      )}
      {breakdown && detailsOpen && <ContextBreakdown breakdown={breakdown} />}
    </Flex>
  );
}
