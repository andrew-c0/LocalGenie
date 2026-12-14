import type { ReactNode } from "react";
import type { LoadStatus } from "../../../../hooks/useAsyncData";
import { Flex } from "../../../ui/Flex/Flex";
import { RetryBlock } from "../../../ui/RetryBlock/RetryBlock";
import { SkeletonLines } from "../../../ui/Skeletons/SkeletonLines";
import { BodyStrong, Meta } from "../../../ui/Typography/Typography";
import "./AboutTile.css";

interface AboutTileProps {
  label: string;
  icon: ReactNode;
  /** Where the value's read stands. The value shows only when ready. */
  status: LoadStatus;
  /** The failure, when the read failed. */
  error: unknown;
  /** The value, when ready. */
  value: string | null;
  /** One line under the value. */
  sub?: string;
  /** The service or data named in the error message. */
  subject: string;
  onRetry: () => void;
}

/** One summary tile: a skeleton while its value is read, a retry when the read failed, else the value. */
export function AboutTile({
  label,
  icon,
  status,
  error,
  value,
  sub,
  subject,
  onRetry,
}: AboutTileProps) {
  return (
    <Flex direction="column" gap="s" className="about-tile">
      <Flex align="center" gap="s">
        <span className="about-tile__icon">{icon}</span>
        <Meta>{label}</Meta>
      </Flex>
      {status === "loading" && <SkeletonLines lines={2} />}
      {status === "error" && (
        <RetryBlock compact error={error} subject={subject} onRetry={onRetry} />
      )}
      {status === "ready" && (
        <Flex direction="column" gap="xxs">
          <BodyStrong className="about-tile__value">{value ?? "—"}</BodyStrong>
          {sub && <Meta>{sub}</Meta>}
        </Flex>
      )}
    </Flex>
  );
}
