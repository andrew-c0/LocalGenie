import { Tooltip } from "@fluentui/react-components";
import { CalendarCancelRegular } from "@fluentui/react-icons";
import { DELETED_SCHEDULE_NOTE } from "../../../utils/dispatchTabs";

/**
 * The mark on a scheduled conversation whose schedule was deleted. Its tooltip and label say the conversation will not
 * be updated again. It is not focusable (the row's meta line says "Schedule deleted" as text, for keyboard users), and
 * it sits beside the row's open button, never inside it.
 */
export function DeletedScheduleMark() {
  return (
    <Tooltip content={DELETED_SCHEDULE_NOTE} relationship="label">
      <span role="img" aria-label={DELETED_SCHEDULE_NOTE}>
        <CalendarCancelRegular />
      </span>
    </Tooltip>
  );
}
