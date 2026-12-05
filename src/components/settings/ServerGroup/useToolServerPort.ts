import { useEffect, useState } from "react";
import { loadToolServerPort } from "../../../services/playgroundToolSettings";
import { errorMessage } from "../../../utils/errorMessage";
import { toast } from "../../../utils/toast";
import { TOOL_SERVER_PORT_DEFAULT, toolServerPortProblem } from "../../../utils/toolServerPort";

/**
 * The OCR tool server's port as an editable draft, read from the saved setting once. Its problem is checked against the
 * main server's port (the draft one, while that is being edited), so a clash shows under this field at once.
 */
export function useToolServerPort(mainPort: number) {
  const [saved, setSaved] = useState(TOOL_SERVER_PORT_DEFAULT);
  const [value, setValue] = useState(String(TOOL_SERVER_PORT_DEFAULT));

  useEffect(() => {
    let active = true;
    loadToolServerPort()
      .then((port) => {
        if (!active) return;
        setSaved(port);
        setValue(String(port));
      })
      .catch((err: unknown) => {
        if (active) toast.error("Could not read the OCR server port", errorMessage(err));
      });
    return () => {
      active = false;
    };
  }, []);

  const parsed = Number(value);
  const changed = parsed !== saved;
  const problem = toolServerPortProblem(parsed, mainPort);

  return {
    value,
    parsed,
    changed,
    /** Why the port cannot be saved, or null. */
    problem,
    /** The port cannot be saved as it is. */
    blocked: problem !== null,
    updateValue: setValue,
    markSaved: setSaved,
  };
}
