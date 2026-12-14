import { useEffect, useRef, useState } from "react";
import { type FileDragEvent, listenFileDrag } from "../services/fileDrop";
import { errorMessage } from "../utils/errorMessage";
import { toast } from "../utils/toast";

interface FileDropOptions {
  /** Off while the tool cannot take a file (no drop listener is held then). */
  enabled: boolean;
  /** Receives the paths of a drop. */
  onDrop: (paths: string[]) => void;
}

/**
 * Files dropped on the window while `enabled`. Returns true while a drag hovers over the window, for the drop
 * highlight. The listener is removed when the tool unmounts or is disabled; an unlisten that arrives after that is
 * called at once.
 */
export function useFileDrop({ enabled, onDrop }: FileDropOptions): boolean {
  const [hovering, setHovering] = useState(false);
  const onDropRef = useRef(onDrop);

  useEffect(() => {
    onDropRef.current = onDrop;
  }, [onDrop]);

  useEffect(() => {
    if (!enabled) return;
    let active = true;
    let stopListening: (() => void) | null = null;

    const handleEvent = (event: FileDragEvent) => {
      if (event.type === "drop") {
        setHovering(false);
        onDropRef.current(event.paths);
        return;
      }
      setHovering(event.type === "hover");
    };

    listenFileDrag(handleEvent)
      .then((unlisten) => {
        if (active) {
          stopListening = unlisten;
        } else {
          unlisten();
        }
      })
      .catch((err: unknown) => {
        toast.error("Drop is unavailable", errorMessage(err, "Files cannot be dropped here."));
      });

    return () => {
      active = false;
      stopListening?.();
      setHovering(false);
    };
  }, [enabled]);

  return enabled && hovering;
}
