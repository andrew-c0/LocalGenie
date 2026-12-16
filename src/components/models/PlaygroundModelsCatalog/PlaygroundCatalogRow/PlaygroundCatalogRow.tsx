import { ArrowDownloadRegular, DeleteRegular } from "@fluentui/react-icons";
import { useNavigate } from "react-router-dom";
import { useCliLock } from "../../../../hooks/useCliLock";
import { usePlaygroundDownload } from "../../../../hooks/usePlaygroundDownload";
import { deleteBlockedReason, downloadBlockedReason } from "../../../../utils/modelActions";
import { playgroundRowData } from "../../../../utils/modelListRow";
import { downloadButtonLabelOf } from "../../../../utils/modelRecommendations";
import { hubPlaygroundPathOf } from "../../../../utils/playgroundHub";
import { playgroundModelPathOf } from "../../../../utils/playgroundModelDetail";
import type { CatalogModelRow } from "../../../../utils/playgroundModelsCatalog";
import { downloadCatalogModel } from "../../../playground/playgroundSelection";
import type { ItemRowMenuItem } from "../../../ui/ItemRowMenu/ItemRowMenu";
import { ModelListRow } from "../../../ui/ModelListRow/ModelListRow";
import type { ModelPrimaryActionProps } from "../../../ui/ModelPrimaryAction/ModelPrimaryAction";

/**
 * The page a row opens. A speech model added from the releases, an upscaling model added from Hugging Face, or an
 * image or OCR model added from Hugging Face has its own page in its tool; a curated model has its own page.
 */
function detailPathOf(row: CatalogModelRow): string {
  if (row.releaseAsset !== null) return hubPlaygroundPathOf(row.group, row.releaseAsset);
  if (row.upscaleFile !== null) return hubPlaygroundPathOf(row.group, row.upscaleFile);
  if (row.hubRepo !== null) return hubPlaygroundPathOf(row.group, row.hubRepo);
  return playgroundModelPathOf(row.group, row.id);
}

interface PlaygroundCatalogRowProps {
  row: CatalogModelRow;
  /** This model's delete is running. Delete is off meanwhile. */
  isDeleteBusy: boolean;
  /** Another Playground download is running. Downloads run one at a time. */
  isAnyDownloading: boolean;
  onDelete: (modelId: string) => void;
}

/**
 * One curated Playground model as a list row. An installed model is deleted from its menu; one not yet
 * installed downloads from its primary action, and its progress is in the drawer.
 */
export function PlaygroundCatalogRow({
  row,
  isDeleteBusy,
  isAnyDownloading,
  onDelete,
}: PlaygroundCatalogRowProps) {
  const navigate = useNavigate();
  const download = usePlaygroundDownload(row.id);
  const isDownloading = download?.status === "downloading";
  const detailPath = detailPathOf(row);
  // OCR models are downloaded and deleted through the GenieX CLI; the other tools' files need no CLI.
  const cliLock = useCliLock();
  const ocrLock = row.catalog === "ocr" ? cliLock : null;

  const primary: ModelPrimaryActionProps | undefined = row.installed
    ? undefined
    : {
        label: downloadButtonLabelOf(download),
        icon: <ArrowDownloadRegular />,
        onClick: () => downloadCatalogModel(row.catalog, row),
        blockedReason: downloadBlockedReason({
          cliLock: ocrLock,
          isDownloading,
          isAnotherDownloading: isAnyDownloading,
        }),
      };

  const menu: ItemRowMenuItem[] | undefined = row.installed
    ? [
        {
          label: "Delete",
          icon: <DeleteRegular />,
          onClick: () => onDelete(row.id),
          disabled: isDeleteBusy || ocrLock !== null,
          disabledReason: deleteBlockedReason({ cliLock: ocrLock, isDeleting: isDeleteBusy }),
        },
      ]
    : undefined;

  return (
    <ModelListRow
      model={playgroundRowData(row, { downloading: isDownloading })}
      onOpen={() => navigate(detailPath)}
      primary={primary}
      menu={menu}
    />
  );
}
