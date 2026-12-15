import type { ToolGrant, ToolSpec } from "../../../../types";
import { grantLabel } from "../../../../utils/toolGrants";
import { toolLabel } from "../../../../utils/toolLines";
import { Flex } from "../../../ui/Flex/Flex";
import { BodyStrong } from "../../../ui/Typography/Typography";
import { ToolGrantRow } from "./ToolGrantRow";

interface ToolGrantListProps {
  /** The grants of the conversation. Renders nothing when there are none. */
  grants: readonly ToolGrant[];
  tools: readonly ToolSpec[];
  inDispatch: boolean;
  onRevoke: (grant: ToolGrant) => void;
}

/** The "Allowed in this conversation" section of a tools popup: one row per grant, each with its Remove button. */
export function ToolGrantList({ grants, tools, inDispatch, onRevoke }: ToolGrantListProps) {
  if (grants.length === 0) return null;
  return (
    <Flex direction="column" gap="xs">
      <BodyStrong>Allowed in this conversation</BodyStrong>
      {grants.map((grant) => (
        <ToolGrantRow
          key={`${grant.toolName} ${grant.target}`}
          label={grantRowLabel(grant, tools, inDispatch)}
          onRemove={() => onRevoke(grant)}
        />
      ))}
    </Flex>
  );
}

function grantRowLabel(grant: ToolGrant, tools: readonly ToolSpec[], inDispatch: boolean): string {
  const spec = tools.find((tool) => tool.name === grant.toolName);
  const title = toolLabel(grant.toolName, spec?.serverName);
  return grantLabel(grant.toolName, grant.target, title, inDispatch);
}
