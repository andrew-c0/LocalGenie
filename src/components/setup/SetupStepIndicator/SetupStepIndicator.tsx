import { CheckmarkRegular } from "@fluentui/react-icons";
import type { SetupStep } from "../../../utils/setupSteps";
import { Flex } from "../../ui/Flex/Flex";
import { BodyStrong, Meta } from "../../ui/Typography/Typography";
import "./SetupStepIndicator.css";

interface SetupStepIndicatorProps {
  steps: readonly SetupStep[];
  /** The index of the step on screen. Earlier steps read as done. */
  current: number;
}

/** The top of the setup guide: the numbered steps, the current one emphasised, the earlier ones ticked. */
export function SetupStepIndicator({ steps, current }: SetupStepIndicatorProps) {
  return (
    <ol className="setup-steps" aria-label="Setup steps">
      {steps.map((step, index) => {
        const done = index < current;
        const active = index === current;
        return (
          <li
            key={step.path}
            className={`setup-steps__item${active ? " setup-steps__item--active" : ""}`}
            aria-current={active ? "step" : undefined}
          >
            <Flex align="center" gap="s">
              <span className="setup-steps__number">
                {done ? <CheckmarkRegular fontSize={14} /> : index + 1}
              </span>
              {active ? <BodyStrong>{step.label}</BodyStrong> : <Meta>{step.label}</Meta>}
            </Flex>
          </li>
        );
      })}
    </ol>
  );
}
