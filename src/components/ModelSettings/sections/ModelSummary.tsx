import { MessageBar, MessageBarBody, Spinner } from "@fluentui/react-components";
import type { CapabilityEntry, ModelCapabilities } from "../../../types";
import { capabilityRows } from "../../../utils/modelCapabilities";
import { capabilityChips, factsLine, scanStatusLine } from "../../../utils/modelSummary";
import { Flex } from "../../ui/Flex/Flex";
import { StatusBadge } from "../../ui/StatusBadge/StatusBadge";
import { Body, Meta } from "../../ui/Typography/Typography";
import type { CapabilityMap } from "./types";

interface Props {
  capabilities: ModelCapabilities | null;
  capabilitiesError: string | null;
  caps: CapabilityMap;
  /** The stored scan results for this model, for the status line. */
  entries: CapabilityEntry[];
}

/** One line of the model's facts, a row of scan chips, and when the model was last scanned. */
export default function ModelSummary({ capabilities, capabilitiesError, caps, entries }: Props) {
  if (capabilitiesError) {
    return (
      <MessageBar intent="warning">
        <MessageBarBody>Could not read the model file: {capabilitiesError}</MessageBarBody>
      </MessageBar>
    );
  }
  if (!capabilities) {
    return <Spinner size="tiny" label="Reading the model file…" />;
  }
  const rows = capabilityRows(capabilities, caps);
  return (
    <Flex direction="column" gap="xs">
      <Body>{factsLine(rows)}</Body>
      <Flex gap="xs" wrap>
        {capabilityChips(rows).map((chip) => (
          <StatusBadge key={chip.label} tone={chip.tone}>
            {chip.label}: {chip.state}
          </StatusBadge>
        ))}
      </Flex>
      <Meta>{scanStatusLine(entries)}</Meta>
    </Flex>
  );
}
