import { useDispatchStore } from "../../../stores/dispatchStore";
import { LocalLoadStatus } from "../../ui/LocalLoadStatus/LocalLoadStatus";

/**
 * The Dispatch conversations while they are not loaded: a spinner while the read runs, or the error with a Try
 * again button. Renders nothing once they are loaded. The conversations are stored locally, so there is no skeleton.
 */
export function DispatchLoadStatus() {
  const loaded = useDispatchStore((s) => s.loaded);
  const loadError = useDispatchStore((s) => s.loadError);
  const load = useDispatchStore((s) => s.load);

  return (
    <LocalLoadStatus
      loaded={loaded}
      loadError={loadError}
      onRetry={() => void load()}
      loadingText="Loading conversations…"
      failedText="Could not load the Dispatch conversations."
    />
  );
}
