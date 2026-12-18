import { Button } from "@fluentui/react-components";
import { useNavigate } from "react-router-dom";
import { useConversationMessages } from "../../../hooks/useConversationMessages";
import { useSessionMessages } from "../../../hooks/useSessionMessages";
import { useTurnAvailability } from "../../../hooks/useTurnAvailability";
import type { ConversationEntry } from "../../../utils/conversationEntries";
import { ageLabel } from "../../../utils/dispatchTime";
import { plainTextOf } from "../../../utils/markdownPlain";
import { answerInPlaceOf, pendingQuestionOf } from "../../../utils/overviewNeeds";
import { useConversationActions } from "../../dispatch/ConversationView/useConversationActions";
import QuickReplies from "../../dispatch/QuickReplies/QuickReplies";
import { Flex } from "../../ui/Flex/Flex";
import { StatusIcon } from "../../ui/StatusIcon/StatusIcon";
import { Body, BodyStrong, Meta, Secondary } from "../../ui/Typography/Typography";
import "./NeedsYouCard.css";

interface NeedsYouCardProps {
  entry: ConversationEntry;
  now: number;
}

/**
 * One conversation that waits on the user. A question with a few short answers is answered here, through the same
 * QuickReplies and send path the conversation page uses. Anything else (an approval, a long question) opens the
 * conversation.
 */
export function NeedsYouCard({ entry, now }: NeedsYouCardProps) {
  const navigate = useNavigate();
  const messageLoad = useConversationMessages(entry.sessionId);
  const messages = useSessionMessages(entry.sessionId);
  const { blocker } = useTurnAvailability(entry.id);
  const { send } = useConversationActions(entry.id);
  // A question is answered here once its messages are read; until then the card only opens the conversation.
  const ask = messageLoad.status === "loaded" ? pendingQuestionOf(messages) : null;
  const inPlace = ask !== null && answerInPlaceOf(ask);

  return (
    <article className="needs-you-card">
      <Flex align="center" gap="s" className="needs-you-card__head">
        <StatusIcon status="needs_you" />
        <BodyStrong
          as="span"
          truncate
          title={plainTextOf(entry.title)}
          className="needs-you-card__title"
        >
          {plainTextOf(entry.title)}
        </BodyStrong>
        <Meta as="span" truncate className="needs-you-card__time">
          {`Dispatch · ${ageLabel(entry.updatedAt, now)}`}
        </Meta>
        <Button
          appearance="subtle"
          onClick={() => navigate(`/dispatch/${encodeURIComponent(entry.id)}`)}
        >
          Open
        </Button>
      </Flex>
      {ask === null && <Secondary>Open the conversation to approve or answer.</Secondary>}
      {ask !== null && !inPlace && <Body>{plainTextOf(ask.question)}</Body>}
      {ask !== null && inPlace && (
        <QuickReplies ask={ask} reply={null} canAnswer={blocker === null} onAnswer={send} />
      )}
      {ask !== null && inPlace && blocker !== null && <Meta>{blocker}</Meta>}
    </article>
  );
}
