import { useEffect, useState } from "react";
import { loadToolServerPort, saveToolServerPort } from "../../../services/playgroundToolSettings";
import { useModelStore } from "../../../stores/modelStore";
import { errorMessage } from "../../../utils/errorMessage";
import { createSerialQueue } from "../../../utils/serialQueue";
import { toast } from "../../../utils/toast";
import { TOOL_SERVER_PORT_DEFAULT, toolServerPortProblem } from "../../../utils/toolServerPort";

/** Saves of the OCR port run one after another, so the last committed port is the one stored. */
const enqueueToolPortSave = createSerialQueue();

/**
 * The OCR tool server's port as a draft over the saved port, read once. It must differ from the main server's
 * port. Blur or Enter commits it; an unusable port shows its message and is not saved.
 */
export function useToolServerPortDraft() {
  const mainPort = useModelStore((s) => s.serverPort);
  const [saved, setSaved] = useState(TOOL_SERVER_PORT_DEFAULT);
  const [draft, setDraft] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    loadToolServerPort()
      .then((port) => {
        if (active) setSaved(port);
      })
      .catch((err: unknown) => {
        if (active) toast.error("Could not read the OCR server port", errorMessage(err));
      });
    return () => {
      active = false;
    };
  }, []);

  const value = draft ?? String(saved);

  const commit = async () => {
    const port = Number(value);
    const invalid = toolServerPortProblem(port, mainPort);
    if (invalid) {
      setProblem(invalid);
      return;
    }
    setProblem(null);
    try {
      await enqueueToolPortSave(() => saveToolServerPort(port));
      setSaved(port);
    } catch (err) {
      toast.error("Could not save the OCR server port", errorMessage(err));
    }
  };

  return {
    value,
    message: problem,
    updateValue: (next: string) => {
      setDraft(next);
      setProblem(null);
    },
    commit,
  };
}
