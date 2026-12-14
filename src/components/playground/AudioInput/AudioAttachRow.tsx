import { Button } from "@fluentui/react-components";
import { AttachRegular } from "@fluentui/react-icons";
import type { SpeechAudioInput } from "../../../types";
import { CHOOSE_WAV_LABEL } from "../../../utils/audioText";
import { AudioChip } from "./AudioChip/AudioChip";

interface AudioAttachRowProps {
  /** A clip can be chosen now: the task takes audio and nothing is running or recording. */
  canChoose: boolean;
  /** The input clip, or null when there is none to show. */
  clip: SpeechAudioInput | null;
  canRemove: boolean;
  onChoose: () => void;
  onRemove: () => void;
}

/** The composer's attachment row for the Audio tool, like the picture tools': the paper clip, then the clip's chip. */
export function AudioAttachRow({
  canChoose,
  clip,
  canRemove,
  onChoose,
  onRemove,
}: AudioAttachRowProps) {
  return (
    <>
      {canChoose && (
        <Button
          appearance="secondary"
          icon={<AttachRegular />}
          aria-label={CHOOSE_WAV_LABEL}
          title={CHOOSE_WAV_LABEL}
          onClick={onChoose}
        />
      )}
      {clip && <AudioChip clip={clip} canRemove={canRemove} onRemove={onRemove} />}
    </>
  );
}
