import { MessageBar, MessageBarBody } from "@fluentui/react-components";

/**
 * The note on the image pages (text to image, image to image, upscaling), shown above the composer next to the
 * generate action. It is calm information, not a blocking warning.
 */
export function ImagePowerNotice() {
  return (
    <MessageBar intent="info">
      <MessageBarBody>
        Image generation heats the device and drains the battery faster.
      </MessageBarBody>
    </MessageBar>
  );
}
