import { Button } from "@fluentui/react-components";
import { useNavigate } from "react-router-dom";
import { useDispatchMemoryStore } from "../../../stores/dispatchMemoryStore";
import { suggestionsOf, suggestionsWaitingText } from "../../../utils/dispatchMemory";
import { DISPATCH_SETTINGS_STATE } from "../../../utils/settingsScope";
import { Flex } from "../../ui/Flex/Flex";
import { Meta } from "../../ui/Typography/Typography";

/**
 * A line on the Dispatch landing when conversations suggested memory entries that wait for review: the count and a
 * link to the Dispatch memory card in Settings. Renders nothing when none wait.
 */
export function MemorySuggestionsLine() {
  const navigate = useNavigate();
  const count = useDispatchMemoryStore((s) => suggestionsOf(s.memories).length);
  const text = suggestionsWaitingText(count);
  if (text === null) return null;
  return (
    <Flex align="center" gap="s" wrap>
      <Meta>{text}</Meta>
      <Button
        size="small"
        appearance="subtle"
        onClick={() => navigate("/settings/inference", { state: DISPATCH_SETTINGS_STATE })}
      >
        Review in Settings
      </Button>
    </Flex>
  );
}
