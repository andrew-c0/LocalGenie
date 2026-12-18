import { type RefObject, useEffect, useState } from "react";

/** The rendered width of an element, kept current as it resizes. Zero until the element is measured. Keeps the fraction; `useElementWidth` rounds down. */
export function useExactElementWidth(ref: RefObject<HTMLElement | null>): number {
  const [width, setWidth] = useState(0);

  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    const observer = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (entry) setWidth(entry.contentRect.width);
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, [ref]);

  return width;
}
