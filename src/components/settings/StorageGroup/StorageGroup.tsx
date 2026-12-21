import { Button } from "@fluentui/react-components";
import { ArrowClockwiseRegular, DatabaseRegular } from "@fluentui/react-icons";
import { useState } from "react";
import type { AsyncData } from "../../../hooks/useAsyncData";
import { useDistributionChannel } from "../../../hooks/useDistributionChannel";
import { openStorageFolder } from "../../../services/storage";
import { errorMessage } from "../../../utils/errorMessage";
import {
  donutDescription,
  type StorageLegendRow,
  storageLegendRows,
} from "../../../utils/storageChart";
import { type StorageView, uninstallNames, uninstallNote } from "../../../utils/storageUsage";
import { toast } from "../../../utils/toast";
import { Flex } from "../../ui/Flex/Flex";
import { RetryBlock } from "../../ui/RetryBlock/RetryBlock";
import { SettingsRowCard } from "../../ui/SettingsRowCard/SettingsRowCard";
import { SettingsSection } from "../../ui/SettingsSection/SettingsSection";
import { SkeletonBlock } from "../../ui/Skeletons/SkeletonBlock";
import { SkeletonRows } from "../../ui/Skeletons/SkeletonRows";
import { StorageDonut } from "./StorageDonut/StorageDonut";
import { StorageLegend } from "./StorageLegend";
import { StoreDataDeleteRow } from "./StoreDataDeleteRow";
import "./StorageGroup.css";

interface StorageGroupProps {
  /** The storage view, read by the About page. A failed read shows a retry here. */
  storage: AsyncData<StorageView>;
}

/**
 * Settings > About > Data: what LocalGenie keeps on this device. A ring shows each location's share of the total,
 * and the legend lists each location with its size and a button that opens its folder. Hovering a slice or a row
 * highlights the other. The skeleton and the retry keep the section usable while the read runs or fails. A Store
 * build also gets the "Delete app data" row.
 */
export default function StorageGroup({ storage }: StorageGroupProps) {
  const view = storage.data;
  const rows = view ? storageLegendRows(view) : [];
  const note = view ? uninstallNote(uninstallNames(view)) : "";
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const channel = useDistributionChannel();

  const handleOpen = (row: StorageLegendRow) => {
    openStorageFolder(row.id).catch((err: unknown) => {
      toast.error(`Could not open ${row.label}`, errorMessage(err));
    });
  };

  return (
    <SettingsSection title="Data">
      <SettingsRowCard
        title="Storage on this device"
        description={view ? `${view.total} in ${locationCount(rows)}` : undefined}
        icon={<DatabaseRegular />}
      >
        <Button
          appearance="secondary"
          icon={<ArrowClockwiseRegular />}
          onClick={storage.retry}
          disabled={storage.status === "loading"}
        >
          Refresh
        </Button>
      </SettingsRowCard>

      {storage.status === "error" && (
        <RetryBlock
          compact
          error={storage.error}
          subject="LocalGenie storage"
          lead="Could not read storage usage."
          onRetry={storage.retry}
        />
      )}
      {storage.status === "loading" && (
        <Flex wrap gap="l" align="center" className="storage-group__body">
          <div className="storage-group__chart">
            <SkeletonBlock height={RING_SIZE} />
          </div>
          <div className="storage-group__legend">
            <SkeletonRows count={4} />
          </div>
        </Flex>
      )}
      {view && (
        <Flex wrap gap="l" align="center" className="storage-group__body">
          <div className="storage-group__chart">
            <StorageDonut
              rows={rows}
              total={view.total}
              description={donutDescription(rows, view.total)}
              hoveredId={hoveredId}
              onHover={setHoveredId}
            />
          </div>
          <div className="storage-group__legend">
            <StorageLegend
              rows={rows}
              note={note}
              hoveredId={hoveredId}
              onHover={setHoveredId}
              onOpen={handleOpen}
            />
          </div>
        </Flex>
      )}
      {channel === "store" && <StoreDataDeleteRow />}
    </SettingsSection>
  );
}

/** The ring's size in pixels. The skeleton takes the same size, so the page does not jump when the data arrives. */
const RING_SIZE = 260;

/** "1 location" or "N locations", for the line under the row title. */
function locationCount(rows: StorageLegendRow[]): string {
  return rows.length === 1 ? "1 location" : `${rows.length} locations`;
}
