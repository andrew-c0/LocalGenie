import { ChevronRightRegular } from "@fluentui/react-icons";
import type { ReactElement } from "react";
import { BodyStrong, Meta } from "../../ui/Typography/Typography";
import "./SideRow.css";

interface SideRowProps {
  icon: ReactElement;
  title: string;
  /** The muted words after the title, on the same line. */
  detail?: string;
  /** The figure at the right: a percent, a version or a time. */
  fact?: string;
  /** Opens what the row is about. Left out, the row is a status line with no action. */
  onOpen?: () => void;
}

/** A compact row for the side column: one line with its icon, title, detail and figure, and a chevron when it opens. */
export function SideRow({ icon, title, detail, fact, onOpen }: SideRowProps) {
  const content = (
    <>
      <span className="side-row__icon" aria-hidden="true">
        {icon}
      </span>
      <BodyStrong as="span" truncate title={title} className="side-row__title">
        {title}
      </BodyStrong>
      {detail && (
        <Meta as="span" truncate title={detail} className="side-row__detail">
          {detail}
        </Meta>
      )}
      {fact && (
        <Meta as="span" className="side-row__fact">
          {fact}
        </Meta>
      )}
      {onOpen && (
        <span className="side-row__chevron" aria-hidden="true">
          <ChevronRightRegular />
        </span>
      )}
    </>
  );

  if (onOpen) {
    return (
      <button type="button" className="side-row side-row--action" onClick={onOpen}>
        {content}
      </button>
    );
  }
  return <div className="side-row">{content}</div>;
}
