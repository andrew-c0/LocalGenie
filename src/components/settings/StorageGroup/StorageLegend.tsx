import { Button, Tooltip } from "@fluentui/react-components";
import { FolderOpenRegular } from "@fluentui/react-icons";
import type { StorageLegendRow } from "../../../utils/storageChart";
import { Flex } from "../../ui/Flex/Flex";
import { SettingsRowCard } from "../../ui/SettingsRowCard/SettingsRowCard";
import { Body, Meta } from "../../ui/Typography/Typography";
import { UninstallNote } from "./UninstallNote";
import "./StorageGroup.css";

interface StorageLegendProps {
  /** One row per location, in the order of the ring's slices. */
  rows: StorageLegendRow[];
  /** What uninstalling removes and keeps, shown under the list. */
  note: string;
  /** The location under the pointer, shared with the ring. Null when none is hovered. */
  hoveredId: string | null;
  onHover: (id: string | null) => void;
  onOpen: (row: StorageLegendRow) => void;
}

/**
 * The legend of the storage ring: one list of the locations, each with its colour swatch, name and what it
 * holds, its size and share, and a square button that opens the folder. Hovering a row highlights its slice
 * in the ring. The note under the list says what uninstalling does to these locations.
 */
export function StorageLegend({ rows, note, hoveredId, onHover, onOpen }: StorageLegendProps) {
  return (
    <Flex direction="column" gap="s">
      <Flex as="ul" direction="column" gap="xs" className="storage-group__list">
        {rows.map((row) => {
          const hovered = row.id === hoveredId;
          return (
            <li
              key={row.id}
              className={
                hovered ? "storage-group__row storage-group__row--active" : "storage-group__row"
              }
              onMouseEnter={() => onHover(row.id)}
              onMouseLeave={() => onHover(null)}
            >
              <SettingsRowCard
                title={row.label}
                description={row.description}
                icon={<span className="storage-group__swatch" style={{ background: row.fill }} />}
              >
                <Flex align="center" gap="s">
                  <Body className="storage-group__size">{row.size}</Body>
                  <Meta className="storage-group__share">{row.shareText}</Meta>
                  <Tooltip content="Open directory" relationship="description" withArrow>
                    <Button
                      className="storage-group__open"
                      appearance="secondary"
                      icon={<FolderOpenRegular />}
                      aria-label={`Open ${row.label} directory`}
                      onClick={() => onOpen(row)}
                    />
                  </Tooltip>
                </Flex>
              </SettingsRowCard>
            </li>
          );
        })}
      </Flex>
      <UninstallNote note={note} />
    </Flex>
  );
}
