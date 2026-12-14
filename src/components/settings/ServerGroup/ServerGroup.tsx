import { useEffect } from "react";
import { useServerSettingsStore } from "../../../stores/serverSettingsStore";
import { errorMessage } from "../../../utils/errorMessage";
import { SettingsRowCard } from "../../ui/SettingsRowCard/SettingsRowCard";
import AllowedOriginsRow from "./AllowedOriginsRow";
import KeepaliveRow from "./KeepaliveRow";
import ServerPortRow from "./ServerPortRow";
import ToolServerPortRow from "./ToolServerPortRow";

/**
 * The GenieX server's settings as rows: the port, the OCR port, the allowed origins and the keepalive. Each row
 * saves itself; there is no Save button. A failed read of the saved settings is shown, not left blank.
 */
export default function ServerGroup() {
  const loadError = useServerSettingsStore((s) => s.loadError);
  const load = useServerSettingsStore((s) => s.load);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <>
      <ServerPortRow />
      <ToolServerPortRow />
      <AllowedOriginsRow />
      <KeepaliveRow />
      {loadError !== null && (
        <SettingsRowCard
          title="Server settings could not be read"
          message={errorMessage(loadError)}
        />
      )}
    </>
  );
}
