import type { ReactNode } from "react";
import { PageHeader } from "../../ui/PageHeader/PageHeader";
import "./SetupPageFrame.css";

interface SetupPageFrameProps {
  title: ReactNode;
  subtitle: ReactNode;
  children: ReactNode;
}

/** A setup step's page: the page header, then the step's content in one centred column. */
export function SetupPageFrame({ title, subtitle, children }: SetupPageFrameProps) {
  return (
    <div className="setup-page">
      <div className="setup-page__inner">
        <PageHeader title={title} subtitle={subtitle} />
        {children}
      </div>
    </div>
  );
}
