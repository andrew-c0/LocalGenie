import { ArrowDownloadRegular, ArrowUpRegular } from "@fluentui/react-icons";
import { useNavigate } from "react-router-dom";
import { useDownloadStore } from "../../../stores/downloadStore";
import { useRuntimeStore } from "../../../stores/runtimeStore";
import {
  activeDownloadsOf,
  downloadFactOf,
  downloadStageOf,
  runtimeUpdatesOf,
} from "../../../utils/overviewWork";
import { Flex } from "../../ui/Flex/Flex";
import { SideRow } from "../SideRow/SideRow";

/**
 * The downloads and installs in progress, and the runtime updates available, one line each. Hidden when there are
 * none. A runtime update opens Settings > Runtimes; a download has its progress in the header's drawer.
 */
export function ActiveWork() {
  const navigate = useNavigate();
  const downloads = useDownloadStore((s) => s.downloads);
  const runtimes = useRuntimeStore((s) => s.runtimes);
  const updatesById = useRuntimeStore((s) => s.updatesById);
  const active = activeDownloadsOf(downloads);
  const updates = runtimeUpdatesOf(runtimes, updatesById);
  if (active.length === 0 && updates.length === 0) return null;

  return (
    <Flex as="section" direction="column" gap="s" aria-label="Active work">
      {active.map((download) => (
        <SideRow
          key={download.id}
          icon={<ArrowDownloadRegular />}
          title={download.label}
          detail={downloadStageOf(download)}
          fact={downloadFactOf(download)}
        />
      ))}
      {updates.map((update) => (
        <SideRow
          key={`update-${update.id}`}
          icon={<ArrowUpRegular />}
          title="Runtime update"
          detail={update.name}
          fact={update.latest}
          onOpen={() => navigate("/settings/runtimes")}
        />
      ))}
    </Flex>
  );
}
