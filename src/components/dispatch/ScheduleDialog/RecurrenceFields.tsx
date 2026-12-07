import { Field, Input, SpinButton, ToggleButton } from "@fluentui/react-components";
import type {
  IntervalUnit,
  RecurrenceKind,
  ScheduleDraft,
} from "../../../utils/dispatchScheduleForm";
import { intervalRangeOf, intervalRangeText } from "../../../utils/dispatchScheduleForm";
import { spinNumber } from "../../../utils/spinValue";
import { Flex } from "../../ui/Flex/Flex";
import { LabelledGroup } from "../../ui/LabelledGroup/LabelledGroup";
import { OptionDropdown } from "../../ui/OptionDropdown/OptionDropdown";

interface RecurrenceFieldsProps {
  draft: ScheduleDraft;
  onChange: (patch: Partial<ScheduleDraft>) => void;
  /** The problem with the recurrence, or null. */
  error: string | null;
}

const KIND_OPTIONS: { value: RecurrenceKind; label: string; description: string }[] = [
  { value: "daily", label: "Every day", description: "At one time each day" },
  { value: "weekly", label: "On chosen days", description: "At one time on the days you pick" },
  {
    value: "interval",
    label: "Every few minutes or hours",
    description: "Counted from when it is saved",
  },
];

const UNIT_OPTIONS: { value: IntervalUnit; label: string }[] = [
  { value: "minutes", label: "minutes" },
  { value: "hours", label: "hours" },
];

/** Sunday first, as the weekday numbers count. */
const WEEKDAYS = [
  { day: 0, label: "Sun" },
  { day: 1, label: "Mon" },
  { day: 2, label: "Tue" },
  { day: 3, label: "Wed" },
  { day: 4, label: "Thu" },
  { day: 5, label: "Fri" },
  { day: 6, label: "Sat" },
];

/**
 * The recurrence part of the schedule form: how it repeats, the time for a daily or weekly schedule, the weekdays of a
 * weekly one, and the number and unit of an interval. An interval's problem is shown under its number.
 */
export function RecurrenceFields({ draft, onChange, error }: RecurrenceFieldsProps) {
  const isInterval = draft.kind === "interval";
  const range = intervalRangeOf(draft.everyUnit);

  const toggleDay = (day: number) => {
    const days = draft.days.includes(day)
      ? draft.days.filter((item) => item !== day)
      : [...draft.days, day];
    onChange({ days });
  };

  return (
    <Flex direction="column" gap="s">
      <Field
        label="Repeats"
        validationMessage={isInterval ? null : error}
        validationState={!isInterval && error ? "error" : "none"}
      >
        <OptionDropdown
          ariaLabel="Repeats"
          fullWidth
          options={KIND_OPTIONS}
          value={draft.kind}
          onChange={(kind) => onChange({ kind })}
        />
      </Field>

      {draft.kind !== "interval" && (
        <Field label="Time">
          <Input
            type="time"
            value={draft.time}
            onChange={(_, data) => onChange({ time: data.value })}
          />
        </Field>
      )}

      {draft.kind === "weekly" && (
        <LabelledGroup label="Days of the week">
          <Flex gap="xs" wrap>
            {WEEKDAYS.map(({ day, label }) => (
              <ToggleButton
                key={day}
                size="small"
                checked={draft.days.includes(day)}
                onClick={() => toggleDay(day)}
              >
                {label}
              </ToggleButton>
            ))}
          </Flex>
        </LabelledGroup>
      )}

      {isInterval && (
        <Flex gap="s" align="end">
          <Field
            label="Every"
            hint={intervalRangeText(draft.everyUnit)}
            validationMessage={error}
            validationState={error ? "error" : "none"}
          >
            {/*
              Typed values are not clamped here: clamping each keystroke would stop "10" being typed (the "1" would
              become the minimum). The arrows keep to the range through min and max; a typed value outside it is
              refused by the recurrence check and shown above.
            */}
            <SpinButton
              min={range.min}
              max={range.max}
              value={draft.everyValue}
              onChange={(_, data) => {
                const next = spinNumber(data);
                if (next !== null) onChange({ everyValue: next });
              }}
            />
          </Field>
          <Field label="Unit">
            <OptionDropdown
              ariaLabel="Interval unit"
              options={UNIT_OPTIONS}
              value={draft.everyUnit}
              onChange={(everyUnit) => onChange({ everyUnit })}
            />
          </Field>
        </Flex>
      )}
    </Flex>
  );
}
