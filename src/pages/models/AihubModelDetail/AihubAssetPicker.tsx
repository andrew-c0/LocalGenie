import { ArrowDownloadRegular, ArrowSyncRegular } from "@fluentui/react-icons";
import { useState } from "react";
import { Flex } from "../../../components/ui/Flex/Flex";
import {
  ModelPrimaryAction,
  type ModelPrimaryActionProps,
} from "../../../components/ui/ModelPrimaryAction/ModelPrimaryAction";
import { ModelStateIcon } from "../../../components/ui/ModelStateIcon/ModelStateIcon";
import { OptionDropdown } from "../../../components/ui/OptionDropdown/OptionDropdown";
import { SettingsRowCard } from "../../../components/ui/SettingsRowCard/SettingsRowCard";
import { Body, Meta } from "../../../components/ui/Typography/Typography";
import { useCliLock } from "../../../hooks/useCliLock";
import type { AihubAsset, AihubModelWithAssets } from "../../../services/aihub";
import { isDownloadActive, useDownloadStore } from "../../../stores/downloadStore";
import { useModelStore } from "../../../stores/modelStore";
import {
  aihubFacets,
  aihubFolder,
  aihubModelName,
  aihubZipName,
  chipsetUnknownHint,
  deviceMatchLabel,
  hfFileOf,
  isAssetForDevice,
} from "../../../utils/aihub";
import { parseGGUFFilename } from "../../../utils/gguf";
import { useDownloadedPrecisions } from "../useHubModelDetail";
import "./AihubAssetPicker.css";

interface Props {
  model: AihubModelWithAssets;
  assets: AihubAsset[];
}

/**
 * Identity of one row. AI Hub can list one zip under two chipsets, so the URL alone is not unique.
 */
function assetKey(asset: AihubAsset): string {
  return `${asset.chipset ?? ""}|${asset.downloadUrl}`;
}

/** The precision an asset is stored under once imported: a GGUF file's encoding, else the asset's own. */
function precisionOf(asset: AihubAsset): string {
  const gguf = hfFileOf(asset.downloadUrl);
  return (gguf && parseGGUFFilename(gguf.filename)?.encoding) || asset.precision;
}

/** The chipset column of an option: "This device" with its icon, or the other chipset's name in plain text. */
function chipsetContentOf(
  chipset: string | null,
  deviceChipset: string | null,
  cliInstalled: boolean | null,
) {
  const label = deviceMatchLabel(chipset, deviceChipset);
  if (label === "This device") {
    return (
      <Flex align="center" gap="xs">
        <ModelStateIcon state={{ kind: "device", label }} focusable={false} />
        <Meta>{label}</Meta>
      </Flex>
    );
  }
  return (
    <Meta title={label === "Device unknown" ? chipsetUnknownHint(cliInstalled) : undefined}>
      {label}
    </Meta>
  );
}

/** The warning under the asset when it is for another chipset; null when it is for this device. */
function chipsetWarningOf(
  allowed: boolean,
  chipset: string | null,
  deviceChipset: string | null,
  cliInstalled: boolean | null,
): string | null {
  if (allowed) return null;
  if (deviceChipset) return `This asset is for ${chipset}, and this device is ${deviceChipset}.`;
  return `This asset is for ${chipset}. ${chipsetUnknownHint(cliInstalled)}`;
}

/** The action of the chosen asset: Pulling while it downloads, Downloaded once imported, else Download. */
function assetActionOf({
  busy,
  downloaded,
  blockedReason,
  onDownload,
}: {
  busy: boolean;
  downloaded: boolean;
  blockedReason: string | null;
  onDownload: () => void;
}): ModelPrimaryActionProps {
  if (busy) {
    return {
      label: "Pulling…",
      icon: <ArrowSyncRegular />,
      onClick: onDownload,
      blockedReason: "This asset is downloading",
    };
  }
  if (downloaded) {
    return {
      label: "Downloaded",
      onClick: onDownload,
      blockedReason: "This asset is already downloaded",
    };
  }
  return {
    label: "Download",
    icon: <ArrowDownloadRegular />,
    onClick: onDownload,
    blockedReason,
  };
}

