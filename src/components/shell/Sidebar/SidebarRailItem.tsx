import { Badge, CounterBadge, Tab, Tooltip } from "@fluentui/react-components";
import type { RouteMeta } from "../../../navigation/routes";
import type { DispatchBadge } from "../../../utils/dispatchBadge";

interface SidebarRailItemProps {
  route: RouteMeta;
  /** The tooltip that explains a lock, or null when the area is open. */
  lockedReason: string | null;
  /** Count shown on the icon (the installed models). 0 shows no badge. */
  badgeCount: number;
  /** A dot on the icon: something on this page wants attention (an app update). */
  dot: boolean;
  /** The Dispatch count on the icon and its tooltip, or null when no conversation works or waits. */
  dispatchBadge: DispatchBadge | null;
}

/**
 * One page tab in the collapsed icon rail. The icon is the whole tab; its label is the tooltip (or the
 * lock reason) and the tab's accessible name. The count, or the attention dot, sits on the icon. A Dispatch
 * count is named in the tooltip too, since the rail has no room for words.
 */
export function SidebarRailItem({
  route,
  lockedReason,
  badgeCount,
  dot,
  dispatchBadge,
}: SidebarRailItemProps) {
  const marker = dispatchBadge ? (
    <CounterBadge
      count={dispatchBadge.count}
      size="tiny"
      appearance="filled"
      color={dispatchBadge.attention ? "important" : "brand"}
    />
  ) : badgeCount > 0 ? (
    <CounterBadge count={badgeCount} size="tiny" appearance="filled" color="brand" />
  ) : (
    <Badge size="tiny" shape="circular" color="brand" aria-label="Update available" />
  );
  const icon =
    badgeCount > 0 || dot || dispatchBadge ? (
      <span className="sidebar__rail-icon">
        {route.icon}
        <span className="sidebar__rail-badge">{marker}</span>
      </span>
    ) : (
      route.icon
    );
  const name = badgeCount > 0 ? `${route.title}, ${badgeCount} installed` : route.title;
  const label = dispatchBadge ? `${route.title}: ${dispatchBadge.tooltip}` : route.title;
  // A disabled tab gets no hover, so the tooltip sits on a wrapper.
  return (
    <Tooltip content={lockedReason ?? label} relationship="description" positioning="after">
      <span className="sidebar__nav-item">
        <Tab value={route.path} icon={icon} disabled={lockedReason !== null} aria-label={name} />
      </span>
    </Tooltip>
  );
}
