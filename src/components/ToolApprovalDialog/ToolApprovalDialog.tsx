import {
  Button,
  Dialog,
  DialogActions,
  DialogBody,
  DialogContent,
  DialogSurface,
  DialogTitle,
} from "@fluentui/react-components";
import { useChatStore } from "../../stores/chatStore";
import type { ApprovalDecision } from "../../stores/toolApprovalStore";
import { useToolApprovalStore } from "../../stores/toolApprovalStore";
import { useToolStore } from "../../stores/toolStore";
import { grantButtonLabel, grantTargetOf } from "../../utils/toolGrants";
import {
  approvalNote,
  externalToolNote,
  prettyArguments,
  toolLabel,
  toolTargetSummary,
} from "../../utils/toolLines";
import { writePreview, writePreviewText, writeSizeText } from "../../utils/toolWritePreview";
import { enabledSources } from "../../utils/webSearchSources";
import { Flex } from "../ui/Flex/Flex";
import { Body, BodyStrong } from "../ui/Typography/Typography";
import "./ToolApprovalDialog.css";

/**
 * Asks the user before a model's tool call runs. Mounted once for the app and shows the first request
 * of the queue. Closing it (Escape or the close control) denies the call, the same as Deny.
 */
export function ToolApprovalDialog() {
  const current = useToolApprovalStore((s) => (s.pending.length > 0 ? s.pending[0] : undefined));
  const resolveApproval = useToolApprovalStore((s) => s.resolveApproval);
  const tools = useToolStore((s) => s.tools);
  const searchSources = useToolStore((s) => s.searchSources);
  const enabledSearchSources = useToolStore((s) => s.enabledSearchSources);
  const requestSessionId = current?.request.sessionId;
  const inDispatch = useChatStore(
    (s) => s.sessions.find((session) => session.id === requestSessionId)?.kind === "dispatch",
  );
  if (!current) return null;

  const { id, toolName, arguments: args } = current.request;
  const spec = tools.find((tool) => tool.name === toolName);
  const label = toolLabel(toolName, spec?.serverName);
  const target = toolTargetSummary(args);
  // A tool that writes shows its size and the first lines of what it writes, not the whole content.
  const preview = spec?.risk === "write" ? writePreview(args) : null;
  // An MCP tool names its server; the built-in tools have their own notes.
  const note =
    spec?.source === "mcp"
      ? externalToolNote(spec.serverName)
      : approvalNote(
          toolName,
          spec?.risk,
          args,
          enabledSources(enabledSearchSources, searchSources),
        );
  const decide = (decision: ApprovalDecision) => resolveApproval(id, decision);
  // The grant button names what it allows (a host, a folder or the tool). A call that cannot be scoped has no grant button.
  const grantTarget = grantTargetOf(toolName, args);
  const grantButtonText = grantTarget === null ? null : grantButtonLabel(inDispatch);

  return (
    <Dialog
      open
      onOpenChange={(_, data) => {
        if (!data.open) decide("deny");
      }}
    >
      <DialogSurface>
        <DialogBody>
          <DialogTitle>Allow this tool call?</DialogTitle>
          <DialogContent>
            <Flex direction="column" gap="s">
              <BodyStrong>{label}</BodyStrong>
              {target && <BodyStrong className="tool-approval__target">{target}</BodyStrong>}
              {note && <Body>{note}</Body>}
              {preview ? (
                <>
                  <Body>{writeSizeText(preview)}</Body>
                  <pre className="tool-approval__arguments">{writePreviewText(preview)}</pre>
                </>
              ) : (
                <pre className="tool-approval__arguments">{prettyArguments(args)}</pre>
              )}
            </Flex>
          </DialogContent>
          <DialogActions className="tool-approval__actions">
            <Button appearance="secondary" autoFocus onClick={() => decide("deny")}>
              Deny
            </Button>
            <Button appearance="primary" onClick={() => decide("once")}>
              Allow once
            </Button>
            {grantButtonText !== null && (
              <Button appearance="secondary" onClick={() => decide("chat")}>
                {grantButtonText}
              </Button>
            )}
          </DialogActions>
        </DialogBody>
      </DialogSurface>
    </Dialog>
  );
}
