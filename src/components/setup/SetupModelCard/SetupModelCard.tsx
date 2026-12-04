import { Badge, Card } from "@fluentui/react-components";
import { HardDriveRegular, RamRegular, ScalesRegular } from "@fluentui/react-icons";
import type { CardRamVerdict } from "../../../utils/cardRam";
import { formatBytes } from "../../../utils/format";
import type { SetupModelState } from "../../../utils/setupModels";
import { Flex } from "../../ui/Flex/Flex";
import { ProgressBar } from "../../ui/ProgressBar/ProgressBar";
import { StatusBadge } from "../../ui/StatusBadge/StatusBadge";
import { Body, CardTitle, Meta } from "../../ui/Typography/Typography";
import { SetupModelAction, type SetupModelActionProps } from "./SetupModelAction";
import "./SetupModelCard.css";

const VERDICT_COLOR: Record<CardRamVerdict["level"], "success" | "warning" | "danger"> = {
  fits: "success",
  tight: "warning",
  no: "danger",
};

/** The status pill after the name. An available model has none. */
function statusOf(
  state: SetupModelState,
): { tone: "green" | "blue" | "red"; label: string } | null {
  switch (state) {
    case "loaded":
      return { tone: "green", label: "Loaded" };
    case "installed":
      return { tone: "green", label: "Installed" };
    case "queued":
    case "downloading":
    case "importing":
      return { tone: "blue", label: "Downloading" };
    case "failed":
      return { tone: "red", label: "Failed" };
    case "available":
      return null;
  }
}

export interface SetupModelCardProps extends SetupModelActionProps {
  name: string;
  blurb: string;
  /** The file the download fetches, e.g. "Q4_0". Null when the repo has no 4-bit file. */
  variantLabel: string | null;
  /** The download size, or null when the repo does not report it. */
  bytes: number | null;
  /** The RAM verdict for this PC, or null while the memory is unknown. */
  verdict: CardRamVerdict | null;
  state: SetupModelState;
  /** Download progress in percent, or null while the total is unknown (the bar then moves without a figure). */
  percent: number | null;
  /** The download's stage line, e.g. "Downloading 1.2 GB of 2.5 GB". */
  progressText: string | null;
  /** A failure to show on the card: the download's or the load's. */
  error: string | null;
}

/**
 * One recommended model on the setup's model step: its name, what it is for, its size and RAM verdict, the
 * progress while it downloads, and the one action its state allows.
 */
export function SetupModelCard(props: SetupModelCardProps) {
  const { name, blurb, state, verdict, bytes, variantLabel, progressText, error, percent } = props;
  const status = statusOf(state);
  const downloading = state === "queued" || state === "downloading" || state === "importing";

  return (
    <Card size="small">
      <Flex align="center" gap="m">
        <Flex direction="column" gap="xs" grow className="setup-model-card__body">
          <Flex align="center" gap="xs" wrap>
            <CardTitle>{name}</CardTitle>
            {status && <StatusBadge tone={status.tone}>{status.label}</StatusBadge>}
          </Flex>
          <Body>{blurb}</Body>
          <Flex align="center" gap="m" wrap>
            <span className="setup-model-card__fact">
              <HardDriveRegular fontSize={16} />
              <Meta>{bytes === null ? "Size not listed" : formatBytes(bytes)}</Meta>
            </span>
            {variantLabel && (
              <span className="setup-model-card__fact">
                <ScalesRegular fontSize={16} />
                <Meta>{variantLabel}</Meta>
              </span>
            )}
            {verdict && (
              <Badge
                appearance="outline"
                size="small"
                color={VERDICT_COLOR[verdict.level]}
                icon={<RamRegular />}
                title={verdict.detail}
              >
                {verdict.label}
              </Badge>
            )}
          </Flex>
          {downloading && (
            <Flex direction="column" gap="xs">
              <ProgressBar value={percent} color="cyan" />
              {progressText && <Meta>{progressText}</Meta>}
            </Flex>
          )}
          {error && (
            <Meta role="alert" title={error}>
              {error}
            </Meta>
          )}
        </Flex>

        <SetupModelAction
          state={state}
          downloadLock={props.downloadLock}
          loadLock={props.loadLock}
          loading={props.loading}
          busy={props.busy}
          onDownload={props.onDownload}
          onLoad={props.onLoad}
        />
      </Flex>
    </Card>
  );
}
