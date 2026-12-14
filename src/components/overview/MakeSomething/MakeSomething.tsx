import { Tooltip } from "@fluentui/react-components";
import {
  ImageSparkleRegular,
  MicRegular,
  ScanTextRegular,
  Speaker2Regular,
} from "@fluentui/react-icons";
import type { ReactElement } from "react";
import { useNavigate } from "react-router-dom";
import { audioTaskUrl } from "../../../utils/audioTask";
import { Flex } from "../../ui/Flex/Flex";
import { Body, SectionTitle } from "../../ui/Typography/Typography";
import "./MakeSomething.css";

interface Tile {
  /** The short label on the tile. */
  label: string;
  /** The full name, in the tooltip and the description. */
  fullName: string;
  icon: ReactElement;
  path: string;
}

const TILES: Tile[] = [
  {
    label: "Image",
    fullName: "Text to image",
    icon: <ImageSparkleRegular />,
    path: "/playground/text-to-image",
  },
  {
    label: "Listen",
    fullName: "Speech to text",
    icon: <MicRegular />,
    path: audioTaskUrl("transcribe"),
  },
  {
    label: "Speak",
    fullName: "Text to speech",
    icon: <Speaker2Regular />,
    path: audioTaskUrl("speak"),
  },
  {
    label: "OCR",
    fullName: "Read the text in a picture (OCR)",
    icon: <ScanTextRegular />,
    path: "/playground/ocr",
  },
];

/** Four Playground tools as tiles. Each tile opens its tool; the tooltip gives the full name. */
export function MakeSomething() {
  const navigate = useNavigate();
  return (
    <Flex as="section" direction="column" gap="s" aria-label="Make something">
      <SectionTitle>Make something</SectionTitle>
      <div className="make-something">
        {TILES.map((tile) => (
          <Tooltip key={tile.path} content={tile.fullName} relationship="description" withArrow>
            <button
              type="button"
              className="make-something__tile"
              onClick={() => navigate(tile.path)}
            >
              <span className="make-something__icon" aria-hidden="true">
                {tile.icon}
              </span>
              <Body as="span" className="make-something__label">
                {tile.label}
              </Body>
            </button>
          </Tooltip>
        ))}
      </div>
    </Flex>
  );
}
