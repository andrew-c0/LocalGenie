import type { ReactNode } from "react";
import { Flex } from "../../ui/Flex/Flex";
import { Meta, SectionTitle } from "../../ui/Typography/Typography";
import "./ProfileStatTile.css";

interface ProfileStatTileProps {
  label: string;
  value: string;
  /** Where the figure comes from and when, or what it means. */
  sub: string;
  /** An optional action under the text, such as a link to the Benchmarks page. */
  action?: ReactNode;
}

/** One stat in a profile card: its label, the figure, and a line that says where the figure is from. */
export function ProfileStatTile({ label, value, sub, action }: ProfileStatTileProps) {
  return (
    <Flex direction="column" gap="xxs" className="profile-stat-tile">
      <Meta>{label}</Meta>
      <SectionTitle as="span">{value}</SectionTitle>
      <Meta>{sub}</Meta>
      {action}
    </Flex>
  );
}
