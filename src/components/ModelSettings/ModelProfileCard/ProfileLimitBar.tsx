import type { LimitFigure } from "../../../utils/modelProfile";
import { Flex } from "../../ui/Flex/Flex";
import { ProgressBar } from "../../ui/ProgressBar/ProgressBar";
import { BodyStrong, Meta } from "../../ui/Typography/Typography";

interface ProfileLimitBarProps {
  label: string;
  figure: LimitFigure;
}

/** A labelled bar with its numbers as text beside it. No bar is drawn when the figure has no fraction. */
export function ProfileLimitBar({ label, figure }: ProfileLimitBarProps) {
  return (
    <Flex direction="column" gap="xxs">
      <Flex justify="between" align="baseline" gap="s" wrap>
        <BodyStrong>{label}</BodyStrong>
        <Meta>{figure.text}</Meta>
      </Flex>
      {figure.fraction !== null && (
        <ProgressBar value={figure.fraction * 100} label={label} valueText={figure.text} />
      )}
      {figure.note && <Meta>{figure.note}</Meta>}
    </Flex>
  );
}
