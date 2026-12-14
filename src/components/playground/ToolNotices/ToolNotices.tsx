import { Button, MessageBar, MessageBarActions, MessageBarBody } from "@fluentui/react-components";
import { useNavigate } from "react-router-dom";
import type { ToolNotice } from "../../../utils/toolNotices";
import { Flex } from "../../ui/Flex/Flex";

interface ToolNoticesProps {
  notices: ToolNotice[];
}

/**
 * The one place for a tool's errors and warnings, above its composer. Each line is a message bar; a missing runtime
 * has a button to Settings > Runtimes. Takes no space when there is nothing to say.
 */
export function ToolNotices({ notices }: ToolNoticesProps) {
  const navigate = useNavigate();
  if (notices.length === 0) return null;

  return (
    <Flex direction="column" gap="s">
      {notices.map((notice) => (
        <MessageBar key={`${notice.intent}-${notice.message}`} intent={notice.intent}>
          <MessageBarBody>{notice.message}</MessageBarBody>
          {notice.action === "open-runtimes" && (
            <MessageBarActions>
              <Button appearance="secondary" onClick={() => navigate("/settings/runtimes")}>
                Open Runtimes
              </Button>
            </MessageBarActions>
          )}
        </MessageBar>
      ))}
    </Flex>
  );
}
