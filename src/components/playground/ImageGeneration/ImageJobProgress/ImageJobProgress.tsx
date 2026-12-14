import type { ImageJob } from "../../../../types";
import {
  formatElapsed,
  generationEtaLabel,
  jobProgressPercent,
} from "../../../../utils/playground";
import { Flex } from "../../../ui/Flex/Flex";
import { ProgressBar } from "../../../ui/ProgressBar/ProgressBar";
import { Meta } from "../../../ui/Typography/Typography";
import { useNow } from "../../useNow";
import { GenerationPhaseList } from "../GenerationProgress/GenerationPhaseList/GenerationPhaseList";
import "./ImageJobProgress.css";

const CLOCK_TICK_MS = 1000;

interface ImageJobProgressProps {
  job: ImageJob;
  /** The accessible name of the progress block, e.g. "Generating". */
  label: string;
}

/**
 * A running image job in the stage, for both image tools: its stages, one bar and the elapsed time with the estimate.
 * Cancel is the composer's primary button, which holds its place while the job runs.
 */
export function ImageJobProgress({ job, label }: ImageJobProgressProps) {
  const now = useNow(CLOCK_TICK_MS);
  const eta = generationEtaLabel(job);

  return (
    <Flex
      as="section"
      direction="column"
      gap="m"
      align="center"
      justify="center"
      aria-label={label}
    >
      <div className="image-job-progress__content">
        <Flex direction="column" gap="m">
          <GenerationPhaseList progress={job} />
          <ProgressBar value={jobProgressPercent(job)} />
          <Flex justify="between" gap="m" wrap>
            <Meta>Elapsed {formatElapsed(now - job.startedAt)}</Meta>
            {eta && <Meta>{eta}</Meta>}
          </Flex>
        </Flex>
      </div>
    </Flex>
  );
}
