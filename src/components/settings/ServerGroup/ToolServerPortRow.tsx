import { Input } from "@fluentui/react-components";
import { WrenchRegular } from "@fluentui/react-icons";
import type { KeyboardEvent } from "react";
import { PORT_VALID_RANGE } from "../../../utils/serverSettings";
import { TOOL_SERVER_PORT_HELP, TOOL_SERVER_PORT_LABEL } from "../../../utils/toolServerPort";
import { SettingsRowCard } from "../../ui/SettingsRowCard/SettingsRowCard";
import { useToolServerPortDraft } from "./useToolServerPortDraft";

/** The port of the second GenieX server that runs OCR for the tool. Saved on blur or Enter. */
export default function ToolServerPortRow() {
  const port = useToolServerPortDraft();

  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Enter") void port.commit();
  };

  return (
    <SettingsRowCard
      title={TOOL_SERVER_PORT_LABEL}
      description="Serves the Read text from image tool."
      help={TOOL_SERVER_PORT_HELP}
      icon={<WrenchRegular />}
      message={port.message}
    >
      <Input
        type="number"
        aria-label={TOOL_SERVER_PORT_LABEL}
        aria-invalid={port.message !== null}
        value={port.value}
        min={PORT_VALID_RANGE.min}
        max={PORT_VALID_RANGE.max}
        onChange={(_, data) => port.updateValue(data.value)}
        onBlur={() => void port.commit()}
        onKeyDown={handleKeyDown}
      />
    </SettingsRowCard>
  );
}
