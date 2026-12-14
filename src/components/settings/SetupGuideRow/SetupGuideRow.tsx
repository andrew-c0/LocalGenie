import { Button } from "@fluentui/react-components";
import { BookOpenRegular } from "@fluentui/react-icons";
import { useNavigate } from "react-router-dom";
import { SettingsRowCard } from "../../ui/SettingsRowCard/SettingsRowCard";

/** Opens the first-run setup guide again. It only navigates: no saved setting is changed. */
export default function SetupGuideRow() {
  const navigate = useNavigate();

  return (
    <SettingsRowCard
      title="Setup guide"
      description="Go through the first-run setup again. No saved setting changes."
      icon={<BookOpenRegular />}
    >
      <Button appearance="secondary" onClick={() => navigate("/setup/welcome")}>
        Run setup
      </Button>
    </SettingsRowCard>
  );
}
