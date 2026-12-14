import { useEffect, useState } from "react";
import { getRuntimeVersions } from "../../../services/geniex";
import { useModelStore } from "../../../stores/modelStore";
import { GENIEX_RUNTIME_ID } from "../../../utils/runtimeSpecifics";
import {
  type RuntimeDetail,
  type VersionRead,
  versionDetails,
} from "../../../utils/runtimeVersionDetails";

/**
 * The extra lines on each runtime's row, by runtime id. The GenieX CLI carries the llama.cpp and QAIRT
 * versions, so they are read while it is installed. Other runtimes have no extra lines.
 */
export function useRuntimeDetails(): Partial<Record<string, RuntimeDetail[]>> {
  const cliInstalled = useModelStore((s) => s.cliInstalled) === true;
  const [read, setRead] = useState<VersionRead>({ status: "loading" });

  useEffect(() => {
    if (!cliInstalled) return;
    let current = true;
    setRead({ status: "loading" });
    getRuntimeVersions()
      .then((versions) => {
        if (current) setRead({ status: "done", versions });
      })
      .catch(() => {
        if (current) setRead({ status: "failed" });
      });
    return () => {
      current = false;
    };
  }, [cliInstalled]);

  if (!cliInstalled) return {};
  return { [GENIEX_RUNTIME_ID]: versionDetails(read) };
}
