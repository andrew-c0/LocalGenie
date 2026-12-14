import { useCliLock } from "../../../hooks/useCliLock";
import { useTurnAvailability } from "../../../hooks/useTurnAvailability";
import { newConversationPlaceholder } from "../../../utils/dispatchStart";
import { DispatchInput } from "../DispatchInput/DispatchInput";
import { SkillsChip } from "../SkillsChip/SkillsChip";
import { useSkillPicks } from "../SkillsChip/useSkillPicks";
import { useNewConversation } from "./useNewConversation";

/**
 * The message field at the bottom of the Dispatch landing. Sending its first message creates the conversation
 * and opens it; a stopped server or a missing model is explained by the Send tooltip. The tools chip chooses the tools the conversation may use, and the skills chip the skills it
 * attaches.
 */
export function NewConversation() {
  const { blocker, queuedNote } = useTurnAvailability(null);
  const picks = useSkillPicks();
  const cliLock = useCliLock();
  const { switches, send } = useNewConversation(picks.attached);

  return (
    <DispatchInput
      blocker={blocker}
      queuedNote={queuedNote}
      showStop={false}
      onSend={send}
      switches={switches}
      extraTools={<SkillsChip picks={picks} switchedOff={switches.disabled} />}
      placeholder={newConversationPlaceholder(cliLock)}
    />
  );
}
