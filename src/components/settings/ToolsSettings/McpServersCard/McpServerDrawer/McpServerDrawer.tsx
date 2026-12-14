import { Button, Field, Input, Radio, RadioGroup, Spinner } from "@fluentui/react-components";
import { useState } from "react";
import { useMcpStore } from "../../../../../stores/mcpStore";
import type { McpServerConfig } from "../../../../../types";
import { errorMessage } from "../../../../../utils/errorMessage";
import { mcpDraftChanged } from "../../../../../utils/formDirty";
import {
  configFromDraft,
  hasDraftErrors,
  type McpDraftErrors,
  PLAIN_TEXT_NOTE,
  validateDraft,
} from "../../../../../utils/mcpServers";
import { ErrorBanner } from "../../../../ui/ErrorBanner/ErrorBanner";
import { Flex } from "../../../../ui/Flex/Flex";
import { FormDrawer } from "../../../../ui/FormDrawer/FormDrawer";
import { Meta } from "../../../../ui/Typography/Typography";
import { McpHttpFields } from "./McpHttpFields";
import { McpStdioFields } from "./McpStdioFields";
import { McpTestPanel } from "./McpTestPanel/McpTestPanel";
import "./McpServerDrawer.css";
import { useMcpDraft } from "./useMcpDraft";
import { useMcpServerTest } from "./useMcpServerTest";

interface McpServerDrawerProps {
  /** The server being edited, or null for a new one. */
  config: McpServerConfig | null;
  onClose: () => void;
}

/**
 * The drawer to add or edit an MCP server, one field per row. The problems of the form show after the first Save. A
 * save that the backend refuses keeps the drawer open with its reason. Test connects with the form's values and shows
 * the tools, without saving. Nothing starts until the server is saved.
 */
export function McpServerDrawer({ config, onClose }: McpServerDrawerProps) {
  const form = useMcpDraft(config);
  const save = useMcpStore((s) => s.save);
  const test = useMcpServerTest(form.draft, config);
  const [submitted, setSubmitted] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  const { draft, setField, setTransport } = form;
  const errors = validateDraft(draft);
  const shownErrors: McpDraftErrors = submitted ? errors : {};
  const invalid = hasDraftErrors(errors);

  const handleSave = async () => {
    setSubmitted(true);
    if (invalid) return;
    setSaving(true);
    setSaveError(null);
    try {
      await save(configFromDraft(draft, config));
      onClose();
    } catch (err) {
      setSaveError(errorMessage(err));
      setSaving(false);
    }
  };

  return (
    <FormDrawer
      title={config ? "Edit MCP server" : "Add MCP server"}
      dirty={mcpDraftChanged(form.initial, draft)}
      submitLabel={saving ? "Saving..." : "Save"}
      submitting={saving}
      onSubmit={() => void handleSave()}
      onClose={onClose}
    >
      <Flex direction="column" gap="m" className="mcp-drawer">
        {saveError && <ErrorBanner message={saveError} />}
        <Field
          label="Name"
          required
          validationState={shownErrors.name ? "error" : "none"}
          validationMessage={shownErrors.name}
        >
          <Input value={draft.name} onChange={(_, data) => setField("name", data.value)} />
        </Field>

        <Field label="Transport">
          <RadioGroup
            layout="horizontal"
            value={draft.transport}
            onChange={(_, data) => setTransport(data.value === "http" ? "http" : "stdio")}
          >
            <Radio value="stdio" label="Program on this computer (stdio)" />
            <Radio value="http" label="Web address (HTTP)" />
          </RadioGroup>
        </Field>

        {draft.transport === "stdio" ? (
          <McpStdioFields form={form} errors={shownErrors} />
        ) : (
          <McpHttpFields form={form} errors={shownErrors} />
        )}

        <Meta>{PLAIN_TEXT_NOTE}</Meta>
      </Flex>

      <Flex direction="column" gap="s">
        <Flex align="center" gap="s">
          <Button
            appearance="secondary"
            icon={test.testing ? <Spinner size="tiny" /> : undefined}
            disabled={saving || test.testing || invalid}
            onClick={() => void test.runTest()}
          >
            {test.testing ? "Testing..." : "Test"}
          </Button>
          {test.testing && <Meta>Connecting to the server...</Meta>}
        </Flex>
        {test.result && <McpTestPanel result={test.result} />}
      </Flex>
    </FormDrawer>
  );
}
