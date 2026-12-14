import { Button } from "@fluentui/react-components";
import { DismissRegular, DocumentRegular } from "@fluentui/react-icons";
import type { SpeechAudioInput } from "../../../../types";
import { FileNameText } from "../../../ui/FileNameText/FileNameText";
import "./AudioChip.css";

interface AudioChipProps {
  clip: SpeechAudioInput;
  /** The remove button is shown only while the clip can change: not while a job runs. */
  canRemove: boolean;
  onRemove: () => void;
}

/**
 * The input clip as a removable chip in the composer, one line high like the attach button: its name, and the x that
 * removes it while the clip can change. The stage shows the player. The voice reference chip is this chip too.
 */
export function AudioChip({ clip, canRemove, onRemove }: AudioChipProps) {
  return (
    <div className="audio-chip">
      <DocumentRegular aria-hidden />
      <FileNameText name={clip.audioName} />
      {canRemove && (
        <Button
          appearance="subtle"
          size="small"
          className="audio-chip__remove"
          icon={<DismissRegular />}
          onClick={onRemove}
          aria-label={`Remove ${clip.audioName}`}
          title="Remove audio"
        />
      )}
    </div>
  );
}
