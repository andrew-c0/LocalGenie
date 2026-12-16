import { Button } from "@fluentui/react-components";
import type { ImageSize } from "../../../../types";
import { IMAGE_SIZE_STEP } from "../../../../utils/imageSizeBounds";
import { withinPictureLimit } from "../../../../utils/imageSizeLimit";
import { sizeHintText, sizePresetOptions } from "../../../../utils/playground";
import { PICTURE_LIMIT_NOTE } from "../../../../utils/playgroundText";
import { Flex } from "../../../ui/Flex/Flex";
import { Meta } from "../../../ui/Typography/Typography";
import { SizeField } from "./SizeField";

interface ImageSizeSectionProps {
  width: number;
  height: number;
  /** The selected model's default size. Null when no model is selected. */
  nativeSize: ImageSize | null;
  onChange: (patch: Partial<ImageSize>) => void;
  /** Width and height must be multiples of this. Text to image uses 8; edit models use 16. */
  step?: number;
  /** Replaces the native-size hint, e.g. when the size follows an input picture. */
  hint?: string;
}

/**
 * Width and height as typed numbers, the preset sizes and a hint about the model's native size. Every change is
 * reported as the whole size, kept within the picture limit: a typed or preset size over the limit is reduced, with
 * its shape kept, so the form never holds a size the job would not draw.
 */
export function ImageSizeSection({
  width,
  height,
  nativeSize,
  onChange,
  step = IMAGE_SIZE_STEP,
  hint,
}: ImageSizeSectionProps) {
  const presets = sizePresetOptions(nativeSize);
  const changeSize = (patch: Partial<ImageSize>) =>
    onChange(withinPictureLimit({ width, height, ...patch }, step));

  return (
    <Flex direction="column" gap="s">
      <Flex gap="m" wrap align="end">
        <SizeField
          fieldName="Width"
          value={width}
          step={step}
          onCommit={(next) => changeSize({ width: next })}
        />
        <SizeField
          fieldName="Height"
          value={height}
          step={step}
          onCommit={(next) => changeSize({ height: next })}
        />
      </Flex>
      <Flex gap="s" wrap>
        {presets.map((preset) => (
          <Button
            key={preset.label}
            appearance="secondary"
            onClick={() => changeSize({ width: preset.width, height: preset.height })}
          >
            {preset.label}
          </Button>
        ))}
      </Flex>
      <Meta>{hint ?? sizeHintText(nativeSize)}</Meta>
      <Meta>{PICTURE_LIMIT_NOTE}</Meta>
    </Flex>
  );
}
