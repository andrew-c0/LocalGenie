import { Button, Spinner } from "@fluentui/react-components";
import { PlugConnectedRegular } from "@fluentui/react-icons";
import { useMemo } from "react";
import { useLiveSystemMemory } from "../../../hooks/useLiveSystemMemory";
import { useChatStore } from "../../../stores/chatStore";
import { useModelStore } from "../../../stores/modelStore";
import { formatGigabytes } from "../../../utils/format";
import {
  lastReplyTokensPerSec,
  loadedFactsLineOf,
  loadedModelOf,
  memoryUseOf,
} from "../../../utils/overviewPc";
import { Flex } from "../../ui/Flex/Flex";
import { ProgressBar } from "../../ui/ProgressBar/ProgressBar";
import { SurfaceCard } from "../../ui/SurfaceCard/SurfaceCard";
import { Body, BodyStrong, Meta, SectionTitle } from "../../ui/Typography/Typography";
import "./ThisPcCard.css";

/**
 * The loaded model, its compute unit and precision, the last reply's speed, and the memory in use, with the button that
 * opens the model selector. The memory is read live, but not through the sidebar's sampler, so the two do not poll the
 * same probe. The model line waits for the startup read, so "No model loaded" never flashes.
 */
export function ThisPcCard() {
  const setSelectorOpen = useModelStore((s) => s.setSelectorOpen);
  const startupRead = useModelStore((s) => s.startupRead);
  const models = useModelStore((s) => s.models);
  const loaded = useModelStore((s) => s.serverStatus.models);
  const activeModelId = useModelStore((s) => s.activeModelId);
  const loadedCompute = useModelStore((s) => s.loadedCompute);
  const compute = useModelStore((s) => s.compute);
  const sessions = useChatStore((s) => s.sessions);
  const memory = memoryUseOf(useLiveSystemMemory());

  const model = loadedModelOf(loaded, activeModelId, models);
  const modelKey = model?.key ?? null;
  // The reply scan reads every message, so it runs again only when the conversations or the model change.
  const tokensPerSec = useMemo(
    () => (modelKey === null ? null : lastReplyTokensPerSec(sessions, modelKey)),
    [sessions, modelKey],
  );
  const facts = model
    ? loadedFactsLineOf(loadedCompute ?? compute, model.precision, tokensPerSec)
    : "";

  return (
    <Flex as="section" direction="column" gap="s" aria-label="This PC">
      <SectionTitle>This PC</SectionTitle>
      <SurfaceCard>
        <Flex direction="column" gap="s" className="this-pc">
          {!startupRead && (
            <Flex align="center" gap="s">
              <Spinner size="tiny" />
              <Meta>Reading the loaded model…</Meta>
            </Flex>
          )}
          {startupRead && model === null && <Body>No model loaded</Body>}
          {startupRead && model !== null && (
            <Flex direction="column" gap="xxs" className="this-pc__model">
              <Flex align="center" gap="s">
                <span className="this-pc__icon" aria-hidden="true">
                  <PlugConnectedRegular />
                </span>
                <BodyStrong as="span" truncate title={model.name}>
                  {model.name}
                </BodyStrong>
              </Flex>
              {facts && <Meta truncate>{facts}</Meta>}
            </Flex>
          )}
          {memory && (
            <Flex direction="column" gap="xs">
              <Flex justify="between" align="center">
                <Meta>Memory</Meta>
                <Meta>{`${formatGigabytes(memory.usedBytes)} / ${formatGigabytes(memory.totalBytes)}`}</Meta>
              </Flex>
              <ProgressBar value={memory.percent} label="Memory in use" />
            </Flex>
          )}
          {/* Fluent's button keeps its own width; this wrapper lets it fill the card. */}
          <div className="this-pc__switch">
            <Button appearance="secondary" onClick={() => setSelectorOpen(true)}>
              Switch model
            </Button>
          </div>
        </Flex>
      </SurfaceCard>
    </Flex>
  );
}
