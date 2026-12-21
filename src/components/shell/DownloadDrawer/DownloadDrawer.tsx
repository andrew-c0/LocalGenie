import {
  Button,
  Caption1Strong,
  Drawer,
  DrawerBody,
  DrawerHeader,
  DrawerHeaderTitle,
  Text,
} from "@fluentui/react-components";
import { DismissRegular } from "@fluentui/react-icons";
import { useOnlineStatus } from "../../../hooks/useOnlineStatus";
import {
  type DownloadItem,
  isDownloadActive,
  useDownloadStore,
} from "../../../stores/downloadStore";
import { discardConfirmText } from "../../../utils/downloadDiscard";
import { ConfirmDialog } from "../../ui/ConfirmDialog/ConfirmDialog";
import { DownloadItemCard } from "./DownloadItemCard/DownloadItemCard";
import { resumeDownload } from "./resumeDownload";
import { useDownloadActions } from "./useDownloadActions";
import "./DownloadDrawer.css";

interface Props {
  open: boolean;
  onClose: () => void;
}

/**
 * Right-side drawer listing active, finished and cancelled downloads. The pipeline runs in `DownloadRuntime`;
 * the drawer reads the store, and other components only enqueue downloads in it.
 */
export default function DownloadDrawer({ open, onClose }: Props) {
  const downloads = useDownloadStore((s) => s.downloads);
  const clearFinished = useDownloadStore((s) => s.clearFinished);
  const online = useOnlineStatus();
  const { busy, pendingDiscard, pause, discard, remove, confirmDiscard, dismissDiscard } =
    useDownloadActions();

  /** Resume or retry a cancelled or failed download by hand. The same path as the automatic retry. */
  const handleResume = (id: string) => {
    const entry = downloads.find((d) => d.id === id);
    if (entry) resumeDownload(entry);
  };

  /** Look up an entry by id and run an action on it; a card of a removed entry does nothing. */
  const withEntry = (id: string, action: (entry: DownloadItem) => void) => {
    const entry = downloads.find((d) => d.id === id);
    if (entry) action(entry);
  };

  const active = downloads.filter((d) => isDownloadActive(d.status));
  const past = downloads.filter(
    (d) => d.status === "finished" || d.status === "error" || d.status === "cancelled",
  );

  return (
    <Drawer
      open={open}
      position="end"
      size="small"
      onOpenChange={(_, data) => {
        if (!data.open) onClose();
      }}
    >
      <DrawerHeader>
        <DrawerHeaderTitle
          action={
            <Button
              appearance="secondary"
              icon={<DismissRegular />}
              aria-label="Close downloads"
              onClick={onClose}
            />
          }
        >
          Downloads
        </DrawerHeaderTitle>
      </DrawerHeader>

      <DrawerBody>
        {downloads.length === 0 && <Text>No downloads yet.</Text>}

        {past.length > 0 && (
          <div className="download-drawer__toolbar">
            <Button appearance="secondary" onClick={clearFinished}>
              Clear finished
            </Button>
          </div>
        )}

        {active.length > 0 && (
          <section className="download-drawer__section">
            <Caption1Strong>Active</Caption1Strong>
            {active.map((d) => (
              <DownloadItemCard
                key={d.id}
                download={d}
                active
                online={online}
                busy={busy.has(d.id)}
                onPause={(id) => withEntry(id, pause)}
                onCancel={(id) => withEntry(id, discard)}
                onResume={handleResume}
                onRemove={(id) => withEntry(id, remove)}
              />
            ))}
          </section>
        )}

        {past.length > 0 && (
          <section className="download-drawer__section">
            <Caption1Strong>History</Caption1Strong>
            {past.map((d) => (
              <DownloadItemCard
                key={d.id}
                download={d}
                active={false}
                online={online}
                busy={busy.has(d.id)}
                onPause={(id) => withEntry(id, pause)}
                onCancel={(id) => withEntry(id, discard)}
                onResume={handleResume}
                onRemove={(id) => withEntry(id, remove)}
              />
            ))}
          </section>
        )}
      </DrawerBody>

      {pendingDiscard && (
        <ConfirmDialog
          {...discardConfirmText(pendingDiscard)}
          confirmLabel="Delete files"
          cancelLabel="Keep"
          onConfirm={confirmDiscard}
          onCancel={dismissDiscard}
        />
      )}
    </Drawer>
  );
}
