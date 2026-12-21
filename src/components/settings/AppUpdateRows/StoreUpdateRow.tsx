import { Button } from "@fluentui/react-components";
import { StoreMicrosoftRegular } from "@fluentui/react-icons";
import { openExternal } from "../../../services/system";
import { MICROSOFT_STORE_URL } from "../../../utils/distribution";
import { errorMessage } from "../../../utils/errorMessage";
import { toast } from "../../../utils/toast";
import { SettingsRowCard } from "../../ui/SettingsRowCard/SettingsRowCard";

/**
 * The update row on a Microsoft Store build. The Store installs updates, and LocalGenie makes no request for them,
 * so the row only links to the Store listing.
 */
export default function StoreUpdateRow() {
  const openStore = () => {
    openExternal(MICROSOFT_STORE_URL).catch((err: unknown) =>
      toast.error("Could not open the Microsoft Store", errorMessage(err)),
    );
  };

  return (
    <SettingsRowCard
      title="Updates come from the Microsoft Store"
      description="The Store installs new versions. LocalGenie does not check for them."
      icon={<StoreMicrosoftRegular />}
    >
      <Button appearance="secondary" onClick={openStore}>
        Open Microsoft Store
      </Button>
    </SettingsRowCard>
  );
}
