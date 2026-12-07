import { Button, Switch } from "@fluentui/react-components";
import { useState } from "react";
import { useDispatchMemoryStore } from "../../../stores/dispatchMemoryStore";
import type { DispatchMemory } from "../../../types";
import {
  activeEntriesOf,
  MEMORY_ACTIVE_MAX,
  MEMORY_SUGGESTIONS_MAX,
  memoryCounterText,
  memorySaveProblem,
  suggestionsOf,
} from "../../../utils/dispatchMemory";
import { errorMessage } from "../../../utils/errorMessage";
import { toast } from "../../../utils/toast";
import { ConfirmDialog } from "../../ui/ConfirmDialog/ConfirmDialog";
import { Flex } from "../../ui/Flex/Flex";
import { LocalLoadStatus } from "../../ui/LocalLoadStatus/LocalLoadStatus";
import { SettingSection } from "../../ui/SettingSection/SettingSection";
import { BodyStrong, Meta } from "../../ui/Typography/Typography";
import { DispatchMemoryDialog } from "../DispatchMemoryDialog/DispatchMemoryDialog";
import { DispatchMemoryRow } from "../DispatchMemoryRow/DispatchMemoryRow";
import { DispatchSuggestionRow } from "../DispatchSuggestionRow/DispatchSuggestionRow";

/** What the edit dialog is open for: a new entry, or the entry or suggestion being edited. Null when it is closed. */
type MemoryEditTarget = DispatchMemory | "new";

/**
 * The Dispatch memory card: the global switch, the suggestions waiting for review (Accept, Edit, Reject), the active
 * entries (Edit, Delete), the counter and Add memory. Each change is saved as soon as it is made. A conversation keeps
 * the entries it had when it started, so the help line says that edits reach only new conversations.
 */
export default function DispatchMemoryGroup() {
  const memories = useDispatchMemoryStore((s) => s.memories);
  const loaded = useDispatchMemoryStore((s) => s.loaded);
  const loadError = useDispatchMemoryStore((s) => s.loadError);
  const enabled = useDispatchMemoryStore((s) => s.enabled);
  const load = useDispatchMemoryStore((s) => s.load);
  const saveMemory = useDispatchMemoryStore((s) => s.save);
  const removeMemory = useDispatchMemoryStore((s) => s.remove);
  const setEnabled = useDispatchMemoryStore((s) => s.setEnabled);
  const [editing, setEditing] = useState<MemoryEditTarget | null>(null);
  const [deleting, setDeleting] = useState<DispatchMemory | null>(null);

  const active = activeEntriesOf(memories);
  const suggestions = suggestionsOf(memories);
  const canAdd = active.length < MEMORY_ACTIVE_MAX;

  const toggleEnabled = async (on: boolean) => {
    try {
      await setEnabled(on);
    } catch (err) {
      toast.error("Could not change Dispatch memory", errorMessage(err));
    }
  };

  const accept = async (suggestion: DispatchMemory) => {
    const problem = memorySaveProblem(memories, suggestion.content, suggestion.id);
    if (problem) {
      toast.error("Could not accept the suggestion", problem);
      return;
    }
    try {
      await saveMemory({ id: suggestion.id, content: suggestion.content });
    } catch (err) {
      toast.error("Could not accept the suggestion", errorMessage(err));
    }
  };

  const remove = async (entry: DispatchMemory) => {
    setDeleting(null);
    try {
      await removeMemory(entry.id);
    } catch (err) {
      const title =
        entry.status === "suggested"
          ? "Could not reject the suggestion"
          : "Could not delete the entry";
      toast.error(title, errorMessage(err));
    }
  };

  return (
    <SettingSection
      value="dispatch-memory"
      title="Dispatch memory"
      description="Facts about you and how you like things done, kept for Dispatch conversations."
    >
      <Flex direction="column" gap="s">
        <Switch
          label="Use memory in Dispatch"
          checked={enabled}
          onChange={(_, data) => void toggleEnabled(data.checked)}
        />
        <Meta>
          Off: no conversation uses the memory, old ones included. A conversation keeps the entries
          it had when it started, so later edits reach only conversations started after them. A
          conversation can suggest a fact; it is used only once you accept it.
        </Meta>

        <LocalLoadStatus
          loaded={loaded}
          loadError={loadError}
          onRetry={() => void load()}
          loadingText="Loading the Dispatch memory…"
          failedText="Could not load the Dispatch memory."
        />

        {loaded && suggestions.length > 0 && (
          <Flex direction="column" gap="s">
            <BodyStrong>Suggestions</BodyStrong>
            <Meta>
              {suggestions.length} of {MEMORY_SUGGESTIONS_MAX} waiting. Only accepted entries are
              used.
            </Meta>
            {suggestions.map((suggestion) => (
              <DispatchSuggestionRow
                key={suggestion.id}
                suggestion={suggestion}
                onAccept={() => void accept(suggestion)}
                onEdit={() => setEditing(suggestion)}
                onReject={() => void remove(suggestion)}
              />
            ))}
          </Flex>
        )}

        {loaded && (
          <Flex direction="column" gap="s">
            <BodyStrong>Memory</BodyStrong>
            {active.length === 0 && (
              <Meta>No memory yet. Add a fact about yourself or how you like things done.</Meta>
            )}
            {active.map((entry) => (
              <DispatchMemoryRow
                key={entry.id}
                entry={entry}
                onEdit={() => setEditing(entry)}
                onDelete={() => setDeleting(entry)}
              />
            ))}
            <Meta>{memoryCounterText(memories)}</Meta>
            <Flex direction="column" gap="xxs" align="start">
              <Button appearance="secondary" disabled={!canAdd} onClick={() => setEditing("new")}>
                Add memory
              </Button>
              {!canAdd && (
                <Meta>
                  Dispatch keeps at most {MEMORY_ACTIVE_MAX} entries. Delete one before adding
                  another.
                </Meta>
              )}
            </Flex>
          </Flex>
        )}
      </Flex>

      {editing !== null && (
        <DispatchMemoryDialog
          entry={editing === "new" ? null : editing}
          entries={memories}
          onClose={() => setEditing(null)}
        />
      )}

      {deleting && (
        <ConfirmDialog
          title="Delete memory"
          message={`Delete "${deleting.content}"? Conversations that already have it keep their copy.`}
          confirmLabel="Delete"
          onConfirm={() => void remove(deleting)}
          onCancel={() => setDeleting(null)}
        />
      )}
    </SettingSection>
  );
}
