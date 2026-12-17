import {
  ArrowMaximizeRegular,
  BeakerRegular,
  ImageEditRegular,
  ImageSparkleRegular,
  ScanTextRegular,
  Speaker2Regular,
} from "@fluentui/react-icons";
import { createElement } from "react";
import { OCR_TAB_LABEL } from "../utils/ocrText";
import { SD_CPP_RUNTIME_ID } from "../utils/playground";
import { SHERPA_RUNTIME_ID } from "../utils/speech";
import { UPSCALE_TAB_LABEL } from "../utils/upscaleText";
import type { RouteMeta } from "./routeMeta";

// Route metadata for the Playground section: image, upscaling, OCR and audio tools.

export const PLAYGROUND_ROUTE: RouteMeta = {
  id: "playground",
  path: "/playground",
  title: "Playground",
  icon: createElement(BeakerRegular),
  description: "Image, speech, upscaling and OCR tools.",
  children: [
    {
      id: "playground-text-to-image",
      path: "/playground/text-to-image",
      title: "Text to image",
      icon: createElement(ImageSparkleRegular),
      description: "Generate an image from a text prompt with stable-diffusion.cpp.",
      needs: SD_CPP_RUNTIME_ID,
    },
    {
      id: "playground-image-to-image",
      path: "/playground/image-to-image",
      title: "Image to image",
      icon: createElement(ImageEditRegular),
      description: "Redraw a picture from a prompt, or edit it with instructions.",
      needs: SD_CPP_RUNTIME_ID,
    },
    {
      id: "playground-image-upscaling",
      path: "/playground/image-upscaling",
      title: UPSCALE_TAB_LABEL,
      icon: createElement(ArrowMaximizeRegular),
      description: "Enlarge a picture 4x with an upscaling model, on the CPU.",
      needs: SD_CPP_RUNTIME_ID,
    },
    {
      id: "playground-ocr",
      path: "/playground/ocr",
      title: OCR_TAB_LABEL,
      icon: createElement(ScanTextRegular),
      description: "Read the text in a picture with a vision-language model.",
      needs: "cli",
    },
    {
      id: "playground-audio",
      path: "/playground/audio",
      title: "Audio",
      icon: createElement(Speaker2Regular),
      description:
        "Transcribe speech, speak text aloud, or clean up or split a recording, on the CPU.",
      needs: SHERPA_RUNTIME_ID,
    },
  ],
};
