import type { ReactNode } from "react";
import { Flex } from "../../ui/Flex/Flex";
import { CardTitle, Meta } from "../../ui/Typography/Typography";
import "./WelcomeFeatureTile.css";

interface WelcomeFeatureTileProps {
  icon: ReactNode;
  title: string;
  text: string;
}

/** One feature of the app on the welcome step: an icon, its name and a line about it. */
export function WelcomeFeatureTile({ icon, title, text }: WelcomeFeatureTileProps) {
  return (
    <div className="welcome-feature-tile">
      <Flex direction="column" gap="xs">
        <span className="welcome-feature-tile__icon">{icon}</span>
        <CardTitle>{title}</CardTitle>
        <Meta>{text}</Meta>
      </Flex>
    </div>
  );
}
