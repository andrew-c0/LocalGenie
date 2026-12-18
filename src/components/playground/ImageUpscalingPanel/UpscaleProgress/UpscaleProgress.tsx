import { useNow } from "../../../../hooks/useNow";
import type { ImageJob } from "../../../../types";
import { formatElapsedClock, jobProgressPercent } from "../../../../utils/playground";
import { upscalePhaseLabel } from "../../../../utils/upscale";
import { UPSCALE_PROGRESS_TITLE } from "../../../../utils/upscaleText";
import { Flex } from "../../../ui/Flex/Flex";
import { ProgressBar } from "../../../ui/ProgressBar/ProgressBar";
import { Body, Meta } from "../../../ui/Typography/Typography";
import "./UpscaleProgress.css";

interface UpscaleProgressProps {
  job: ImageJob;
}

/** The running upscale in the stage: its stage name, one bar (indeterminate until the runtime counts parts) and the elapsed time. Cancel is the composer's primary button. */
export function UpscaleProgress({ job }: UpscaleProgressProps) {
  const now = useNow();

  return (
    <Flex
      as="section"
      direction="column"
      gap="m"
      align="center"
      justify="center"
      aria-label={UPSCALE_PROGRESS_TITLE}
    >
      <div className="upscale-progress__content">
        <Flex direction="column" gap="s">
          <Body>{upscalePhaseLabel(job)}</Body>
          <ProgressBar value={jobProgressPercent(job)} />
          <Meta>Elapsed {formatElapsedClock(now - job.startedAt)}</Meta>
        </Flex>
      </div>
    </Flex>
  );
}
