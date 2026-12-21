import {
  ArrowDownloadRegular,
  CheckmarkCircleRegular,
  ChevronRightRegular,
  CubeRegular,
  DataBarVerticalRegular,
  DismissCircleRegular,
} from "@fluentui/react-icons";
import type { ReactElement } from "react";
import { formatClockTime } from "../../../utils/dateTime";
import { plainTextOf } from "../../../utils/markdownPlain";
import type { ActivityItem, ActivityKind } from "../../../utils/overviewActivity";
import { BodyStrong, Meta } from "../../ui/Typography/Typography";
import "./ActivityRow.css";

/** Each kind has its own glyph, so the row never relies on its colour alone. */
const GLYPHS: Record<ActivityKind, ReactElement> = {
  scheduled_done: <CheckmarkCircleRegular />,
  scheduled_failed: <DismissCircleRegular />,
  download: <ArrowDownloadRegular />,
  benchmark: <DataBarVerticalRegular />,
  runtime_install: <CubeRegular />,
};

interface ActivityRowProps {
  item: ActivityItem;
  onOpen: () => void;
}

/** One finished thing on one line: its glyph, name, detail, time, and a chevron. The whole row opens it. */
export function ActivityRow({ item, onOpen }: ActivityRowProps) {
  const title = plainTextOf(item.title);
  return (
    <button type="button" className="activity-row" onClick={onOpen}>
      <span className={`activity-row__glyph activity-row__glyph--${item.kind}`} aria-hidden="true">
        {GLYPHS[item.kind]}
      </span>
      <BodyStrong as="span" truncate title={title} className="activity-row__title">
        {title}
      </BodyStrong>
      <Meta as="span" truncate title={item.detail} className="activity-row__detail">
        {item.detail}
      </Meta>
      <Meta as="span" className="activity-row__time">
        {formatClockTime(item.at)}
      </Meta>
      <span className="activity-row__chevron" aria-hidden="true">
        <ChevronRightRegular />
      </span>
    </button>
  );
}
