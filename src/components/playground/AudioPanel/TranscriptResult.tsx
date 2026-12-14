import { Textarea } from "@fluentui/react-components";
import type { SpeechResult } from "../../../types";
import { transcriptText } from "../../../utils/audioTask";
import { TRANSCRIBE_RESULT_TITLE } from "../../../utils/audioText";
import { NO_SPEECH_MESSAGE } from "../../../utils/speechText";
import { Meta } from "../../ui/Typography/Typography";
import { AudioResultFrame } from "./AudioResultFrame";

interface TranscriptResultProps {
  result: SpeechResult;
}

/** The last transcription: the transcript in a read-only field. Copy is in the composer's button row. */
export function TranscriptResult({ result }: TranscriptResultProps) {
  const text = transcriptText(result);

  return (
    <AudioResultFrame title={TRANSCRIBE_RESULT_TITLE} result={result}>
      <Textarea aria-label="Transcript" readOnly resize="vertical" rows={8} value={text} />
      {text === "" && <Meta>{NO_SPEECH_MESSAGE}</Meta>}
    </AudioResultFrame>
  );
}
