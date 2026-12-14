import type { ReactNode } from "react";
import { useId, useRef, useState } from "react";
import { useFileDrop } from "../../../hooks/useFileDrop";
import type { ToolNotice } from "../../../utils/toolNotices";
import { Body } from "../../ui/Typography/Typography";
import { ToolAdvancedAccordion } from "../ToolAdvancedAccordion/ToolAdvancedAccordion";
import { ToolAdvancedPanel } from "../ToolAdvancedPanel/ToolAdvancedPanel";
import { ToolNotices } from "../ToolNotices/ToolNotices";
import "./ToolShell.css";

/** A drop target for the content area: the files it takes, and the line the highlight shows. */
export interface ToolDrop {
  /** Off while a drop cannot be used, e.g. while a job runs. No listener is held then. */
  enabled: boolean;
  /** Shown over the content area while a drag hovers over the window, e.g. "Drop a PNG or JPG here". */
  label: string;
  onDrop: (paths: string[]) => void;
}

/** A tool's advanced settings: the header's summary, and the fields the overlay panel holds. */
export interface ToolAdvanced {
  summary: string;
  settings: ReactNode;
  /** True while a job runs: the panel closes and its header is off. */
  disabled: boolean;
}

interface ToolShellProps {
  /** The content area: the picture stage. It takes the free height and width, and the picture scales inside it. */
  stage: ReactNode;
  /** The advanced settings. Their header sits above the notices; the fields open over the content area. */
  advanced?: ToolAdvanced;
  /** The one place for errors and warnings, directly above the composer. */
  notices: ToolNotice[];
  /** The composer docked at the bottom. */
  composer: ReactNode;
  /** Drops on the content area. Left out by a tool that takes no dropped files. */
  drop?: ToolDrop;
}

const ignoreDrop = () => undefined;

/**
 * The layout of a Playground tool, chat-like: the content area fills the window's free height and the controls sit
 * below it, in the order advanced settings header, notices, composer. The page scrolls only when the window is too small.
 * Opening the advanced settings lays their panel over the content area, so nothing below it moves.
 * Drops on the content area are handled here, so every tool that takes files shares one drop highlight.
 */
export function ToolShell({ stage, advanced, notices, composer, drop }: ToolShellProps) {
  const hovering = useFileDrop({
    enabled: drop?.enabled ?? false,
    onDrop: drop?.onDrop ?? ignoreDrop,
  });
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const headerRef = useRef<HTMLButtonElement>(null);
  const panelId = useId();

  // A job closes the panel for good, so it does not reopen by itself when the job ends.
  if (advanced?.disabled && advancedOpen) setAdvancedOpen(false);

  const toggleAdvanced = () => setAdvancedOpen((open) => !open);
  const closeAdvanced = () => {
    setAdvancedOpen(false);
    headerRef.current?.focus();
  };

  return (
    <section className="tool-shell">
      <div className="tool-shell__content">
        {stage}
        {advanced && !advanced.disabled && advancedOpen && (
          <ToolAdvancedPanel id={panelId} onClose={closeAdvanced}>
            {advanced.settings}
          </ToolAdvancedPanel>
        )}
        {hovering && drop && (
          <div className="tool-shell__drop" role="status">
            <Body>{drop.label}</Body>
          </div>
        )}
      </div>
      {advanced && (
        <ToolAdvancedAccordion
          ref={headerRef}
          open={advancedOpen && !advanced.disabled}
          disabled={advanced.disabled}
          summary={advanced.summary}
          panelId={panelId}
          onToggle={toggleAdvanced}
        />
      )}
      <ToolNotices notices={notices} />
      {composer}
    </section>
  );
}
