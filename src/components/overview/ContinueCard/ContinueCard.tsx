import { BotRegular, ChatRegular } from "@fluentui/react-icons";
import type { ConversationEntry } from "../../../utils/conversationEntries";
import { plainTextOf } from "../../../utils/markdownPlain";
import { continueMetaOf } from "../../../utils/overviewContinue";
import { Flex } from "../../ui/Flex/Flex";
import { BodyStrong, Meta, Secondary } from "../../ui/Typography/Typography";
import "./ContinueCard.css";

interface ContinueCardProps {
  entry: ConversationEntry;
  now: number;
  onOpen: () => void;
}

/**
 * A conversation as a card for the Overview: its icon and title, the latest reply on one line, and its kind with the
 * time or the status. The whole card opens the conversation.
 */
export function ContinueCard({ entry, now, onOpen }: ContinueCardProps) {
  const Icon = entry.status === null ? ChatRegular : BotRegular;
  const title = plainTextOf(entry.title);
  return (
    <button type="button" className="continue-card" onClick={onOpen}>
      <Flex as="span" align="center" gap="s" className="continue-card__head">
        <span className="continue-card__icon">
          <Icon aria-hidden="true" />
        </span>
        <BodyStrong as="span" truncate title={title} className="continue-card__title">
          {title}
        </BodyStrong>
      </Flex>
      <Secondary as="span" truncate title={entry.snippet} className="continue-card__snippet">
        {entry.snippet || "No reply yet"}
      </Secondary>
      <Meta as="span" truncate className="continue-card__meta">
        {continueMetaOf(entry, now)}
      </Meta>
    </button>
  );
}
