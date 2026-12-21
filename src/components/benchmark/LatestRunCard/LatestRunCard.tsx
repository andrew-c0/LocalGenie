import { Button } from "@fluentui/react-components";
import { OpenRegular } from "@fluentui/react-icons";
import { useNavigate } from "react-router-dom";
import { type LatestRun, unfinishedNote } from "../../../utils/benchmarkLanding";
import { formatDateTime } from "../../../utils/dateTime";
import { formatRelativeDate } from "../../../utils/format";
import { Flex } from "../../ui/Flex/Flex";
import { CardTitle, Meta } from "../../ui/Typography/Typography";
import { RunStatusIcon } from "../RunStatusIcon/RunStatusIcon";
import { LatestFigure } from "./LatestFigure";
import "./LatestRunCard.css";

interface LatestRunCardProps {
  latest: LatestRun;
}

/**
 * The newest run: its model, compute target, status, suite and start time, its three figures with the change
 * against the previous run of the same series, and a button to open the run's details.
 */
export function LatestRunCard({ latest }: LatestRunCardProps) {
  const navigate = useNavigate();
  const { run, figures } = latest;
  const compute = run.compute.toUpperCase();
  const heading = `Latest run: ${run.modelName} on ${compute}`;
  const when = formatRelativeDate(run.startedAt) ?? "";
  const note = unfinishedNote(run.status);

  return (
    <section className="latest-run" aria-label="Latest run">
      <Flex align="start" justify="between" gap="m" wrap>
        <Flex direction="column" gap="xxs" grow className="latest-run__head">
          <Flex align="center" gap="s">
            <RunStatusIcon status={run.status} />
            <CardTitle truncate title={heading} className="latest-run__title">
              {heading}
            </CardTitle>
          </Flex>
          <Meta truncate title={formatDateTime(run.startedAt) ?? undefined}>
            {`${run.suiteName}, ${when}`}
          </Meta>
          {note && <Meta>{note}</Meta>}
        </Flex>
        <Button
          appearance="secondary"
          icon={<OpenRegular />}
          onClick={() => navigate(`/benchmarks/runs/${encodeURIComponent(run.id)}`)}
        >
          Open run
        </Button>
      </Flex>
      <div className="latest-run__figures">
        {figures.map((figure) => (
          <LatestFigure key={figure.metric} figure={figure} />
        ))}
      </div>
    </section>
  );
}
