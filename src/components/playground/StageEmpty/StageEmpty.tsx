import { Secondary } from "../../ui/Typography/Typography";
import "./StageEmpty.css";

interface StageEmptyProps {
  /** What goes here, e.g. the input hint or the placeholder of a result. */
  message: string;
}

/** The empty frame of a Playground stage: a dashed box that fills its space, with the message in the middle. */
export function StageEmpty({ message }: StageEmptyProps) {
  return (
    <div className="stage-empty">
      <Secondary>{message}</Secondary>
    </div>
  );
}
