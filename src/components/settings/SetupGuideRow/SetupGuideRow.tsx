import { Button } from "@fluentui/react-components";
import { useNavigate } from "react-router-dom";
import { SettingRow } from "../../ui/SettingRow/SettingRow";

/** Opens the first-run setup guide again. It only navigates: no saved setting is changed. */
export default function SetupGuideRow() {
  const navigate = useNavigate();

  return (
    <SettingRow
      label="Setup guide"
      help="Go through the first-run setup again. No saved setting changes."
    >
      <Button appearance="secondary" onClick={() => navigate("/setup/welcome")}>
        Run setup
      </Button>
    </SettingRow>
  );
}
