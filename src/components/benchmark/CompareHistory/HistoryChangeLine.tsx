import { ArrowDownRegular, ArrowUpRegular } from "@fluentui/react-icons";
import { changeText, changeTone, type HistoryChange } from "../../../utils/compareHistory";
import { Meta } from "../../ui/Typography/Typography";

interface HistoryChangeProps {
  change: HistoryChange;
}

/**
 * The change of the latest run: an arrow for the direction the number went, then the words ("12% better").
 * The words say whether it is good, so the colour is never the only signal. Without a move it is plain text.
 */
export function HistoryChangeLine({ change }: HistoryChangeProps) {
  const text = changeText(change);
  if (change.kind !== "moved") return <Meta>{text}</Meta>;

  const Arrow = change.up ? ArrowUpRegular : ArrowDownRegular;
  return (
    <span className={`compare-history__change compare-history__change--${changeTone(change)}`}>
      <Arrow aria-hidden="true" />
      {text}
    </span>
  );
}
