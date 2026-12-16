import type { ReactNode } from "react";
import { Flex } from "../../../../ui/Flex/Flex";
import { HelpLabel } from "../../../../ui/HelpLabel/HelpLabel";
import {
  SegmentedControl,
  type SegmentedOption,
} from "../../../../ui/SegmentedControl/SegmentedControl";
import { Body, Meta } from "../../../../ui/Typography/Typography";

interface RunOnRowProps<T extends string> {
  /** The row's label at the left, such as "Run on" or "Language model". */
  label: string;
  /** Plain-language explanation shown from an info icon beside the label. */
  help?: string | null;
  /** The accessible name of the options. Defaults to the label. */
  ariaLabel?: string;
  options: readonly SegmentedOption<T>[];
  value: T;
  onChange: (value: T) => void;
  /** The whole group is locked, for example while a load runs. */
  disabled?: boolean;
  /** The line under the options, right-aligned. */
  hint?: string | null;
  /** A small control on the label's line at the right, such as a device refresh. */
  action?: ReactNode;
}

/**
 * A "where it runs" row of the model popovers: the label at the left and the options as one segmented
 * control at the right, with the hint right-aligned below. The chat selector and the Playground selector
 * both use it, so the rows look the same. The label wraps above the options when they do not fit beside it.
 * With an action, the label line holds the label and the action at its right end, the options sit on the
 * line below, and the hint stays under the options.
 */
export function RunOnRow<T extends string>({
  label,
  help,
  ariaLabel,
  options,
  value,
  onChange,
  disabled,
  hint,
  action,
}: RunOnRowProps<T>) {
  const labelNode = help ? <HelpLabel label={label} help={help} /> : <Body>{label}</Body>;
  const control = (
    <SegmentedControl
      options={options}
      value={value}
      onChange={onChange}
      disabled={disabled}
      aria-label={ariaLabel ?? label}
    />
  );

  return (
    <Flex direction="column" gap="xxs" align="stretch">
      {action ? (
        <>
          <Flex align="center" justify="between" gap="s">
            {labelNode}
            {action}
          </Flex>
          <Flex justify="end">{control}</Flex>
        </>
      ) : (
        <Flex align="center" justify="between" gap="s" wrap>
          {labelNode}
          {control}
        </Flex>
      )}
      {hint && (
        <Flex justify="end" align="center">
          <Meta>{hint}</Meta>
        </Flex>
      )}
    </Flex>
  );
}
