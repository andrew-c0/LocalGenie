import { Button } from "@fluentui/react-components";
import { AttachRegular } from "@fluentui/react-icons";
import { CHOOSE_WAV_LABEL } from "../../../utils/audioText";

interface AudioAttachButtonProps {
  onChoose: () => void;
}

/** The Audio tool's paper clip, like the picture tools': picks the input clip. */
export function AudioAttachButton({ onChoose }: AudioAttachButtonProps) {
  return (
    <Button
      appearance="secondary"
      icon={<AttachRegular />}
      aria-label={CHOOSE_WAV_LABEL}
      title={CHOOSE_WAV_LABEL}
      onClick={onChoose}
    />
  );
}
