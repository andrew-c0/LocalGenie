import { useCallback, useState } from "react";
import { pickAttachment, readAttachment } from "../services/attachments";
import { useModelStore } from "../stores/modelStore";
import { useToolStore } from "../stores/toolStore";
import type { AttachmentKind } from "../types";
import {
  ATTACHMENT_KINDS,
  attachmentGate,
  MAX_ATTACHMENTS_PER_MESSAGE,
  type PendingAttachment,
  sendRefusals,
} from "../utils/attachments";
import { type ConversationScope, readableKindsFor } from "../utils/fileTools";
import { toast } from "../utils/toast";
import { useActiveModelEntries } from "./useActiveModelEntries";

/** The files a message is composed with: the picked files, the attach menu's kinds, and why the files cannot go. */
export interface FileInput {
  /** Files picked for the next message. Sent with it, then cleared. */
  pending: PendingAttachment[];
  /** The kinds the attach menu offers: the ones the model takes now, and the ones a reader tool reads. */
  attachKinds: AttachmentKind[];
  /** Why the picked files cannot go with the model now, or null when they all can. */
  refusal: string | null;
  /** Picks a file of one kind and reads it into the pending files. */
  attach: (kind: AttachmentKind) => Promise<void>;
  removePending: (id: string) => void;
  clearPending: () => void;
}

/**
 * The file input of a message field, in a chat or a Dispatch conversation. What it offers follows the active model's
 * scan results and the conversation's tool states: `switchedOff` lists the tools switched off in the conversation.
 */
export function useFileInput(scope: ConversationScope, switchedOff: readonly string[]): FileInput {
  const [pending, setPending] = useState<PendingAttachment[]>([]);
  const modelId = useModelStore((s) => s.activeModelId);
  const entries = useActiveModelEntries(modelId);
  const states = useToolStore((s) => s.states);
  const dispatchStates = useToolStore((s) => s.dispatchStates);

  const readable = readableKindsFor(scope, { states, dispatchStates }, switchedOff);
  const attachKinds = ATTACHMENT_KINDS.filter(
    (kind) => attachmentGate(kind, entries, readable).allowed,
  );
  const reasons = sendRefusals(pending, entries, readable);
  const refusal = reasons.length > 0 ? reasons.join(" ") : null;

  const attach = useCallback(
    async (kind: AttachmentKind) => {
      if (pending.length >= MAX_ATTACHMENTS_PER_MESSAGE) {
        toast.info(
          "Attachment limit",
          `A message takes up to ${MAX_ATTACHMENTS_PER_MESSAGE} files. Remove one to add another.`,
        );
        return;
      }
      try {
        const path = await pickAttachment(kind);
        if (!path) return;
        const file = await readAttachment(path);
        setPending((files) => [...files, { ...file, id: crypto.randomUUID() }]);
      } catch (err) {
        toast.error("Attachment failed", String(err));
      }
    },
    [pending.length],
  );

  const removePending = useCallback((id: string) => {
    setPending((files) => files.filter((file) => file.id !== id));
  }, []);

  const clearPending = useCallback(() => setPending([]), []);

  return { pending, attachKinds, refusal, attach, removePending, clearPending };
}
