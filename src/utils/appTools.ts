import type { OcrMode, ToolSpec } from "../types";
import { ASK_MAX_OPTIONS, ASK_MIN_OPTIONS, ASK_USER } from "./askUser";

/**
 * The tools the app itself provides. They join the registry list from the backend and are run in the app: the
 * backend never sees their calls. A tool the registry already lists keeps its registry entry.
 */
export const ASK_USER_SPEC: ToolSpec = {
  id: ASK_USER,
  name: ASK_USER,
  description:
    "Ask the user a question and show 2 to 4 answers as buttons they can click. Use it instead of writing a question in your reply whenever you need the user's decision, preference, confirmation or a fact you do not have: for example which option to pick, whether to go ahead, or a missing detail such as a place, a date or a format. Ask before you do work that depends on the answer; do not guess. Do not use it for questions a tool can answer. The user may also type their own answer. Your reply ends when you call this, and the answer comes as the user's next message.",
  parameters: {
    type: "object",
    properties: {
      question: {
        type: "string",
        description: "The question, in full, as you would ask it in your reply.",
      },
      options: {
        type: "array",
        items: { type: "string" },
        minItems: ASK_MIN_OPTIONS,
        maxItems: ASK_MAX_OPTIONS,
        description:
          "2 to 4 short, distinct answers the user is likely to pick, most likely first.",
      },
    },
    required: ["question", "options"],
  },
  risk: "read",
  source: "native",
};

export const GENERATE_IMAGE_TOOL = "generate_image";
export const SPEAK_TEXT_TOOL = "speak_text";

/** The app tool that draws a picture with the Playground's image model. */
export const GENERATE_IMAGE_SPEC: ToolSpec = {
  id: GENERATE_IMAGE_TOOL,
  name: GENERATE_IMAGE_TOOL,
  description:
    "Draw a picture from a text prompt with the Playground's image model, and save it as a file. The user sees the picture; you do not, so the result only gives its size and file path. Use it when the user asks for a picture, drawing, illustration or image. Write the prompt concretely: the subject, the style, the setting and the lighting. Generation can take several minutes.",
  parameters: {
    type: "object",
    properties: {
      prompt: {
        type: "string",
        description: "What the picture shows, in full.",
      },
      negative_prompt: {
        type: "string",
        description:
          "What the picture must not show. Ignored by a model that has no negative prompt.",
      },
      width: {
        type: "integer",
        minimum: 64,
        maximum: 2048,
        description: "Width in pixels, a multiple of 8. Leave out to use the model's default size.",
      },
      height: {
        type: "integer",
        minimum: 64,
        maximum: 2048,
        description:
          "Height in pixels, a multiple of 8. Leave out to use the model's default size.",
      },
    },
    required: ["prompt"],
  },
  risk: "read",
  source: "native",
};

/** The app tool that reads text aloud with the Playground's text to speech model. */
export const SPEAK_TEXT_SPEC: ToolSpec = {
  id: SPEAK_TEXT_TOOL,
  name: SPEAK_TEXT_TOOL,
  description:
    "Read text aloud with the Playground's text to speech model, and save it as a WAV file. The user hears the speech; you do not, so the result only gives its length and file path. Use it when the user asks to hear something read aloud. The voice and speed come from the settings.",
  parameters: {
    type: "object",
    properties: {
      text: {
        type: "string",
        description: "The words to speak, in full, as plain text.",
      },
    },
    required: ["text"],
  },
  risk: "read",
  source: "native",
};

export const TRANSCRIBE_AUDIO_TOOL = "transcribe_audio";

/** The app tool that writes down the speech in a WAV file with the Playground's speech to text model. */
export const TRANSCRIBE_AUDIO_SPEC: ToolSpec = {
  id: TRANSCRIBE_AUDIO_TOOL,
  name: TRANSCRIBE_AUDIO_TOOL,
  description:
    'Transcribe the speech in a WAV file with the Playground\'s speech to text model, and return the words as text. Only WAV files can be transcribed. The file must be in a folder the user allowed for file tools, or be an audio file attached to this conversation, or a file a tool of this conversation saved (for example the result of speak_text). Give the full path of the file. An attached audio file\'s path is given in its message as "[Attached audio: ... at <path>]" or "[Attached audio: ..., saved at <path>.]": pass that exact path, or the file\'s name. Transcribing a long recording can take minutes.',
  parameters: {
    type: "object",
    properties: {
      path: {
        type: "string",
        description: "The full path of the WAV file to transcribe.",
      },
    },
    required: ["path"],
  },
  risk: "read",
  source: "native",
};

export const READ_TEXT_IMAGE_TOOL = "read_text_from_image";

/** The reading modes a `read_text_from_image` call may ask for. The picked OCR model must offer the one asked for. */
export const OCR_TOOL_MODES: readonly OcrMode[] = ["text", "table"];

/** The app tool that reads the text in a PNG or JPG picture with the Playground's OCR model. */
export const READ_TEXT_IMAGE_SPEC: ToolSpec = {
  id: READ_TEXT_IMAGE_TOOL,
  name: READ_TEXT_IMAGE_TOOL,
  description:
    'Read the text in a PNG or JPG picture with the Playground\'s OCR model, and return it as text. Only PNG and JPG pictures can be read. The picture must be in a folder the user allowed for file tools, or be a picture attached to this conversation, or a picture a tool of this conversation made (for example the result of generate_image). Give the full path of the picture. An attached picture\'s path is given in its message as "[Attached image: ... at <path>]" or "[Attached image: ..., saved at <path>.]": pass that exact path, or the picture\'s file name. Reading a large page can take minutes.',
  parameters: {
    type: "object",
    properties: {
      path: {
        type: "string",
        description: "The full path of the PNG or JPG picture to read.",
      },
      mode: {
        type: "string",
        enum: [...OCR_TOOL_MODES],
        description:
          "text reads the picture as plain text; table reads a table as rows. Leave out for the model's default.",
      },
    },
    required: ["path"],
  },
  risk: "read",
  source: "native",
};

/** The app's own tools, in the order they are listed. */
export const APP_TOOLS: readonly ToolSpec[] = [
  ASK_USER_SPEC,
  GENERATE_IMAGE_SPEC,
  SPEAK_TEXT_SPEC,
  TRANSCRIBE_AUDIO_SPEC,
  READ_TEXT_IMAGE_SPEC,
];

/** True for a tool the app runs itself (see `APP_TOOLS`). */
export function isAppTool(name: string): boolean {
  return APP_TOOLS.some((tool) => tool.name === name);
}

/** The registry list with the app's own tools added after it. A tool the registry already lists is not added twice. */
export function withAppTools(registry: ToolSpec[]): ToolSpec[] {
  const listed = new Set(registry.map((tool) => tool.name));
  return [...registry, ...APP_TOOLS.filter((tool) => !listed.has(tool.name))];
}
