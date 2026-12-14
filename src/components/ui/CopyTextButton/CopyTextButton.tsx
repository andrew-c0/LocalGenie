import { Button } from "@fluentui/react-components";
import { CopyRegular } from "@fluentui/react-icons";
import { copyText } from "../../../utils/clipboard";
import { errorMessage } from "../../../utils/errorMessage";
import { toast } from "../../../utils/toast";

interface CopyTextButtonProps {
  /** The text to copy. Null while it is not known yet; the button is then disabled. */
  text: string | null;
}

/** A Copy button for a card or an expander header. A failed copy says why in a toast. */
export function CopyTextButton({ text }: CopyTextButtonProps) {
  const copy = () => {
    if (text === null) return;
    copyText(text).catch((err: unknown) => toast.error("Could not copy", errorMessage(err)));
  };

  return (
    <Button appearance="secondary" icon={<CopyRegular />} disabled={text === null} onClick={copy}>
      Copy
    </Button>
  );
}
