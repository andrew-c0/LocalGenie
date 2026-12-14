import { Input, Textarea } from "@fluentui/react-components";
import { useEffect, useRef, useState } from "react";

interface DraftTextFieldProps {
  /** The saved text. Shown while nothing is being edited. */
  value: string;
  /** Saves the edited text. Called on blur, and when the field leaves the page with an edit still in it. */
  onCommit: (text: string) => void;
  /** A text area rather than a single line. */
  multiline?: boolean;
  placeholder?: string;
  /** The accessible name of the field. */
  ariaLabel: string;
  /** Greys the field out. An edit already typed is kept and saved on blur. */
  disabled?: boolean;
  /** Sizing for the field, from the page that places it. */
  className?: string;
}

/**
 * A text field that saves its edit when it loses focus, not with each key press. While the user types, the field
 * shows the draft; once the edit is saved, it shows the saved text again.
 */
export function DraftTextField({
  value,
  onCommit,
  multiline = false,
  placeholder,
  ariaLabel,
  disabled = false,
  className,
}: DraftTextFieldProps) {
  const [draft, setDraft] = useState<string | null>(null);
  // The latest draft and commit, read when the field unmounts with an edit still in it.
  const draftRef = useRef<string | null>(null);
  const commitRef = useRef(onCommit);
  useEffect(() => {
    commitRef.current = onCommit;
  });
  useEffect(
    () => () => {
      const pending = draftRef.current;
      if (pending !== null) commitRef.current(pending);
    },
    [],
  );

  const text = draft ?? value;

  const handleChange = (next: string) => {
    draftRef.current = next;
    setDraft(next);
  };

  const handleBlur = () => {
    const pending = draftRef.current;
    if (pending === null) return;
    draftRef.current = null;
    setDraft(null);
    onCommit(pending);
  };

  if (multiline) {
    return (
      <Textarea
        className={className}
        disabled={disabled}
        aria-label={ariaLabel}
        placeholder={placeholder}
        value={text}
        onChange={(_, data) => handleChange(data.value)}
        onBlur={handleBlur}
      />
    );
  }
  return (
    <Input
      className={className}
      disabled={disabled}
      aria-label={ariaLabel}
      placeholder={placeholder}
      value={text}
      onChange={(_, data) => handleChange(data.value)}
      onBlur={handleBlur}
    />
  );
}
