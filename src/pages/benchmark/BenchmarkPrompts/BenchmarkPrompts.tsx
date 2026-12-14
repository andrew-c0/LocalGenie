import { Button } from "@fluentui/react-components";
import { AddRegular, DeleteRegular, EditRegular } from "@fluentui/react-icons";
import { useState } from "react";
import { useMatch, useNavigate, useParams } from "react-router-dom";
import { BenchmarkList } from "../../../components/benchmark/BenchmarkList/BenchmarkList";
import { DeleteBenchmarkDialog } from "../../../components/benchmark/DeleteBenchmarkDialog/DeleteBenchmarkDialog";
import { PromptForm } from "../../../components/benchmark/PromptForm/PromptForm";
import { Flex } from "../../../components/ui/Flex/Flex";
import { PageHeader } from "../../../components/ui/PageHeader/PageHeader";
import { StateBlock } from "../../../components/ui/StateBlock/StateBlock";
import { routeById } from "../../../navigation/routeUtils";
import { useBreadcrumbLabel } from "../../../navigation/useBreadcrumbLabel";
import type { BenchmarkPrompt } from "../../../types";
import { promptDetail } from "../../../utils/benchmarkDetails";
import { useBenchmarkPrompts } from "./useBenchmarkPrompts";

const LIST_PATH = "/benchmarks/prompts";
const NEW_PROMPT_PATH = "/benchmarks/prompts/new";

/**
 * Prompt Library: saved prompts as full-width rows with their keywords and files. `New prompt` and a row's
 * Edit open the prompt form in a drawer over this list: `/benchmarks/prompts/new` for a new prompt,
 * `/benchmarks/prompts/:promptId` for a saved one. Closing the drawer or saving goes back to the list.
 * Delete is in a row's menu.
 */
export default function BenchmarkPrompts() {
  const navigate = useNavigate();
  const { promptId } = useParams();
  const isNew = useMatch(NEW_PROMPT_PATH) !== null;
  const { prompts, error, reload, upsert, remove } = useBenchmarkPrompts();
  const [deleting, setDeleting] = useState<BenchmarkPrompt | null>(null);
  const route = routeById("benchmarks-prompts");

  const editing = promptId === undefined ? null : (prompts?.find((p) => p.id === promptId) ?? null);
  const missing = promptId !== undefined && prompts !== null && editing === null;
  useBreadcrumbLabel(editing?.name ?? null);

  const openPrompt = (prompt: BenchmarkPrompt) =>
    navigate(`${LIST_PATH}/${encodeURIComponent(prompt.id)}`);

  const closeForm = () => navigate(LIST_PATH);

  const handleSaved = (saved: BenchmarkPrompt) => {
    upsert(saved);
    navigate(LIST_PATH);
  };

  return (
    <Flex direction="column" gap="m">
      <PageHeader
        title={route?.title}
        subtitle={route?.description}
        actions={
          <Button
            appearance="primary"
            icon={<AddRegular />}
            onClick={() => navigate(NEW_PROMPT_PATH)}
          >
            New prompt
          </Button>
        }
      />
      {missing && (
        <StateBlock message="This prompt is not in the library. It may have been deleted." />
      )}
      <BenchmarkList
        items={prompts}
        error={error}
        emptyMessage="No prompts yet. Create one to use it in a test run."
        detailOf={promptDetail}
        onOpen={openPrompt}
        actionsOf={(prompt) => [
          { label: "Edit", icon: <EditRegular />, onClick: () => openPrompt(prompt) },
          {
            label: "Delete",
            icon: <DeleteRegular />,
            danger: true,
            onClick: () => setDeleting(prompt),
          },
        ]}
        onRetry={() => void reload()}
      />

      {isNew && (
        <PromptForm
          key="new"
          title="New prompt"
          initial={null}
          onSaved={handleSaved}
          onClose={closeForm}
        />
      )}
      {editing && (
        <PromptForm
          key={editing.id}
          title="Edit prompt"
          initial={editing}
          onSaved={handleSaved}
          onClose={closeForm}
        />
      )}

      {deleting && (
        <DeleteBenchmarkDialog
          kind="prompt"
          name={deleting.name}
          onConfirm={() => {
            void remove(deleting);
            setDeleting(null);
          }}
          onCancel={() => setDeleting(null)}
        />
      )}
    </Flex>
  );
}
