import { Button, Tooltip } from "@fluentui/react-components";
import { SendRegular, StopRegular } from "@fluentui/react-icons";
import { type KeyboardEvent, type ReactNode, useRef } from "react";
import { useFitTextarea } from "../../../hooks/useFitTextarea";
import { Flex } from "../Flex/Flex";
import "./MessageComposer.css";

/** The message box grows from one row up to this many rows, then scrolls. */
const MAX_INPUT_ROWS = 5;

/** The button at the end of the box's last row: Send when idle, Stop while a reply runs, in the same place. */
export type ComposerAction =
  | { kind: "send"; disabled: boolean; onSend: () => void }
  | { kind: "stop"; label: string; onStop: () => void };

export interface MessageComposerProps {
  value: string;
  onChange: (value: string) => void;
  /** Enter without Shift. The caller decides whether that sends. */
  onSubmit: () => void;
  placeholder: string;
  /** Turns the field off. The buttons follow their own `action`. */
  disabled: boolean;
  /** Directly above the box: the Dispatch activity bar. */
  above?: ReactNode;
  /** Why the message cannot be sent, or that it waits in a queue. Shown in the tooltip of Send or Stop. */
  note?: string | null;
  /** The attach button, first in the last row. Left out when the model takes no files. */
  attach?: ReactNode;
  /** The first row: the attached files, one line each. The row is left out when there are none. */
  attachments?: ReactNode;
  action: ComposerAction;
  /** The last row, after the attach button: the tools, skills and context buttons. Send or Stop sits on the right. */
  controls?: ReactNode;
}

/**
 * The message box shared by the chat and Dispatch: one bordered box. The attached files, when there are any, sit
 * above the growing text field (borderless, so the box takes the focus ring). The last row holds the attach button
 * and the controls on the left and the square Send or Stop button on the right, whose tooltip carries the note. Enter sends and Shift+Enter starts a line; the owner decides what sending does.
 */
export function MessageComposer({
  value,
  onChange,
  onSubmit,
  placeholder,
  disabled,
  above,
  note,
  attach,
  attachments,
  action,
  controls,
}: MessageComposerProps) {
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  useFitTextarea(textareaRef, value, MAX_INPUT_ROWS);

  const handleKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      onSubmit();
    }
  };

  return (
    <div className="message-composer">
      {above}
      <div className="message-composer__box">
        {attachments !== undefined && (
          <Flex align="center" gap="s" wrap className="message-composer__files">
            {attachments}
          </Flex>
        )}
        <textarea
          ref={textareaRef}
          className="message-composer__field"
          value={value}
          onChange={(event) => onChange(event.target.value)}
          onKeyDown={handleKeyDown}
          placeholder={placeholder}
          rows={1}
          disabled={disabled}
          aria-label="Message"
        />
        <Flex align="center" justify="between" gap="s" className="message-composer__actions">
          <Flex align="center" gap="s" wrap className="message-composer__controls">
            {attach}
            {controls}
          </Flex>
          {action.kind === "stop" ? (
            <Tooltip
              content={note ? `${action.label}. ${note}` : action.label}
              relationship="label"
            >
              <Button
                type="button"
                appearance="secondary"
                className="message-composer__square"
                onClick={action.onStop}
                aria-label={action.label}
                icon={<StopRegular />}
              />
            </Tooltip>
          ) : (
            <Tooltip content={note ?? "Send message"} relationship="description">
              <Button
                type="button"
                appearance="primary"
                className="message-composer__square"
                onClick={action.onSend}
                // Focusable while off, so the keyboard also reaches the reason in the tooltip.
                disabledFocusable={action.disabled}
                aria-label="Send message"
                icon={<SendRegular />}
              />
            </Tooltip>
          )}
        </Flex>
      </div>
    </div>
  );
}
