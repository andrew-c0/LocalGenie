import { Button } from "@fluentui/react-components";
import { useState } from "react";
import type { AskCall } from "../../../utils/askUser";
import { quickReplyButtons } from "../../../utils/quickReplies";
import { Flex } from "../../ui/Flex/Flex";
import { Body } from "../../ui/Typography/Typography";
import "./QuickReplies.css";

interface QuickRepliesProps {
  ask: AskCall;
  /** The user's reply after the question, or null when none came yet. */
  reply: string | null;
  /** The conversation can take an answer now (the same check the message field uses). */
  canAnswer: boolean;
  /** Sends the picked answer through the conversation's send path. Absent on a read-only transcript. */
  onAnswer?: (text: string) => Promise<boolean>;
}

/**
 * A question the model asked in a Dispatch conversation, with one button per answer. The buttons are active only
 * while the conversation can take an answer and no reply came after the question. A picked answer is sent once: the
 * buttons stay off until the send ends.
 */
export default function QuickReplies({ ask, reply, canAnswer, onAnswer }: QuickRepliesProps) {
  const [sending, setSending] = useState(false);
  const buttons = quickReplyButtons(ask.options, reply, canAnswer && onAnswer !== undefined);

  const pick = async (text: string) => {
    if (!onAnswer || sending) return;
    setSending(true);
    try {
      await onAnswer(text);
    } finally {
      setSending(false);
    }
  };

  return (
    <Flex direction="column" gap="s" className="quick-replies">
      <Body>{ask.question}</Body>
      <Flex as="fieldset" gap="s" wrap className="quick-replies__answers" aria-label="Answers">
        {buttons.map((button) => (
          <Button
            key={button.text}
            appearance={button.chosen ? "primary" : "secondary"}
            disabled={button.disabled || sending}
            onClick={() => void pick(button.text)}
          >
            {button.text}
          </Button>
        ))}
      </Flex>
    </Flex>
  );
}
