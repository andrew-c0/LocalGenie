import {
  Button,
  Card,
  Menu,
  MenuItem,
  MenuList,
  MenuPopover,
  MenuTrigger,
} from "@fluentui/react-components";
import { MoreHorizontalRegular } from "@fluentui/react-icons";
import type { ReactNode } from "react";
import { openExternal } from "../../../../services/system";
import { Flex } from "../../../ui/Flex/Flex";
import { SkeletonBlock } from "../../../ui/Skeletons/SkeletonBlock";
import { Body, CardTitle, Meta } from "../../../ui/Typography/Typography";
import RuntimeInfoButton from "./RuntimeInfoButton";
import "./RuntimePanel.css";

/** One entry of the "…" menu. */
export interface RuntimeMenuItem {
  label: string;
  onClick: () => void;
  disabled?: boolean;
}

interface RuntimePanelProps {
  /** The role the row leads with, for example "Chat engine". */
  title: string;
  /** What the engine runs, one line. */
  runs?: string;
  /** The product name, shown as small text with its installed version. */
  productName: string;
  /** The logo or icon in the square on the left. */
  icon: ReactNode;
  /** The project, shown in the info tooltip. */
  repo: string;
  installedVersion: string | null;
  /** Null when the latest release is not known. */
  latestVersion: string | null;
  /** The latest release is being checked: the tooltip shows a placeholder where the version appears. */
  isCheckingLatest?: boolean;
  /** Extra label and value pairs for the info tooltip, for example what a runtime bundles. */
  details?: { label: string; value: string }[];
  releaseUrl?: string;
  /** Progress, a status line or an error, shown under the row. */
  notice?: ReactNode;
  /** The one main button (Install, Update), shown beside the info button and the menu. */
  primaryAction?: ReactNode;
  /** The "…" menu entries after Release notes, for example Uninstall. */
  menuItems?: RuntimeMenuItem[];
  /** Disables the menu while an operation runs. */
  isBusy?: boolean;
}

/** The latest-release line of the tooltip: a placeholder while it is checked, then the version or a note. */
function latestLine(latestVersion: string | null, isChecking: boolean): ReactNode {
  if (isChecking) {
    return (
      <>
        Latest release{" "}
        <span className="runtime-panel__latest-placeholder">
          <SkeletonBlock height={12} />
        </span>
      </>
    );
  }
  return latestVersion ? `Latest release ${latestVersion}` : "Latest release not known";
}

/**
 * The template every card in Settings > Runtimes uses: an icon, the role with what it runs, the product name
 * and installed version in small text, an info button for the latest release and source, the main button and
 * a "…" menu. Laid out like Windows' installed apps list.
 */
export default function RuntimePanel({
  title,
  runs,
  productName,
  icon,
  repo,
  installedVersion,
  latestVersion,
  isCheckingLatest = false,
  details = [],
  releaseUrl,
  notice,
  primaryAction,
  menuItems = [],
  isBusy = false,
}: RuntimePanelProps) {
  const productLine = installedVersion
    ? `${productName} · version ${installedVersion}`
    : `${productName} · not installed`;

  const info = (
    <Flex direction="column" gap="xxs">
      <Meta>{latestLine(latestVersion, isCheckingLatest)}</Meta>
      {details.map((detail) => (
        <Meta key={detail.label}>{`${detail.label} ${detail.value}`}</Meta>
      ))}
      <Meta>{`Source ${repo}`}</Meta>
    </Flex>
  );

  return (
    <Card size="small">
      <Flex direction="column" gap="xs">
        <Flex align="center" gap="m">
          <span className="runtime-panel__icon" aria-hidden="true">
            {icon}
          </span>
          <Flex direction="column" className="flex-grow runtime-panel__text">
            <CardTitle>{title}</CardTitle>
            {runs && <Body>{runs}</Body>}
            <Meta>{productLine}</Meta>
          </Flex>
          <RuntimeInfoButton label={`Details for ${productName}`}>{info}</RuntimeInfoButton>
          {primaryAction}
          <Menu>
            <MenuTrigger disableButtonEnhancement>
              <Button
                appearance="subtle"
                icon={<MoreHorizontalRegular />}
                aria-label={`More options for ${productName}`}
                disabled={isBusy}
              />
            </MenuTrigger>
            <MenuPopover>
              <MenuList>
                {releaseUrl && (
                  <MenuItem
                    onClick={() => openExternal(releaseUrl).catch((err) => console.error(err))}
                  >
                    Release notes
                  </MenuItem>
                )}
                {menuItems.map((item) => (
                  <MenuItem key={item.label} onClick={item.onClick} disabled={item.disabled}>
                    {item.label}
                  </MenuItem>
                ))}
              </MenuList>
            </MenuPopover>
          </Menu>
        </Flex>
        {notice}
      </Flex>
    </Card>
  );
}
