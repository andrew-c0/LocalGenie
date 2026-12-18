import { type RefObject, useEffect, useState } from "react";

/** The element's width in whole pixels, followed as it resizes. 0 until it is first measured. Rounds down; `useExactElementWidth` keeps the fraction. */
export function useElementWidth(ref: RefObject<HTMLElement | null>): number {
  const [width, setWidth] = useState(0);
  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    const observer = new ResizeObserver(([entry]) => setWidth(Math.floor(entry.contentRect.width)));
    observer.observe(element);
    return () => observer.disconnect();
  }, [ref]);
  return width;
}
