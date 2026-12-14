import { Switch } from "@fluentui/react-components";
import { Flex } from "../../ui/Flex/Flex";
import { Meta } from "../../ui/Typography/Typography";

interface ScheduleMemoryFieldProps {
  useMemory: boolean;
  onChange: (useMemory: boolean) => void;
}

/**
 * The switch that says whether the conversations a schedule starts use Dispatch memory. A conversation takes the
 * entries as they are when it starts; the global switch in Settings > Dispatch can turn memory off for all of them.
 */
export function ScheduleMemoryField({ useMemory, onChange }: ScheduleMemoryFieldProps) {
  return (
    <Flex direction="column" gap="xs">
      <Switch
        label="Use Dispatch memory"
        checked={useMemory}
        onChange={(_, data) => onChange(data.checked)}
      />
      <Meta>
        {useMemory
          ? "Each new conversation gets the memory entries as they are when it starts."
          : "The conversations this schedule starts get no memory."}
      </Meta>
    </Flex>
  );
}
