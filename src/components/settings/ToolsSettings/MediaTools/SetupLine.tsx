import { Link } from "@fluentui/react-components";
import { useNavigate } from "react-router-dom";
import { PLAYGROUND_MODELS_LINK } from "../../../../utils/mediaToolSettings";
import { Meta } from "../../../ui/Typography/Typography";

const PLAYGROUND_MODELS_PATH = "/models/playground";

interface SetupLineProps {
  /** The start of the line, for example "Install a text to image model from". */
  lead: string;
}

/** The line a media tool's card shows when no suitable model is installed. The link opens the Playground models. */
export function SetupLine({ lead }: SetupLineProps) {
  const navigate = useNavigate();
  return (
    <Meta>
      {lead}{" "}
      <Link
        href={PLAYGROUND_MODELS_PATH}
        onClick={(event) => {
          event.preventDefault();
          navigate(PLAYGROUND_MODELS_PATH);
        }}
      >
        {PLAYGROUND_MODELS_LINK}
      </Link>
    </Meta>
  );
}
