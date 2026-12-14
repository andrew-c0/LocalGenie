import { Button } from "@fluentui/react-components";
import { PinRegular } from "@fluentui/react-icons";
import type { ReactNode } from "react";
import { type ConversationEntry, conversationMetaOf } from "../../../utils/conversationEntries";
import { Flex } from "../Flex/Flex";
import { StatusIcon } from "../StatusIcon/StatusIcon";
import { Meta } from "../Typography/Typography";
import "./ConversationCard.css";

interface ConversationCardProps {
  entry: ConversationEntry;
  /** The time the card's relative time is read against (epoch ms). */
  now: number;
  /** The last conversation: a larger card with a two-line reply and a button under it. */
  featured?: boolean;
  /** The featured card's button, for example Continue or Open. */
  actionLabel?: string;
  onOpen: () => void;
  /** The conversation's menu, at the card's top right. Left out, the card has none. */
  menu?: ReactNode;
}

/**
 * A conversation as a card: its title, the latest reply on one line (two when featured), its status icon and its time.
 * The card's main part opens the conversation; the menu, when there is one, is beside it, not inside it.
 */
export function ConversationCard({
  entry,
  now,
  featured = false,
  actionLabel,
  onOpen,
  menu,
}: ConversationCardProps) {
  const meta = conversationMetaOf(entry, now, featured);
  const classes = [
    "conversation-card",
    featured && "conversation-card--featured",
    menu && "conversation-card--menu",
  ];
  return (
    <article className={classes.filter(Boolean).join(" ")}>
      <button type="button" className="conversation-card__open" onClick={onOpen}>
        <Flex align="center" gap="xs" className="conversation-card__title">
          {entry.pinned && (
            <span className="conversation-card__pin" role="img" aria-label="Pinned" title="Pinned">
              <PinRegular aria-hidden="true" />
            </span>
          )}
          {/* Plain spans: Fluent's text styles would override the one-line cut. */}
          <span className="conversation-card__name" title={entry.title}>
            {entry.title}
          </span>
        </Flex>
        <span className="conversation-card__snippet">{entry.snippet || "No reply yet"}</span>
        <Flex align="center" gap="s" wrap>
          {entry.status && <StatusIcon status={entry.status} />}
          <Meta as="span">{meta}</Meta>
        </Flex>
      </button>
      {menu && <div className="conversation-card__menu">{menu}</div>}
      {featured && actionLabel && (
        <div className="conversation-card__footer">
          <Button appearance="primary" onClick={onOpen}>
            {actionLabel}
          </Button>
        </div>
      )}
    </article>
  );
}
