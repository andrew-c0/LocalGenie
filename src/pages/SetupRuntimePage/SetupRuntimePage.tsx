import { RuntimeInstallCard } from "../../components/setup/RuntimeInstallCard/RuntimeInstallCard";
import { SetupPageFrame } from "../../components/setup/SetupPageFrame/SetupPageFrame";
import { Flex } from "../../components/ui/Flex/Flex";
import { RetryBlock } from "../../components/ui/RetryBlock/RetryBlock";
import { StateBlock } from "../../components/ui/StateBlock/StateBlock";
import { useRuntimeStore } from "../../stores/runtimeStore";
import { orderedEngineIds } from "../../utils/runtimeRoles";

/**
 * The second step: the engines from the same runtime list Settings > Runtimes reads, the chat engine first. Only
 * the chat engine gates Next; the image and speech engines are optional and can be added later in Settings.
 */
export default function SetupRuntimePage() {
  const runtimes = useRuntimeStore((s) => s.runtimes);
  const readError = useRuntimeStore((s) => s.readError);
  const reload = () => void useRuntimeStore.getState().refresh();

  return (
    <SetupPageFrame
      title="Set up the engines"
      subtitle="LocalGenie runs models with a few engines, each for its own kind of model. The chat engine is needed for the next step. The others are optional, and you can add them later in Settings > Runtimes."
    >
      {runtimes === null && readError !== null && (
        <RetryBlock compact error={readError} subject="the runtime list" onRetry={reload} />
      )}
      {runtimes === null && readError === null && <StateBlock message="Reading the engines…" />}
      {runtimes !== null && (
        <Flex direction="column" gap="m">
          {orderedEngineIds(runtimes.map((r) => r.id)).map((id) => (
            <RuntimeInstallCard key={id} runtimeId={id} />
          ))}
        </Flex>
      )}
    </SetupPageFrame>
  );
}
