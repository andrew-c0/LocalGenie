import { useDispatchTitles } from "../../hooks/useDispatchTitles";
import { continueInterrupted, stopInterrupted } from "../../services/dispatchResume";
import type { ResumeGroup } from "../../utils/dispatchResume";
import { continueOrder, resumeCopy } from "../../utils/dispatchResume";
import { ConfirmDialog } from "../ui/ConfirmDialog/ConfirmDialog";
import { Body } from "../ui/Typography/Typography";

interface DispatchResumeDialogProps {
  groups: ResumeGroup[];
  /** Clears the offer. Called once the user has answered. */
  onDismiss: () => void;
}

/**
 * The resume dialog itself. Mounted only while an offer is open, so the title subscription runs only then, not on every
 * streamed token of the app.
 */
export function DispatchResumeDialog({ groups, onDismiss }: DispatchResumeDialogProps) {
  const titles = useDispatchTitles();
  const copy = resumeCopy(groups, titles);
  const tasks = continueOrder(groups);

  return (
    <ConfirmDialog
      title="Dispatch was interrupted"
      message={
        <>
          <Body>{copy.intro}</Body>
          {copy.items.length > 0 && (
            <ul>
              {copy.items.map((item) => (
                <li key={item.id}>{item.title}</li>
              ))}
              {copy.more > 0 && <li>{`and ${copy.more} more`}</li>}
            </ul>
          )}
          <Body>{copy.modelLine}</Body>
        </>
      }
      confirmLabel="Continue"
      cancelLabel="Not now"
      onConfirm={() => {
        onDismiss();
        void continueInterrupted(tasks);
      }}
      onCancel={() => {
        onDismiss();
        void stopInterrupted(tasks);
      }}
    />
  );
}
