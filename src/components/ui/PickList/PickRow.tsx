import { Checkbox, Tooltip } from "@fluentui/react-components";
import {
  DocumentSearchRegular,
  EditRegular,
  GlobeRegular,
  PlugConnectedRegular,
  ShieldQuestionRegular,
} from "@fluentui/react-icons";
import type { ReactElement } from "react";
import type { PickItem, PickMarkKind } from "../../../utils/pickList";
import "./PickRow.css";

/** The glyph of each mark. Its tooltip says what it means, so the glyph never stands for itself alone. */
const MARK_ICONS: Record<PickMarkKind, ReactElement> = {
  approval: <ShieldQuestionRegular />,
  write: <EditRegular />,
  network: <GlobeRegular />,
  external: <PlugConnectedRegular />,
  private: <DocumentSearchRegular />,
};

interface PickRowProps {
  pick: PickItem;
  /** The checkbox cannot change: the pick is unavailable, or the list is at its limit and it is not picked. */
  disabled: boolean;
  onToggle: (id: string, checked: boolean) => void;
}

/**
 * One row of a pick list: a checkbox, the name, one line under it (the description, or the reason when the pick is
 * unavailable), and the glyphs of its marks at the end. A long line is cut, with the full text as its tooltip.
 */
export function PickRow({ pick, disabled, onToggle }: PickRowProps) {
  const detail = pick.available ? pick.description : pick.reason;
  return (
    <div className="pick-row">
      <Checkbox
        className="pick-row__check"
        checked={pick.checked}
        disabled={disabled}
        onChange={(_, data) => onToggle(pick.id, data.checked === true)}
        label={
          <span className="pick-row__text">
            <span className="pick-row__name">{pick.name}</span>
            {detail && (
              <span className="pick-row__detail" title={detail}>
                {detail}
              </span>
            )}
          </span>
        }
      />
      {pick.marks.length > 0 && (
        <span className="pick-row__marks">
          {pick.marks.map((mark) => (
            <Tooltip key={mark.kind} content={mark.text} relationship="description" withArrow>
              <button type="button" className="pick-row__mark" aria-label={mark.text}>
                {MARK_ICONS[mark.kind]}
              </button>
            </Tooltip>
          ))}
        </span>
      )}
    </div>
  );
}
