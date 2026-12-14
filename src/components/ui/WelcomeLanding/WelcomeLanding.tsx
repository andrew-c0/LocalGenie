import type { ReactNode } from "react";
import "./WelcomeLanding.css";

interface WelcomeLandingProps {
  /** The landing's content: the cards and the sections under them. */
  children?: ReactNode;
}

/**
 * The scrolling column of a conversation page's landing. The message field under it stays put; the server and CLI
 * states are shown by the field itself (its placeholder and its Send tooltip).
 */
export function WelcomeLanding({ children }: WelcomeLandingProps) {
  return (
    <div className="welcome-landing">
      <div className="welcome-landing__inner">{children}</div>
    </div>
  );
}
