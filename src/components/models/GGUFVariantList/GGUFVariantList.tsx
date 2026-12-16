import { ArrowDownloadRegular, ArrowSyncRegular, ChatRegular } from "@fluentui/react-icons";
import { useState } from "react";
import type { RamFit } from "../../../services/hubApi";
import type { GGUFGroup } from "../../../services/hubModels";
import { variantLabel } from "../../../services/hubModels";
import { formatBytes } from "../../../utils/format";
import { parseGGUFFilename } from "../../../utils/gguf";
import { Flex } from "../../ui/Flex/Flex";
import {
  ModelPrimaryAction,
  type ModelPrimaryActionProps,
} from "../../ui/ModelPrimaryAction/ModelPrimaryAction";
import { ModelStateIcon } from "../../ui/ModelStateIcon/ModelStateIcon";
import { OptionDropdown } from "../../ui/OptionDropdown/OptionDropdown";
import { SettingsRowCard } from "../../ui/SettingsRowCard/SettingsRowCard";
import { Body, Meta } from "../../ui/Typography/Typography";
import "./GGUFVariantList.css";

interface GGUFVariantListProps {
  groups: GGUFGroup[];
  /** Precisions already imported for this repo. */
  downloadedPrecisions: Set<string>;
  /** RAM fit for a variant, or null when memory info is unavailable. */
  fitFor: (group: GGUFGroup) => RamFit | null;
  /** Filename of the variant being downloaded for this repo, if any. */
  activeFilename: string | null;
  /** True while this repo has a download in progress. */
  busy: boolean;
  /** Why download and load are off (the GenieX CLI is missing, or the repo cannot run here), or null. Shown as the button's tooltip. */
  blockedReason: string | null;
  onDownload: (group: GGUFGroup) => void;
  /** The action of a downloaded variant: its label and what it does. */
  loadAction: GGUFLoadAction;
}

/** The action of a downloaded variant, e.g. Load & Chat, or Use for OCR on a Hugging Face repo. */
export interface GGUFLoadAction {
  label: string;
  onClick: () => void;
}

/**
 * One variant as a dropdown option: its precision, its size and sidecars, then its RAM fit and whether it is
 * already downloaded, both as a small icon with plain text.
 */
function variantOptionOf(group: GGUFGroup, downloadedPrecisions: Set<string>, fit: RamFit | null) {
  const isDownloaded = downloadedPrecisions.has(group.main.precision ?? "");
  const sidecarKinds = [
    ...new Set(group.sidecars.map((s) => parseGGUFFilename(s.filename)?.sidecar).filter(Boolean)),
  ];
  const fitText = fit ? fit.label : "fit unknown";
  return {
    value: group.main.filename,
    label: variantLabel(group),
    selectedLabel: `${variantLabel(group)} · ${fitText}`,
    content: (
      <Flex align="center" gap="m" wrap className="gguf-variant-list__option">
        <Body as="span" className="gguf-variant-list__precision">
          {group.main.precision}
        </Body>
        {fit && (
          <Flex align="center" gap="xs">
            <ModelStateIcon
              state={{ kind: "ramFit", label: fit.label, level: fit.level }}
              focusable={false}
            />
            <Meta>{fit.label}</Meta>
          </Flex>
        )}
        {isDownloaded && (
          <Flex align="center" gap="xs">
            <ModelStateIcon state={{ kind: "installed", label: "Downloaded" }} focusable={false} />
            <Meta>Downloaded</Meta>
          </Flex>
        )}
        <Meta className="gguf-variant-list__size">
          {formatBytes(group.main.size)}
          {sidecarKinds.map((kind) => ` · + ${kind}`).join("")}
        </Meta>
      </Flex>
    ),
  };
}

/** The action of the chosen variant: Pulling while it downloads, Load & Chat when imported, else Download. */
function variantActionOf({
  downloading,
  downloaded,
  blockedReason,
  loadAction,
  onDownload,
}: {
  downloading: boolean;
  downloaded: boolean;
  blockedReason: string | null;
  loadAction: GGUFLoadAction;
  onDownload: () => void;
}): ModelPrimaryActionProps {
  if (downloading) {
    return {
      label: "Pulling…",
      icon: <ArrowSyncRegular />,
      onClick: onDownload,
      blockedReason: "This variant is downloading",
    };
  }
  if (downloaded) {
    return {
      label: loadAction.label,
      icon: <ChatRegular />,
      onClick: loadAction.onClick,
      blockedReason,
    };
  }
  return { label: "Download", icon: <ArrowDownloadRegular />, onClick: onDownload, blockedReason };
}

/**
 * Quantisation picker for a Hugging Face repo, as one block row: the dropdown lists each file with its
 * precision, RAM fit and download state; the action sits under it. A blocked action says why in its tooltip.
 */
export function GGUFVariantList({
  groups,
  downloadedPrecisions,
  fitFor,
  activeFilename,
  busy,
  blockedReason,
  onDownload,
  loadAction,
}: GGUFVariantListProps) {
  const [chosenFile, setChosenFile] = useState<string | null>(null);
  const selected = groups.find((g) => g.main.filename === chosenFile) ?? groups[0];

  if (!selected) return null;

  const downloaded = downloadedPrecisions.has(selected.main.precision ?? "");
  const downloading = activeFilename === selected.main.filename;
  const options = groups.map((group) =>
    variantOptionOf(group, downloadedPrecisions, fitFor(group)),
  );
  // Download imports into GenieX and Load runs on it, so both wait for the CLI and for a running download.
  const actionBlock = blockedReason ?? (busy ? "A download for this model is running" : null);

  return (
    <SettingsRowCard title="Quantisation" block>
      <Flex align="center" gap="s">
        <div className="gguf-variant-list__picker">
          <OptionDropdown
            fullWidth
            ariaLabel="Quantisation"
            options={options}
            value={selected.main.filename}
            onChange={setChosenFile}
            disabled={busy}
          />
        </div>
        <ModelPrimaryAction
          {...variantActionOf({
            downloading,
            downloaded,
            blockedReason: actionBlock,
            loadAction,
            onDownload: () => onDownload(selected),
          })}
        />
      </Flex>
    </SettingsRowCard>
  );
}
