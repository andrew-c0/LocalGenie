import { Spinner } from "@fluentui/react-components";
import type { OcrJob } from "../../../../types";
import { OCR_PROGRESS_TITLE } from "../../../../utils/ocrText";
import { formatElapsed } from "../../../../utils/playground";
import { Flex } from "../../../ui/Flex/Flex";
import { Meta } from "../../../ui/Typography/Typography";
import { useNow } from "../../useNow";

const CLOCK_TICK_MS = 1000;

interface OcrProgressProps {
  job: OcrJob;
}

/**
 * The running OCR job in its pane: a centred spinner (the server reports no progress) with the elapsed time under it.
 * Cancel is the composer's primary button, which holds its place while the job runs.
 */
export function OcrProgress({ job }: OcrProgressProps) {
  const now = useNow(CLOCK_TICK_MS);

  return (
    <Flex direction="column" gap="s" align="center" justify="center" grow>
      <Spinner size="large" label={OCR_PROGRESS_TITLE} />
      <Meta>Elapsed {formatElapsed(now - job.startedAt)}</Meta>
    </Flex>
  );
}
