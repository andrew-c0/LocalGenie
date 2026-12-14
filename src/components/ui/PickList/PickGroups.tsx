import type { PickGroup, PickItem } from "../../../utils/pickList";
import { Meta } from "../Typography/Typography";
import { PickRow } from "./PickRow";

interface PickGroupsProps {
  groups: PickGroup[];
  /** The list has reached its limit: the picks that are not on cannot be turned on. */
  atLimit: boolean;
  onToggle: (id: PickItem["id"], checked: boolean) => void;
}

/** The groups of a pick list, each under its heading. A group with no heading starts with its rows. */
export function PickGroups({ groups, atLimit, onToggle }: PickGroupsProps) {
  return (
    <div className="pick-list__groups">
      {groups.map((group) => (
        <div key={group.title ?? "all"} className="pick-list__group">
          {group.title && <Meta className="pick-list__heading">{group.title}</Meta>}
          {group.items.map((pick) => (
            <PickRow
              key={pick.id}
              pick={pick}
              disabled={!pick.available || (atLimit && !pick.checked)}
              onToggle={onToggle}
            />
          ))}
        </div>
      ))}
    </div>
  );
}
