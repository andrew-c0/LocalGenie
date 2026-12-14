import { ArrowsBidirectionalRegular } from "@fluentui/react-icons";
import { type KeyboardEvent, type PointerEvent, useState } from "react";
import {
  COMPARE_START_PERCENT,
  percentFromKey,
  percentFromPointer,
} from "../../../utils/imageCompare";
import { COMPARE_SLIDER_LABEL, type CompareCopy } from "../../../utils/playgroundText";
import { Meta } from "../../ui/Typography/Typography";
import "./ImageCompare.css";

interface ImageCompareProps {
  /** The input picture, shown left of the divider. */
  before: string;
  /** The result picture, shown right of the divider. */
  after: string;
  /** The chip labels and alt texts of this tab. */
  copy: CompareCopy;
}

/**
 * The input and the result picture in one box that fills the stage. A divider splits them: the input shows left of it
 * and the result right of it. The divider moves by dragging anywhere in the box or by the arrow keys on its handle.
 */
export function ImageCompare({ before, after, copy }: ImageCompareProps) {
  const [position, setPosition] = useState(COMPARE_START_PERCENT);

  const moveTo = (box: HTMLElement, clientX: number) => {
    const rect = box.getBoundingClientRect();
    setPosition(percentFromPointer(clientX, rect.left, rect.width));
  };

  // The box captures the pointer, so a drag keeps moving the divider when the pointer leaves the box.
  const handlePointerDown = (event: PointerEvent<HTMLDivElement>) => {
    event.currentTarget.setPointerCapture(event.pointerId);
    moveTo(event.currentTarget, event.clientX);
  };

  const handlePointerMove = (event: PointerEvent<HTMLDivElement>) => {
    if (!event.currentTarget.hasPointerCapture(event.pointerId)) return;
    moveTo(event.currentTarget, event.clientX);
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const next = percentFromKey(position, event.key, event.shiftKey);
    if (next === null) return;
    event.preventDefault();
    setPosition(next);
  };

  return (
    <div
      className="image-compare__box"
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
    >
      <img className="image-compare__picture" src={after} alt={copy.afterAlt} draggable={false} />
      <img
        className="image-compare__picture"
        src={before}
        alt={copy.beforeAlt}
        draggable={false}
        style={{ clipPath: `inset(0 ${100 - position}% 0 0)` }}
      />
      <div className="image-compare__divider" style={{ left: `${position}%` }}>
        <div
          className="image-compare__handle"
          role="slider"
          tabIndex={0}
          aria-label={COMPARE_SLIDER_LABEL}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(position)}
          onKeyDown={handleKeyDown}
        >
          <ArrowsBidirectionalRegular />
        </div>
      </div>
      <span className="image-compare__label image-compare__label--before">
        <Meta>{copy.before}</Meta>
      </span>
      <span className="image-compare__label image-compare__label--after">
        <Meta>{copy.after}</Meta>
      </span>
    </div>
  );
}