/**
 * The runnable assets of a model as one block row: a dropdown with each asset's precision, chipset and whether
 * it is for this device, then the Download action. The device's own asset is picked first. An asset for another
 * chipset cannot be downloaded: the backend refuses it, so the action is off, and the reason is kept visible.
 * A zip is an AI Hub download; a GGUF file is downloaded from its Hugging Face repo.
 */
export function AihubAssetPicker({ model, assets }: Props) {
  const deviceChipset = useModelStore((s) => s.chipset);
  const cliInstalled = useModelStore((s) => s.cliInstalled);
  const modelName = aihubModelName(model.name);
  const downloads = useDownloadStore((s) => s.downloads);
  const enqueueAihub = useDownloadStore((s) => s.enqueueAihub);
  const enqueueGGUF = useDownloadStore((s) => s.enqueue);
  /** A download imports into GenieX, so it waits for the CLI. Its reason is the action's tooltip. */
  const cliLock = useCliLock();
  const [chosenKey, setChosenKey] = useState<string | null>(null);

  const selected =
    assets.find((a) => assetKey(a) === chosenKey) ??
    assets.find((a) => isAssetForDevice(a.chipset, deviceChipset)) ??
    assets[0];
  // Called for every render, so before the early return: the precisions already imported for this
  // asset's repo (the Hugging Face repo of a GGUF asset, else the AI Hub model).
  const downloadedPrecisions = useDownloadedPrecisions(
    (selected && hfFileOf(selected.downloadUrl)?.repoId) || modelName,
  );
  if (!selected) return null;

  const gguf = hfFileOf(selected.downloadUrl);
  const downloadId = gguf?.repoId ?? modelName;
  const busy = downloads.some((d) => d.id === downloadId && isDownloadActive(d.status));
  const allowed = isAssetForDevice(selected.chipset, deviceChipset);
  const downloaded = downloadedPrecisions.has(precisionOf(selected));

  const options = assets.map((asset) => ({
    value: assetKey(asset),
    label: `${asset.precision} · ${asset.chipset ?? "Any chipset"}`,
    content: (
      <Flex align="center" gap="m" wrap className="aihub-asset-picker__option">
        <Body as="span" className="aihub-asset-picker__precision">
          {asset.precision}
        </Body>
        {chipsetContentOf(asset.chipset, deviceChipset, cliInstalled)}
        {downloadedPrecisions.has(precisionOf(asset)) && (
          <Flex align="center" gap="xs">
            <ModelStateIcon state={{ kind: "installed", label: "Downloaded" }} focusable={false} />
            <Meta>Downloaded</Meta>
          </Flex>
        )}
      </Flex>
    ),
  }));

  const handleDownload = () => {
    if (gguf) {
      const parsed = parseGGUFFilename(gguf.filename);
      enqueueGGUF({
        repoId: gguf.repoId,
        main: {
          filename: gguf.filename,
          precision: parsed?.encoding ?? selected.precision,
          sizeLabel: parsed?.sizeLabel ?? null,
          shard: null,
        },
        sidecars: [],
      });
      return;
    }
    enqueueAihub({
      modelName,
      downloadUrl: selected.downloadUrl,
      folder: aihubFolder(model.id),
      zipName: aihubZipName(model.id, selected.precision, selected.chipset),
      precision: selected.precision,
      facets: aihubFacets(selected.precision),
    });
  };

  return (
    <SettingsRowCard
      title="Asset"
      block
      message={chipsetWarningOf(allowed, selected.chipset, deviceChipset, cliInstalled)}
      messageTone="warning"
    >
      <Flex align="center" gap="s">
        <div className="aihub-asset-picker__picker">
          <OptionDropdown
            fullWidth
            ariaLabel="Asset"
            options={options}
            value={assetKey(selected)}
            onChange={setChosenKey}
            disabled={busy}
          />
        </div>
        <ModelPrimaryAction
          {...assetActionOf({
            busy,
            downloaded,
            blockedReason: cliLock ?? (allowed ? null : "This asset is for another chipset"),
            onDownload: handleDownload,
          })}
        />
      </Flex>
    </SettingsRowCard>
  );
}
