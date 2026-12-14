import { ChevronRightRegular } from "@fluentui/react-icons";
import type { ReactNode } from "react";
import type { ConversationEntry } from "../../../utils/conversationEntries";
import { landingPicksOf } from "../../../utils/conversationLanding";
import { CardGrid } from "../CardGrid/CardGrid";
import { ConversationCard } from "../ConversationCard/ConversationCard";
import { Flex } from "../Flex/Flex";
import { StateBlock } from "../StateBlock/StateBlock";
import { BodyStrong, SectionTitle } from "../Typography/Typography";
import "./ConversationLanding.css";

interface ConversationLandingProps {
  /** The conversations the landing picks from, newest first. */
  entries: ConversationEntry[];
  /** Every conversation, for the "All conversations" row. The row shows only when there is one. */
  totalCount: number;
  /** The featured card's button: Continue for a chat, Open for a Dispatch conversation. */
  actionLabel: string;
  /** Shown when there are no conversations to pick from. */
  emptyMessage: string;
  onOpen: (entry: ConversationEntry) => void;
  onShowAll: () => void;
  /** The menu of each card. Left out, the cards have none. */
  renderMenu?: (entry: ConversationEntry) => ReactNode;
}

/**
 * The last conversation as a highlighted card, the pinned and recent ones as a grid of cards, and a row to the full
 * history. With no conversation it says so in `emptyMessage`.
 */
export function ConversationLanding({
  entries,
  totalCount,
  actionLabel,
  emptyMessage,
  onOpen,
  onShowAll,
  renderMenu,
}: ConversationLandingProps) {
  const now = Date.now();
  const { latest, recent } = landingPicksOf(entries);

  return (
    <Flex direction="column" gap="l">
      {latest ? (
        <section className="conversation-landing__section" aria-label="Last conversation">
          <SectionTitle>Last conversation</SectionTitle>
          <ConversationCard
            entry={latest}
            now={now}
            featured
            actionLabel={actionLabel}
            onOpen={() => onOpen(latest)}
            menu={renderMenu?.(latest)}
          />
        </section>
      ) : (
        <StateBlock message={emptyMessage} />
      )}

      {recent.length > 0 && (
        <section className="conversation-landing__section">
          <SectionTitle>Pinned and recent</SectionTitle>
          <CardGrid>
            {recent.map((entry) => (
              <ConversationCard
                key={entry.id}
                entry={entry}
                now={now}
                onOpen={() => onOpen(entry)}
                menu={renderMenu?.(entry)}
              />
            ))}
          </CardGrid>
        </section>
      )}

      {totalCount > 0 && (
        <button type="button" className="conversation-landing__all" onClick={onShowAll}>
          <Flex align="center" justify="between" gap="s">
            <BodyStrong as="span">{`All conversations (${totalCount})`}</BodyStrong>
            <ChevronRightRegular aria-hidden="true" />
          </Flex>
        </button>
      )}
    </Flex>
  );
}
