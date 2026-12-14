import { Input } from "@fluentui/react-components";
import { PlugConnectedRegular } from "@fluentui/react-icons";
import type { KeyboardEvent } from "react";
import { PORT_VALID_RANGE } from "../../../utils/serverSettings";
import { SettingsRowCard } from "../../ui/SettingsRowCard/SettingsRowCard";
import { useServerPortDraft } from "./useServerPortDraft";

/** The GenieX server's port. Saved on blur or Enter, once it is a free, valid port. */
export default function ServerPortRow() {
  const port = useServerPortDraft();

  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Enter") void port.commit();
  };

  return (
    <SettingsRowCard
      title="Port"
      description="The local port the GenieX server listens on."
      help={`The server listens on 127.0.0.1. Must be ${PORT_VALID_RANGE.min}–${PORT_VALID_RANGE.max}.`}
      icon={<PlugConnectedRegular />}
      message={port.message}
    >
      <Input
        type="number"
        aria-label="Port"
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
