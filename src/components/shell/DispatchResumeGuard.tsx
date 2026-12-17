import { useDispatchResumeOffer } from "../../hooks/useDispatchResumeOffer";
import { DispatchResumeDialog } from "./DispatchResumeDialog";

/**
 * Offers to continue the Dispatch conversations an app close interrupted. Shown once per app start, after the
 * startup reads, when the CLI is installed and nothing is in progress; otherwise the conversations stay
 * interrupted for the next start. Continue starts the server if needed, then runs them in order. Not now stops
 * them, so the offer does not come back.
 */
export default function DispatchResumeGuard() {
  const { offer, dismiss } = useDispatchResumeOffer();
  if (!offer) return null;
  return <DispatchResumeDialog groups={offer.groups} onDismiss={dismiss} />;
}
