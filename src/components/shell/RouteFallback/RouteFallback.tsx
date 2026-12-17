import { SkeletonLines } from "../../ui/Skeletons/SkeletonLines";
import "./RouteFallback.css";

/**
 * Shown in the page area while a page's code loads on its first visit. The title bar, sidebar and header
 * stay on screen; only the page area shows this placeholder. The code is bundled with the app, so this is
 * a moment of parsing, not a network wait.
 */
export function RouteFallback() {
  return (
    <div className="route-fallback">
      <SkeletonLines lines={6} />
    </div>
  );
}
