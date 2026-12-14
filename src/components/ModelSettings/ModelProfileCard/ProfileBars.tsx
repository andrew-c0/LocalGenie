import type { StoredModelSettings } from "../../../types";
import { contextLimit, profileContextWindow, replyLimit } from "../../../utils/modelProfile";
import type { ModelEngine } from "../../../utils/modelSettings";
import { Flex } from "../../ui/Flex/Flex";
import { ProfileLimitBar } from "./ProfileLimitBar";

interface ProfileBarsProps {
  settings: StoredModelSettings;
  engine: ModelEngine;
  nativeContext: number | null;
}

/** The context window against the model's maximum, and the longest reply against the window. */
export function ProfileBars({ settings, engine, nativeContext }: ProfileBarsProps) {
  const windowTokens = profileContextWindow(engine, settings, nativeContext);
  return (
    <Flex direction="column" gap="s">
      <ProfileLimitBar
        label="Context window"
        figure={contextLimit(engine, settings, nativeContext)}
      />
      <ProfileLimitBar
        label="Longest reply"
        figure={replyLimit(settings.maxTokens, windowTokens)}
      />
    </Flex>
  );
}
