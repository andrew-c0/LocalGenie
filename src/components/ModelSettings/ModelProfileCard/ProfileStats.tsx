import { Button } from "@fluentui/react-components";
import { useNavigate } from "react-router-dom";
import { Flex } from "../../ui/Flex/Flex";
import { ProfileStatTile } from "./ProfileStatTile";
import type { ProfileFigures } from "./useProfileFigures";

interface ProfileStatsProps {
  figures: ProfileFigures;
}

/** Speed, first token and memory, side by side. Wraps when the card is narrow. */
export function ProfileStats({ figures }: ProfileStatsProps) {
  const navigate = useNavigate();
  const { speed, firstToken, memory } = figures;
  return (
    <Flex gap="s" wrap>
      <ProfileStatTile
        label="Speed"
        value={speed.value}
        sub={speed.sub}
        action={
          speed.needsBenchmark ? (
            <Button size="small" appearance="secondary" onClick={() => navigate("/benchmarks")}>
              Open Benchmarks
            </Button>
          ) : undefined
        }
      />
      <ProfileStatTile label="First token" value={firstToken.value} sub={firstToken.sub} />
      <ProfileStatTile label="Memory (estimate)" value={memory.value} sub={memory.sub} />
    </Flex>
  );
}
