import {
  Button,
  DrawerBody,
  DrawerFooter,
  DrawerHeader,
  DrawerHeaderTitle,
  OverlayDrawer,
} from "@fluentui/react-components";
import { DismissRegular } from "@fluentui/react-icons";
import type { ReactNode } from "react";
import { useState } from "react";
import { ConfirmDialog } from "../ConfirmDialog/ConfirmDialog";
import { Flex } from "../Flex/Flex";

interface FormDrawerProps {
  title: string;
  /** True when the form holds changes that closing would lose. Closing then asks first. */
  dirty: boolean;
  submitLabel: string;
  /** True while the form is being saved: the buttons are disabled and the drawer stays open. */
  submitting?: boolean;
  /** False while the form cannot be saved yet (a field has a problem): the submit button is disabled. */
  canSubmit?: boolean;
  onSubmit: () => void;
  onClose: () => void;
  /** The fields, one per row. */
  children: ReactNode;
}

/**
 * The drawer on the right for creating or editing a record. The caller renders it only while it should be shown.
 * Closing it (Escape, the close button, Cancel or a click outside) asks first when there are unsaved changes.
 */
export function FormDrawer({
  title,
  dirty,
  submitLabel,
  submitting = false,
  canSubmit = true,
  onSubmit,
  onClose,
  children,
}: FormDrawerProps) {
  const [confirmingDiscard, setConfirmingDiscard] = useState(false);

  const requestClose = () => {
    if (submitting) return;
    if (dirty) {
      setConfirmingDiscard(true);
    } else {
      onClose();
    }
  };

  return (
    <>
      <OverlayDrawer
        open
        position="end"
        size="medium"
        onOpenChange={(_, data) => {
          if (!data.open) requestClose();
        }}
      >
        <DrawerHeader>
          <DrawerHeaderTitle
            action={
              <Button
                appearance="subtle"
                icon={<DismissRegular />}
                aria-label="Close"
                onClick={requestClose}
              />
            }
          >
            {title}
          </DrawerHeaderTitle>
        </DrawerHeader>
        <DrawerBody>
          <Flex direction="column" gap="m">
            {children}
          </Flex>
        </DrawerBody>
        <DrawerFooter>
          <Button appearance="primary" disabled={submitting || !canSubmit} onClick={onSubmit}>
            {submitLabel}
          </Button>
          <Button appearance="secondary" disabled={submitting} onClick={requestClose}>
            Cancel
          </Button>
        </DrawerFooter>
      </OverlayDrawer>

      {confirmingDiscard && (
        <ConfirmDialog
          title="Discard changes?"
          message="What you changed here is not saved and will be lost."
          confirmLabel="Discard"
          cancelLabel="Keep editing"
          onConfirm={() => {
            setConfirmingDiscard(false);
            onClose();
          }}
          onCancel={() => setConfirmingDiscard(false)}
        />
      )}
    </>
  );
}
