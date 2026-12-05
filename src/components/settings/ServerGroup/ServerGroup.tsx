import { Button, Field, Input, SpinButton, Spinner } from "@fluentui/react-components";
import { SaveRegular } from "@fluentui/react-icons";
import { useState } from "react";
import * as db from "../../../services/database";
import * as geniex from "../../../services/geniex";
import { saveToolServerPort } from "../../../services/playgroundToolSettings";
import { useModelStore } from "../../../stores/modelStore";
import type { ServerSettings } from "../../../types";
import { errorMessage } from "../../../utils/errorMessage";
import {
  keepaliveProblem,
  originsProblem,
  PORT_VALID_RANGE,
  portProblem,
} from "../../../utils/serverSettings";
import { spinNumber } from "../../../utils/spinValue";
import { toast } from "../../../utils/toast";
import { TOOL_SERVER_PORT_HELP, TOOL_SERVER_PORT_LABEL } from "../../../utils/toolServerPort";
import { SettingGroup } from "../../ui/SettingGroup/SettingGroup";
import { SettingRow } from "../../ui/SettingRow/SettingRow";
import { useServerPort } from "./useServerPort";
import { useServerRuntime } from "./useServerRuntime";
import { useToolServerPort } from "./useToolServerPort";
import "./ServerGroup.css";

/**
 * The GenieX server's settings in one group: the port, the allowed CORS origins and the keepalive
 * timeout. One Save writes whatever changed. A taken port blocks the save.
 */
export default function ServerGroup() {
  const port = useServerPort();
  const toolPort = useToolServerPort(port.parsed);
  const runtime = useServerRuntime();
  const setServerPort = useModelStore((s) => s.setServerPort);
  const setServerStatus = useModelStore((s) => s.setServerStatus);
  const [saving, setSaving] = useState(false);

  const dirty = port.changed || toolPort.changed || runtime.dirty;
  const canSave = dirty && !saving && !port.blocked && !toolPort.blocked;

  const handleSave = async () => {
    const portError = portProblem(port.value);
    const errors = {
      origins: originsProblem(runtime.draft.origins),
      keepalive: keepaliveProblem(runtime.draft.keepalive),
    };
    port.setError(portError);
    runtime.setErrors(errors);
    if (portError || errors.origins || errors.keepalive || port.blocked || toolPort.blocked) return;

    const next: ServerSettings = {
      origins: runtime.draft.origins.trim(),
      keepalive: runtime.draft.keepalive,
    };
    setSaving(true);
    try {
      if (port.changed) {
        await db.setPreference("server_port", port.parsed, "number");
        setServerPort(port.parsed);
      }
      if (toolPort.changed) {
        await saveToolServerPort(toolPort.parsed);
        toolPort.markSaved(toolPort.parsed);
      }
      if (runtime.dirty) {
        await db.saveServerSettings(next);
        runtime.markSaved(next);
      }
      toast.success("Server settings saved");
    } catch (err) {
      toast.error("Could not save server settings", errorMessage(err));
    }

    try {
      setServerStatus(await geniex.getServerStatus(port.parsed));
    } catch {
      // server may not be running on the new port
    }
    setSaving(false);
  };

  return (
    <SettingGroup
      title="Server"
      description="Applied when the server starts. Changes restart it on the next model load."
      footer={
        <Button
          appearance="primary"
          icon={saving ? <Spinner size="tiny" /> : <SaveRegular />}
          onClick={handleSave}
          disabled={!canSave}
        >
          {saving ? "Saving…" : "Save"}
        </Button>
      }
    >
      <SettingRow
        label="Port"
        help={`The local port the GenieX server listens on, at 127.0.0.1. Must be ${PORT_VALID_RANGE.min}–${PORT_VALID_RANGE.max}.`}
      >
        <Field
          validationState={port.message ? "error" : "none"}
          validationMessage={port.message ?? undefined}
          hint={port.changed && port.checking ? "Checking port…" : undefined}
        >
          <Input
            type="number"
            value={port.value}
            min={PORT_VALID_RANGE.min}
            max={PORT_VALID_RANGE.max}
            onChange={(_, data) => port.updateValue(data.value)}
          />
        </Field>
      </SettingRow>

      <SettingRow label={TOOL_SERVER_PORT_LABEL} help={TOOL_SERVER_PORT_HELP}>
        <Field
          validationState={toolPort.problem ? "error" : "none"}
          validationMessage={toolPort.problem ?? undefined}
        >
          <Input
            type="number"
            value={toolPort.value}
            min={PORT_VALID_RANGE.min}
            max={PORT_VALID_RANGE.max}
            onChange={(_, data) => toolPort.updateValue(data.value)}
          />
        </Field>
      </SettingRow>

      <SettingRow
        label="Allowed origins"
        help="Web origins allowed to call the server (CORS). * allows any origin."
        block
      >
        <Field
          validationState={runtime.errors.origins ? "error" : "none"}
          validationMessage={runtime.errors.origins ?? undefined}
        >
          {/* Fluent sizes a text input to its content; this one fills the row, as the other block controls do. */}
          <Input
            className="server-group__wide-input"
            value={runtime.draft.origins}
            onChange={(_, data) => runtime.updateDraft({ origins: data.value })}
          />
        </Field>
      </SettingRow>

      <SettingRow
        label="Keepalive (seconds)"
        help="Seconds the server keeps running without requests before it shuts down. 0 disables the timeout."
      >
        <Field
          validationState={runtime.errors.keepalive ? "error" : "none"}
          validationMessage={runtime.errors.keepalive ?? undefined}
        >
          <SpinButton
            value={runtime.draft.keepalive}
            min={0}
            max={86400}
            step={30}
            onChange={(_, data) => {
              const keepalive = spinNumber(data, 0, 86400);
              if (keepalive != null) runtime.updateDraft({ keepalive });
            }}
          />
        </Field>
      </SettingRow>
    </SettingGroup>
  );
}
