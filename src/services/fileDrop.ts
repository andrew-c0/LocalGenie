import { getCurrentWebview } from "@tauri-apps/api/webview";

/**
 * A drag over the window as the app sees it: files hover over it, are dropped on it, or the drag leaves. Tauri
 * reports OS drops this way, because the webview does not receive them as HTML drops.
 */
export type FileDragEvent =
  | { type: "hover" }
  | { type: "drop"; paths: string[] }
  | { type: "leave" };

/** Subscribe to drags over the window. Resolves to the function that removes the listener. */
export function listenFileDrag(handler: (event: FileDragEvent) => void): Promise<() => void> {
  return getCurrentWebview().onDragDropEvent(({ payload }) => {
    if (payload.type === "drop") {
      handler({ type: "drop", paths: payload.paths });
    } else if (payload.type === "leave") {
      handler({ type: "leave" });
    } else {
      handler({ type: "hover" });
    }
  });
}
