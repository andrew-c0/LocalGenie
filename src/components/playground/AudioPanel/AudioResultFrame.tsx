import type { ReactNode } from "react";
import type { SpeechResult } from "../../../types";
import { speechCancelledText } from "../../../utils/speechText";
import { Flex } from "../../ui/Flex/Flex";
import { Body, BodyStrong } from "../../ui/Typography/Typography";

interface AudioResultFrameProps {
  title: string;
  result: SpeechResult;
  /** The finished job's content. Shown only when the job finished. */
  children: ReactNode;
}

/**
 * The frame of a job's result in the Audio stage: its title, then the finished content, or the cancelled line. A failed
 * job is not framed here: the notice place shows its reason. Every task's result uses this frame, so the three read alike.
 */
export function AudioResultFrame({ title, result, children }: AudioResultFrameProps) {
  const finished = result.status === "ok";
  return (
    <Flex direction="column" gap="s">
      <BodyStrong>{title}</BodyStrong>
      {result.status === "cancelled" && <Body>{speechCancelledText(result.kind)}</Body>}
      {finished && children}
    </Flex>
  );
}
