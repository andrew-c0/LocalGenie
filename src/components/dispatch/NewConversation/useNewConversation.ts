import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { createDispatchConversation } from "../../../services/dispatchCreate";
import { sendMessage, turnBlockReason } from "../../../services/dispatchRunner";
import type { AttachedSkill, DispatchTask } from "../../../types";
import type { PendingAttachment } from "../../../utils/attachments";
import { errorMessage } from "../../../utils/errorMessage";
import { toast } from "../../../utils/toast";
import type { ToolSwitches } from "../../ChatInput/ToolsChip/ToolsChipPanel/ToolsChipPanel";

/** What the new-conversation pane reads and does. */
export interface NewConversationState {
  /** The draft's tool switches: the tools switched off before the conversation exists. */
  switches: ToolSwitches;
  /**
   * Creates the conversation with this text and these files as its first message, and opens it. Resolves to true when
   * it was created.
   */
  send: (text: string, files: PendingAttachment[]) => Promise<boolean>;
}

/**
 * The new-conversation pane's state. The tool choice is a local draft: it is written to the session once the
 * conversation is created, before its first turn. The skills picked in the picker are copied into the conversation
 * at creation (`attachedSkills`). Sending the first message creates the conversation, stores the message and starts
 * the turn.
 */
export function useNewConversation(attachedSkills: AttachedSkill[]): NewConversationState {
  const navigate = useNavigate();
  const [switchedOff, setSwitchedOff] = useState<string[]>([]);

  const toggleTool = (toolName: string, enabled: boolean) => {
    setSwitchedOff((current) => {
      const others = current.filter((name) => name !== toolName);
      return enabled ? others : [...others, toolName];
    });
  };

  const send = async (text: string, files: PendingAttachment[]): Promise<boolean> => {
    const refusal = turnBlockReason(null);
    if (refusal) {
      toast.error("Could not start the conversation", refusal);
      return false;
    }
    // A conversation started from files only is titled with their names.
    const goal = text.trim() !== "" ? text : files.map((file) => file.name).join(", ");
    let created: DispatchTask;
    try {
      created = await createDispatchConversation(goal, switchedOff, attachedSkills, null, true);
    } catch (err) {
      toast.error("Could not create the conversation", errorMessage(err));
      return false;
    }
    navigate(`/dispatch/${created.id}`);
    try {
      await sendMessage(created.id, text, files);
    } catch (err) {
      toast.error("Could not send the message", errorMessage(err));
    }
    return true;
  };

  return { switches: { sessionId: null, disabled: switchedOff, onToggle: toggleTool }, send };
}
