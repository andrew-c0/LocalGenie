import { Input } from "@fluentui/react-components";
import { GlobeRegular } from "@fluentui/react-icons";
import type { KeyboardEvent } from "react";
import { SettingsRowCard } from "../../ui/SettingsRowCard/SettingsRowCard";
import { useOriginsDraft } from "./useOriginsDraft";

/** The web origins allowed to call the server (CORS). Saved on blur or Enter, once they are not blank. */
export default function AllowedOriginsRow() {
  const origins = useOriginsDraft();

  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Enter") void origins.commit();
  };

  return (
    <SettingsRowCard
      title="Allowed origins"
      description="Web origins that may call the server. * allows any origin."
      help="Web origins allowed to call the server (CORS), separated by commas. * allows any origin."
      icon={<GlobeRegular />}
      message={origins.message}
      block
    >
      <Input
        aria-label="Allowed origins"
        aria-invalid={origins.message !== null}
        value={origins.value}
        onChange={(_, data) => origins.updateValue(data.value)}
        onBlur={() => void origins.commit()}
        onKeyDown={handleKeyDown}
      />
    </SettingsRowCard>
  );
}
