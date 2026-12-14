import { Button } from "@fluentui/react-components";
import { AddRegular, DeleteRegular, EditRegular, PlayRegular } from "@fluentui/react-icons";
import { useState } from "react";
import { useMatch, useNavigate, useParams } from "react-router-dom";
import { BenchmarkList } from "../../../components/benchmark/BenchmarkList/BenchmarkList";
import { DeleteBenchmarkDialog } from "../../../components/benchmark/DeleteBenchmarkDialog/DeleteBenchmarkDialog";
import { SuiteForm } from "../../../components/benchmark/SuiteForm/SuiteForm";
import { ErrorBanner } from "../../../components/ui/ErrorBanner/ErrorBanner";
import { Flex } from "../../../components/ui/Flex/Flex";
import { PageHeader } from "../../../components/ui/PageHeader/PageHeader";
import { StateBlock } from "../../../components/ui/StateBlock/StateBlock";
import { routeById } from "../../../navigation/routeUtils";
import { useBreadcrumbLabel } from "../../../navigation/useBreadcrumbLabel";
import type { BenchmarkSuite } from "../../../types";
import { suiteDetail } from "../../../utils/benchmarkDetails";
import { useBenchmarkPrompts } from "../BenchmarkPrompts/useBenchmarkPrompts";
import { useBenchmarkSuites } from "./useBenchmarkSuites";

const LIST_PATH = "/benchmarks/suites";
const NEW_SUITE_PATH = "/benchmarks/suites/new";

/**
 * Test Runs: the saved suites as full-width rows. `New suite` and a row's Edit open the suite form in a drawer
 * over this list: `/benchmarks/suites/new` for a new suite, `/benchmarks/suites/:suiteId` for a saved one.
 * Closing the drawer or saving goes back to the list. A row's menu also starts a run on its run page, or deletes
 * the suite. The model and compute target are chosen when a run starts.
 */
export default function BenchmarkSuites() {
  const navigate = useNavigate();
  const { suiteId } = useParams();
  const isNew = useMatch(NEW_SUITE_PATH) !== null;
  const { suites, error, reload, upsert, remove } = useBenchmarkSuites();
  const prompts = useBenchmarkPrompts();
  const [deleting, setDeleting] = useState<BenchmarkSuite | null>(null);
  const route = routeById("benchmarks-suites");

  const editing = suiteId === undefined ? null : (suites?.find((s) => s.id === suiteId) ?? null);
  const missing = suiteId !== undefined && suites !== null && editing === null;
  useBreadcrumbLabel(editing?.name ?? null);

  const openSuite = (suite: BenchmarkSuite) =>
    navigate(`${LIST_PATH}/${encodeURIComponent(suite.id)}`);

  const closeForm = () => navigate(LIST_PATH);

  const handleSaved = (saved: BenchmarkSuite) => {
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
            onClick={() => navigate(NEW_SUITE_PATH)}
          >
            New suite
          </Button>
        }
      />
      {prompts.error && (
        <>
          <ErrorBanner message={prompts.error} />
          <Button appearance="secondary" onClick={() => void prompts.reload()}>
            Try again
          </Button>
        </>
      )}
      {missing && <StateBlock message="This suite is not in the list. It may have been deleted." />}
      <BenchmarkList
        items={suites}
        error={error}
        emptyMessage="No suites yet. Create one to describe a test run."
        detailOf={suiteDetail}
        onOpen={openSuite}
        actionsOf={(suite) => [
          { label: "Edit", icon: <EditRegular />, onClick: () => openSuite(suite) },
          {
            label: "Run",
            icon: <PlayRegular />,
            onClick: () => navigate(`/benchmarks/run/${encodeURIComponent(suite.id)}`),
          },
          {
            label: "Delete",
            icon: <DeleteRegular />,
            danger: true,
            onClick: () => setDeleting(suite),
          },
        ]}
        onRetry={() => void reload()}
      />

      {isNew && (
        <SuiteForm
          key="new"
          title="New suite"
          initial={null}
          prompts={prompts.prompts}
          onSaved={handleSaved}
          onClose={closeForm}
        />
      )}
      {editing && (
        <SuiteForm
          key={editing.id}
          title="Edit suite"
          initial={editing}
          prompts={prompts.prompts}
          onSaved={handleSaved}
          onClose={closeForm}
        />
      )}

      {deleting && (
        <DeleteBenchmarkDialog
          kind="suite"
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
