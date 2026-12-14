import { Field, Input } from "@fluentui/react-components";
import { useState } from "react";
import { FormDrawer } from "../FormDrawer/FormDrawer";

interface RenameDrawerProps {
  title: string;
  /** The name shown when the drawer opens. */
  initialValue: string;
  maxLength?: number;
  onSave: (value: string) => void;
  onCancel: () => void;
}

/**
 * Drawer with one name field. Saving an unchanged name just closes it, and an empty one is refused. Closing with an
 * edited name asks first. Rendered by the caller only while it should be shown.
 */
export function RenameDrawer({
  title,
  initialValue,
  maxLength = 120,
  onSave,
  onCancel,
}: RenameDrawerProps) {
  const [value, setValue] = useState(initialValue);
  const trimmed = value.trim();

  const submit = () => {
    if (trimmed === "") return;
    if (trimmed === initialValue) onCancel();
    else onSave(trimmed);
  };

  return (
    <FormDrawer
      title={title}
      dirty={value !== initialValue}
      submitLabel="Save"
      onSubmit={submit}
      onClose={onCancel}
    >
      <Field label="Name" validationMessage={trimmed === "" ? "Enter a name." : undefined}>
        <Input
          autoFocus
          value={value}
          maxLength={maxLength}
          onChange={(_, data) => setValue(data.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter") submit();
          }}
        />
      </Field>
    </FormDrawer>
  );
}
