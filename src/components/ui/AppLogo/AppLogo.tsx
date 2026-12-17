import logoUrl from "../../../assets/logo.svg";
import logoSmallUrl from "../../../assets/logo-small.svg";
import "./AppLogo.css";

/** Sizes at or below this use the simplified mark, which holds up at small pixel sizes. */
const SMALL_LOGO_MAX_SIZE = 32;

interface AppLogoProps {
  /** Width and height in pixels. */
  size: number;
}

/**
 * The LocalGenie brand mark. Decorative: pass no name, the app name sits next to it.
 * Renders the simplified mark at 32px and below.
 */
export function AppLogo({ size }: AppLogoProps) {
  const src = size <= SMALL_LOGO_MAX_SIZE ? logoSmallUrl : logoUrl;
  return (
    <img
      className="app-logo"
      src={src}
      width={size}
      height={size}
      alt=""
      aria-hidden="true"
      draggable={false}
    />
  );
}
