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
import { isDownloadActive, useDownloadStore } from "../../../stores/downloadStore";
import { DownloadItemCard } from "./DownloadItemCard/DownloadItemCard";
import { resumeDownload } from "./resumeDownload";
import { useDownloadCancel } from "./useDownloadCancel";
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
  const remove = useDownloadStore((s) => s.remove);
  const clearFinished = useDownloadStore((s) => s.clearFinished);
  const online = useOnlineStatus();
  const { cancelling, cancel } = useDownloadCancel();

  /** A queued entry has no backend download yet, so cancelling it just removes it. */
  const handleCancel = (id: string) => {
    const entry = downloads.find((d) => d.id === id);
    if (entry?.status === "queued") remove(id);
    else void cancel(id);
  };

  /** Resume or retry a cancelled or failed download by hand. The same path as the automatic retry. */
  const handleResume = (id: string) => {
    const entry = downloads.find((d) => d.id === id);
    if (entry) resumeDownload(entry);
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
                busy={cancelling.has(d.id)}
                onCancel={handleCancel}
                onResume={handleResume}
                onRemove={remove}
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
                busy={cancelling.has(d.id)}
                onCancel={handleCancel}
                onResume={handleResume}
                onRemove={remove}
              />
            ))}
          </section>
        )}
      </DrawerBody>
    </Drawer>
  );
}
