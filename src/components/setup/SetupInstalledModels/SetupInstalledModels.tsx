import { Button, Spinner } from "@fluentui/react-components";
import { ChatRegular } from "@fluentui/react-icons";
import { isSameRepoModel } from "../../../utils/setupModels";
import { Flex } from "../../ui/Flex/Flex";
import { LockedTooltip } from "../../ui/LockedTooltip/LockedTooltip";
import { SurfaceCard } from "../../ui/SurfaceCard/SurfaceCard";
import { Body } from "../../ui/Typography/Typography";

interface SetupInstalledModelsProps {
  /** Installed models that are not one of the recommended ones. */
  names: readonly string[];
  /** The model being loaded now, or null. */
  loadingName: string | null;
  /** The model loaded now, or null. */
  activeModelId: string | null;
  /** Why Load is off, or null. */
  loadLock: string | null;
  onLoad: (name: string) => void;
}

/** Models already installed on this device, outside the recommended list. Each can be loaded from here. */
export function SetupInstalledModels({
  names,
  loadingName,
  activeModelId,
  loadLock,
  onLoad,
}: SetupInstalledModelsProps) {
  if (names.length === 0) return null;
  const busy = loadingName !== null;

  return (
    <SurfaceCard title="Already installed">
      <Flex direction="column" gap="s">
        {names.map((name) => {
          const loaded = activeModelId !== null && isSameRepoModel(name, activeModelId);
          const loading = loadingName === name;
          return (
            <Flex key={name} align="center" justify="between" gap="s">
              <Body>{name}</Body>
              {loaded ? (
                <Button appearance="secondary" icon={<ChatRegular />} disabled>
                  Loaded
                </Button>
              ) : (
                <LockedTooltip reason={loadLock}>
                  <Button
                    appearance="secondary"
                    icon={loading ? <Spinner size="tiny" /> : <ChatRegular />}
                    disabled={loadLock !== null || busy}
                    onClick={() => onLoad(name)}
                  >
                    {loading ? "Loading…" : "Load"}
                  </Button>
                </LockedTooltip>
              )}
            </Flex>
          );
        })}
      </Flex>
    </SurfaceCard>
  );
}
