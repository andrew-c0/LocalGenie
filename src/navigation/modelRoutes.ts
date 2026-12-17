import {
  BeakerRegular,
  BookRegular,
  CloudArrowDownRegular,
  CubeRegular,
  HardDriveRegular,
} from "@fluentui/react-icons";
import { createElement } from "react";
import type { RouteMeta } from "./routeMeta";

// Route metadata for the Models section: installed, Playground, Hugging Face and AI Hub models.

export const MODELS_ROUTE: RouteMeta = {
  id: "models",
  path: "/models",
  title: "Models",
  icon: createElement(CubeRegular),
  description: "Install, browse and manage the models GenieX runs.",
  // No `needs` on any Models page: every page opens without the GenieX CLI. The actions that need the
  // CLI (load, download, delete) are disabled on the page with the reason, not locked here.
  children: [
    {
      id: "models-local",
      path: "/models/local",
      title: "Installed models",
      icon: createElement(HardDriveRegular),
      description: "Models installed on this device, ready to load into GenieX.",
      children: [
        {
          id: "models-local-detail",
          path: "/models/local/:repoId",
          title: "Model",
          icon: createElement(HardDriveRegular),
          description: "One installed model.",
        },
      ],
    },
    {
      id: "models-playground",
      path: "/models/playground",
      title: "Playground models",
      icon: createElement(BeakerRegular),
      description:
        "Image, speech and OCR models for the Playground: the recommended ones, or Hugging Face models for OCR and the image tools, and the speech models of the sherpa-onnx releases.",
      children: [
        {
          id: "models-playground-detail",
          path: "/models/playground/:group/:modelId",
          title: "Model",
          icon: createElement(BeakerRegular),
          description: "One Playground model: its files, starting settings and model card.",
          // The page names the crumb with the model's name once the catalog has loaded.
          titleCrumb: true,
        },
        {
          id: "models-playground-hub-ocr",
          path: "/models/playground/ocr/hub/:repoId",
          title: "Model",
          icon: createElement(CloudArrowDownRegular),
          description: "One Hugging Face model for OCR: its files, its support and its model card.",
          parentQuery: "?source=huggingface&tool=ocr",
        },
        {
          id: "models-playground-hub-text-to-image",
          path: "/models/playground/imageGeneration/hub/:repoId",
          title: "Model",
          icon: createElement(CloudArrowDownRegular),
          description:
            "One Hugging Face model for text to image: its files, its support and its model card.",
          parentQuery: "?source=huggingface&tool=imageGeneration",
        },
        {
          id: "models-playground-hub-image-to-image",
          path: "/models/playground/imageToImage/hub/:repoId",
          title: "Model",
          icon: createElement(CloudArrowDownRegular),
          description:
            "One Hugging Face model for image to image: its files, its support and its model card.",
          parentQuery: "?source=huggingface&tool=imageToImage",
        },
        {
          id: "models-playground-hub-speech",
          path: "/models/playground/stt/hub/:assetName",
          title: "Model",
          icon: createElement(CloudArrowDownRegular),
          description:
            "One speech to text model from the sherpa-onnx releases: its files, its engine and its release page.",
          // The page names the crumb with the model's name once the release list has loaded.
          titleCrumb: true,
          parentQuery: "?source=huggingface&tool=stt",
        },
        {
          id: "models-playground-hub-text-to-speech",
          path: "/models/playground/tts/hub/:assetName",
          title: "Model",
          icon: createElement(CloudArrowDownRegular),
          description:
            "One text to speech model from the sherpa-onnx releases: its files, its engine and its release page.",
          titleCrumb: true,
          parentQuery: "?source=huggingface&tool=tts",
        },
        {
          id: "models-playground-hub-audio-to-audio",
          path: "/models/playground/audioToAudio/hub/:assetName",
          title: "Model",
          icon: createElement(CloudArrowDownRegular),
          description:
            "One clean up or split model from the sherpa-onnx releases: its files, its engine and its release page.",
          titleCrumb: true,
          parentQuery: "?source=huggingface&tool=audioToAudio",
        },
        {
          id: "models-playground-hub-upscale",
          path: "/models/playground/upscale/hub/:fileName",
          title: "Model",
          icon: createElement(CloudArrowDownRegular),
          description:
            "One upscaling model from the Hugging Face repo: its files, its scale and its model card.",
          titleCrumb: true,
          parentQuery: "?source=huggingface&tool=upscale",
        },
      ],
    },
    {
      id: "models-huggingface",
      path: "/models/huggingface",
      title: "Hugging Face",
      icon: createElement(CloudArrowDownRegular),
      description: "Search Hugging Face and download GGUF models to this device.",
      children: [
        {
          id: "models-huggingface-detail",
          path: "/models/huggingface/:repoId",
          title: "Model",
          icon: createElement(CloudArrowDownRegular),
          description: "One Hugging Face model.",
        },
      ],
    },
    {
      id: "models-aihub",
      path: "/models/aihub",
      title: "Qualcomm AI Hub",
      icon: createElement(BookRegular),
      description: "Browse the Qualcomm AI Hub catalog and download its assets.",
      children: [
        {
          id: "models-aihub-detail",
          path: "/models/aihub/:id",
          title: "Model",
          icon: createElement(BookRegular),
          description: "One Qualcomm AI Hub model.",
        },
      ],
    },
  ],
};
