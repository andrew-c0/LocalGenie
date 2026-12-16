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

/** What the list knows about one variant in its context: downloaded, downloading, and why it cannot be downloaded. */
export interface GGUFVariantState {
  downloaded: boolean;
  downloading: boolean;
  /** Why this variant cannot be used here (the option is greyed and its action blocked), or null. */
  unavailable: string | null;
}

/** The action of a downloaded variant, e.g. Load & Chat, Use for OCR or Open. */
export interface GGUFLoadAction {
  label: string;
  onClick: () => void;
}

interface GGUFVariantListProps {
  groups: GGUFGroup[];
  /** The state of one variant in the page's context. */
  stateOf: (group: GGUFGroup) => GGUFVariantState;
  /** RAM fit for a variant, or null when memory info is unavailable. */
  fitFor: (group: GGUFGroup) => RamFit | null;
  /** True while this repo has a download in progress: the picker and the action wait. */
  busy: boolean;
  /** Why download and load are off (the GenieX CLI is missing, or another download runs), or null. Shown as the button's tooltip. */
  blockedReason: string | null;
  /** The label of the action while the chosen variant downloads. */
  downloadingLabel: string;
  onDownload: (group: GGUFGroup) => void;
  /** The action of a downloaded variant. */
  loadActionOf: (group: GGUFGroup) => GGUFLoadAction;
  /** One line under the row's title, or null. */
  note?: string | null;
}

/**
 * One variant as a dropdown option: its precision, its size and sidecars, then its RAM fit and whether it is
 * already downloaded, both as a small icon with plain text. A variant that cannot be used is greyed with its reason.
 */
function variantOptionOf(group: GGUFGroup, state: GGUFVariantState, fit: RamFit | null) {
  const sidecarKinds = [
    ...new Set(group.sidecars.map((s) => parseGGUFFilename(s.filename)?.sidecar).filter(Boolean)),
  ];
  const fitText = fit ? fit.label : "fit unknown";
  return {
    value: group.main.filename,
    label: variantLabel(group),
    selectedLabel: `${variantLabel(group)} · ${fitText}`,
    disabled: state.unavailable !== null,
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
        {state.downloaded && (
          <Flex align="center" gap="xs">
            <ModelStateIcon state={{ kind: "installed", label: "Downloaded" }} focusable={false} />
            <Meta>Downloaded</Meta>
          </Flex>
        )}
        {state.downloading && (
          <Flex align="center" gap="xs">
            <ModelStateIcon
              state={{ kind: "downloading", label: "Downloading" }}
              focusable={false}
            />
            <Meta>Downloading</Meta>
          </Flex>
        )}
        {state.unavailable && <Meta>{state.unavailable}</Meta>}
        <Meta className="gguf-variant-list__size">
          {formatBytes(group.main.size)}
          {sidecarKinds.map((kind) => ` · + ${kind}`).join("")}
        </Meta>
      </Flex>
    ),
  };
}

/** The action of the chosen variant: a progress label while it downloads, the load action when it is downloaded, else Download. */
function variantActionOf({
  downloading,
  downloaded,
  blockedReason,
  downloadingLabel,
  loadAction,
  onDownload,
}: {
  downloading: boolean;
  downloaded: boolean;
  blockedReason: string | null;
  downloadingLabel: string;
  loadAction: GGUFLoadAction;
  onDownload: () => void;
}): ModelPrimaryActionProps {
  if (downloading) {
    return {
      label: downloadingLabel,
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
  stateOf,
  fitFor,
  busy,
  blockedReason,
  downloadingLabel,
  onDownload,
  loadActionOf,
  note,
}: GGUFVariantListProps) {
  const [chosenFile, setChosenFile] = useState<string | null>(null);
  const selected = groups.find((g) => g.main.filename === chosenFile) ?? groups[0];

  if (!selected) return null;

  const selectedState = stateOf(selected);
  const options = groups.map((group) => variantOptionOf(group, stateOf(group), fitFor(group)));
  // Download and load wait for the page's own block, for the variant's reason, and for a running download.
  const actionBlock =
    blockedReason ??
    selectedState.unavailable ??
    (busy ? "A download for this model is running" : null);

  return (
    <SettingsRowCard title="Quantisation" description={note ?? undefined} block>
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
            downloading: selectedState.downloading,
            downloaded: selectedState.downloaded,
            blockedReason: actionBlock,
            downloadingLabel,
            loadAction: loadActionOf(selected),
            onDownload: () => onDownload(selected),
          })}
        />
      </Flex>
    </SettingsRowCard>
  );
}
