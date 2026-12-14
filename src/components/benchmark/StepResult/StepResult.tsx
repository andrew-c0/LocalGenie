import {
  ArrowSyncCircleRegular,
  CheckmarkCircleRegular,
  CircleRegular,
  DismissCircleRegular,
  ErrorCircleRegular,
  SubtractCircleRegular,
} from "@fluentui/react-icons";
import type { ReactElement } from "react";
import { STEP_OUTCOME_LABEL, type StepOutcome } from "../../../utils/benchmarkStatus";
import { Flex } from "../../ui/Flex/Flex";
import "./StepResult.css";

const ICON: Record<StepOutcome, ReactElement> = {
  passed: <CheckmarkCircleRegular />,
  missed: <DismissCircleRegular />,
  noKeywords: <CircleRegular />,
  running: <ArrowSyncCircleRegular />,
  failed: <ErrorCircleRegular />,
  skipped: <SubtractCircleRegular />,
};

/** A step's result as an icon and its word. The word is always shown, so the icon's colour is never the only sign. */
export function StepResult({ outcome }: { outcome: StepOutcome }) {
  return (
    <Flex as="span" align="center" gap="xs" className={`step-result step-result--${outcome}`}>
      {ICON[outcome]}
      <span>{STEP_OUTCOME_LABEL[outcome]}</span>
    </Flex>
  );
}
