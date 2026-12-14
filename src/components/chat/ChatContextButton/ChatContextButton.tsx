import { Button } from "@fluentui/react-components";
import { useState } from "react";
import { useChatRequestPreview } from "../../../hooks/useChatRequestPreview";
import { useCompactNow } from "../../../hooks/useCompactNow";
import { useContextWindow } from "../../../hooks/useContextWindow";
import { useChatStore } from "../../../stores/chatStore";
import type { ChatSession } from "../../../types";
import { chatContextBreakdown } from "../../../utils/contextBreakdown";
import { chatSessionsOf } from "../../../utils/conversations";
import { ConfirmDialog } from "../../ui/ConfirmDialog/ConfirmDialog";
import { ContextButton } from "../../ui/ContextButton/ContextButton";
import { Meta } from "../../ui/Typography/Typography";

interface ChatContextButtonProps {
  /** The open chat. Renders nothing for a conversation that is not a chat. */
  sessionId: string;
}

/** The chat's context in the composer's row. Its session is read from the store; the control is built on it. */
export function ChatContextButton({ sessionId }: ChatContextButtonProps) {
  const session = useChatStore((s) =>
    chatSessionsOf(s.sessions).find((item) => item.id === sessionId),
  );
  if (!session) return null;
  return <ChatContextControl session={session} />;
}

/**
 * The chat's breakdown of the next request, and Compact now inside its popover. The parts are the ones the send path
 * sends: the model's system blocks, the tools the chat offers, the messages from the newest summary on, and the files
 * among them. Every figure is an estimate.
 */
function ChatContextControl({ session }: { session: ChatSession }) {
  const windowTokens = useContextWindow();
  const preview = useChatRequestPreview(session.id);
  const compactNow = useCompactNow(session);
  const [confirming, setConfirming] = useState(false);
  const breakdown = chatContextBreakdown({
    windowTokens,
    modelBlocks: preview.systemBlocks,
    tools: preview.tools,
    messages: session.messages,
  });

  return (
    <>
      <ContextButton
        breakdown={breakdown}
        description="What the next request sends: the model's system prompt, the tools, the messages and their files."
        footer={(close) => (
          <>
            <Button
              type="button"
              size="small"
              appearance="secondary"
              disabled={compactNow.blocker !== null}
              title={compactNow.blocker ?? "Compact now"}
              onClick={() => {
                close();
                setConfirming(true);
              }}
            >
              Compact now
            </Button>
            {compactNow.blocker && <Meta>{compactNow.blocker}</Meta>}
          </>
        )}
      />
      {confirming && (
        <ConfirmDialog
          title="Compact this conversation now?"
          message="The earlier messages are replaced by a summary for the model. The summary is written now, with the loaded model. This is permanent: it cannot be undone, and the covered messages cannot be deleted or retried."
          confirmLabel="Compact"
          onConfirm={() => {
            setConfirming(false);
            compactNow.compact();
          }}
          onCancel={() => setConfirming(false)}
        />
      )}
    </>
  );
}
