import type { ReactNode } from "react";
import { PageHeader } from "../ui/PageHeader/PageHeader";
import "./ModelDetailLayout.css";

interface ModelDetailLayoutProps {
  title: string;
  subtitle?: string;
  /** The header actions: the main action and the three-dot menu. */
  actions?: ReactNode;
  /** The page's sections in order: the state or variant picker, the facts, the accordions. */
  children: ReactNode;
}

/** Page shell shared by every model detail page: the header, then the source's sections. */
export function ModelDetailLayout({ title, subtitle, actions, children }: ModelDetailLayoutProps) {
  return (
    <div className="model-detail__page">
      <div className="model-detail__inner">
        <PageHeader title={title} subtitle={subtitle} actions={actions} />
        {children}
      </div>
    </div>
  );
}
