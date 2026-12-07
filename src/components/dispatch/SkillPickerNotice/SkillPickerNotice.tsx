import { Button } from "@fluentui/react-components";
import { Flex } from "../../ui/Flex/Flex";
import { Meta } from "../../ui/Typography/Typography";

interface SkillPickerNoticeProps {
  message: string;
  /** Technical text kept for the reader: shown as the message's tooltip. */
  detail?: string;
  actionLabel: string;
  onAction: () => void;
  /** A quiet link-style action (for example opening Settings) or a normal one (Try again). */
  actionAppearance?: "secondary" | "subtle";
}

/** One line in the skills chip's panel when the skills cannot be picked: a message and one action. */
export function SkillPickerNotice({
  message,
  detail,
  actionLabel,
  onAction,
  actionAppearance = "secondary",
}: SkillPickerNoticeProps) {
  return (
    <Flex align="center" gap="s" wrap>
      <Meta title={detail}>{message}</Meta>
      <Button size="small" appearance={actionAppearance} onClick={onAction}>
        {actionLabel}
      </Button>
    </Flex>
  );
}
