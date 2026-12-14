import { Button, Input } from "@fluentui/react-components";
import { SearchRegular } from "@fluentui/react-icons";
import { type ReactNode, useState } from "react";
import {
  countInUse,
  filterPickItems,
  groupPickItems,
  type PickItem,
} from "../../../utils/pickList";
import { Flex } from "../Flex/Flex";
import { Meta } from "../Typography/Typography";
import { PickGroups } from "./PickGroups";
import "./PickList.css";

interface PickListProps {
  /** The list's name for screen readers, such as "Tools for this chat, 3 active". */
  ariaLabel: string;
  items: PickItem[];
  onToggle: (id: PickItem["id"], checked: boolean) => void;
  /** Most items that can be picked. Once reached, the others are disabled and the footer says so. */
  limit?: number;
  /** Shown above the search: a warning, or a summary that needs attention. */
  notices?: ReactNode;
  /** Shown under the list, above the footer: a budget line, for example. */
  details?: ReactNode;
  /** Shown when there are no items at all. */
  emptyText: string;
  /** The footer button's label, which names the settings page that owns the list. */
  settingsLabel: string;
  onOpenSettings: () => void;
}

/**
 * The searchable multi-select of a composer popup, shared by the tools and the skills. A search box filters the items
 * by name, description and group; the items are grouped under their headings, with the unavailable ones last. The footer
 * counts the items in use and opens the settings page that owns the list.
 */
export function PickList({
  ariaLabel,
  items,
  onToggle,
  limit,
  notices,
  details,
  emptyText,
  settingsLabel,
  onOpenSettings,
}: PickListProps) {
  const [query, setQuery] = useState("");
  const groups = groupPickItems(filterPickItems(items, query));
  const inUse = countInUse(items);
  const usage = limit === undefined ? `${inUse} in use` : `${inUse} of ${limit} in use`;

  return (
    <Flex direction="column" gap="s">
      {notices}
      <Input
        type="search"
        className="pick-list__search"
        autoFocus
        value={query}
        onChange={(_, data) => setQuery(data.value)}
        placeholder="Search"
        aria-label={`Search ${ariaLabel}`}
        contentBefore={<SearchRegular />}
      />
      {items.length === 0 && <Meta>{emptyText}</Meta>}
      {items.length > 0 && groups.length === 0 && <Meta>No match for “{query.trim()}”.</Meta>}
      {groups.length > 0 && (
        <PickGroups
          groups={groups}
          atLimit={limit !== undefined && inUse >= limit}
          onToggle={onToggle}
        />
      )}
      {details}
      <Flex align="center" justify="between" gap="s" className="pick-list__foot">
        <Meta>{usage}</Meta>
        <Button type="button" appearance="subtle" size="small" onClick={onOpenSettings}>
          {settingsLabel}
        </Button>
      </Flex>
    </Flex>
  );
}
