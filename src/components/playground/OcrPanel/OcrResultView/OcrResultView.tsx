import { Textarea } from "@fluentui/react-components";
import type { OcrResult } from "../../../../types";
import { ocrCopyableText } from "../../../../utils/ocr";
import { OCR_EMPTY_MESSAGE, OCR_RESULT_TITLE } from "../../../../utils/ocrText";
import { Flex } from "../../../ui/Flex/Flex";
import { MarkdownContent } from "../../../ui/MarkdownContent/MarkdownContent";
import { Meta } from "../../../ui/Typography/Typography";
import "./OcrResultView.css";

interface OcrResultViewProps {
  result: OcrResult;
  /** Shows the text as rendered Markdown instead of the plain text field. */
  showMarkdown: boolean;
}

/**
 * The recognised text of a finished job, read-only. It fills its pane and scrolls inside it. Copy and Save always use
 * the raw text, whichever view is shown.
 */
export function OcrResultView({ result, showMarkdown }: OcrResultViewProps) {
  const text = ocrCopyableText(result);

  return (
    <Flex direction="column" gap="xs" grow className="ocr-result-view">
      {showMarkdown ? (
        <section className="ocr-result-view__markdown" aria-label={OCR_RESULT_TITLE}>
          <MarkdownContent>{text}</MarkdownContent>
        </section>
      ) : (
        <Textarea
          className="ocr-result-view__text"
          aria-label={OCR_RESULT_TITLE}
          readOnly
          resize="none"
          value={text}
        />
      )}
      {text === "" && <Meta>{OCR_EMPTY_MESSAGE}</Meta>}
    </Flex>
  );
}
