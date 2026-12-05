import { Badge, CounterBadge, Tab, Tooltip } from "@fluentui/react-components";
import type { RouteMeta } from "../../../navigation/routes";
import type { DispatchBadge } from "../../../utils/dispatchBadge";

interface SidebarNavItemProps {
  route: RouteMeta;
  /** The tooltip that explains a lock, or null when the area is open. */
  lockedReason: string | null;
  /** Count shown after the title (the installed models). 0 shows no badge. */
  badgeCount: number;
  /** A small dot after the title: something on this page wants attention (an app update). */
  dot: boolean;
  /** The Dispatch count and its tooltip, or null when no conversation works or waits. */
  dispatchBadge: DispatchBadge | null;
}

/** One page tab in the expanded sidebar: the icon, the title, the count, the Dispatch count and the attention dot. */
export function SidebarNavItem({
  route,
  lockedReason,
  badgeCount,
  dot,
  dispatchBadge,
}: SidebarNavItemProps) {
  const tab = (
    <Tab value={route.path} icon={route.icon} disabled={lockedReason !== null}>
      {route.title}{" "}
      {badgeCount > 0 && (
        <CounterBadge count={badgeCount} size="small" appearance="filled" color="brand" />
      )}
      {dispatchBadge && (
        <Tooltip content={dispatchBadge.tooltip} relationship="description" positioning="after">
          <CounterBadge
            count={dispatchBadge.count}
            size="small"
            appearance="filled"
            color={dispatchBadge.attention ? "important" : "brand"}
          />
        </Tooltip>
      )}
      {dot && <Badge size="tiny" shape="circular" color="brand" aria-label="Update available" />}
    </Tab>
  );
  // A disabled button gets no hover events, so the tooltip sits on a wrapper around it.
  if (!lockedReason) return tab;
  return (
    <Tooltip content={lockedReason} relationship="description" positioning="after">
      <span className="sidebar__nav-item">{tab}</span>
    </Tooltip>
  );
}
