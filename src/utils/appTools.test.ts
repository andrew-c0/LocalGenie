import { describe, expect, it } from "vitest";
import type { ToolSpec } from "../types";
import {
  APP_TOOLS,
  ASK_USER_SPEC,
  EDIT_IMAGE_SPEC,
  EDIT_IMAGE_TOOL,
  GENERATE_IMAGE_SPEC,
  GENERATE_IMAGE_TOOL,
  isAppTool,
  OCR_TOOL_MODES,
  READ_TEXT_IMAGE_SPEC,
  READ_TEXT_IMAGE_TOOL,
  SPEAK_TEXT_SPEC,
  SPEAK_TEXT_TOOL,
  TRANSCRIBE_AUDIO_SPEC,
  TRANSCRIBE_AUDIO_TOOL,
  UPSCALE_IMAGE_SPEC,
  UPSCALE_IMAGE_TOOL,
  withAppTools,
} from "./appTools";
import { ASK_USER } from "./askUser";
import { dispatchDefaultState } from "./dispatchTools";
import { defaultChatState, readsFiles, toolStateChoices } from "./toolAccess";
import { toolCategoryOf } from "./toolCategories";

/** The Playground tools, all in the Media category. */
const MEDIA_TOOLS = [
  GENERATE_IMAGE_TOOL,
  EDIT_IMAGE_TOOL,
  UPSCALE_IMAGE_TOOL,
  SPEAK_TEXT_TOOL,
  TRANSCRIBE_AUDIO_TOOL,
  READ_TEXT_IMAGE_TOOL,
];

describe("the Playground app tools", () => {
  it("are Off in a chat and in Dispatch until the user turns them on", () => {
    for (const name of MEDIA_TOOLS) {
      expect(defaultChatState(name)).toBe("off");
      expect(dispatchDefaultState(name)).toBe("off");
    }
  });

  it("read no files, so they are not described as file tools", () => {
    expect(readsFiles(GENERATE_IMAGE_SPEC)).toBe(false);
    expect(readsFiles(SPEAK_TEXT_SPEC)).toBe(false);
  });

  it("transcribe_audio, read_text_from_image, edit_image and upscale_image read a file in the allowed folders, so they are file tools", () => {
    expect(readsFiles(TRANSCRIBE_AUDIO_SPEC)).toBe(true);
    expect(readsFiles(READ_TEXT_IMAGE_SPEC)).toBe(true);
    expect(readsFiles(EDIT_IMAGE_SPEC)).toBe(true);
    expect(readsFiles(UPSCALE_IMAGE_SPEC)).toBe(true);
  });

  it("sit in the Media category together", () => {
    for (const name of MEDIA_TOOLS) {
      expect(toolCategoryOf(name).id).toBe("media");
    }
  });

  it("edit_image takes a path and a prompt, both required, and an optional negative prompt and strength", () => {
    expect(EDIT_IMAGE_SPEC.parameters).toMatchObject({
      properties: {
        path: { type: "string" },
        prompt: { type: "string" },
        negative_prompt: { type: "string" },
        strength: { type: "number", minimum: 0, maximum: 1 },
      },
      required: ["path", "prompt"],
    });
  });

  it("upscale_image takes only a path, which is required", () => {
    expect(UPSCALE_IMAGE_SPEC.parameters).toMatchObject({
      properties: { path: { type: "string" } },
      required: ["path"],
    });
    expect(Object.keys(UPSCALE_IMAGE_SPEC.parameters.properties ?? {})).toEqual(["path"]);
  });

  it("take a path argument, which is required", () => {
    expect(TRANSCRIBE_AUDIO_SPEC.parameters).toMatchObject({
      properties: { path: { type: "string" } },
      required: ["path"],
    });
    expect(READ_TEXT_IMAGE_SPEC.parameters).toMatchObject({
      properties: { path: { type: "string" } },
      required: ["path"],
    });
  });

  it("offer the OCR reading modes as an enum, and leave the mode optional", () => {
    expect(READ_TEXT_IMAGE_SPEC.parameters).toMatchObject({
      properties: { mode: { type: "string", enum: [...OCR_TOOL_MODES] } },
    });
    expect(READ_TEXT_IMAGE_SPEC.parameters).toMatchObject({ required: ["path"] });
  });
});

function spec(name: string): ToolSpec {
  return { id: name, name, description: "", parameters: {}, risk: "read", source: "native" };
}

describe("withAppTools", () => {
  it("adds the app's tools after the registry's", () => {
    expect(withAppTools([spec("read_text_file")]).map((tool) => tool.name)).toEqual([
      "read_text_file",
      ASK_USER,
      GENERATE_IMAGE_TOOL,
      EDIT_IMAGE_TOOL,
      UPSCALE_IMAGE_TOOL,
      SPEAK_TEXT_TOOL,
      TRANSCRIBE_AUDIO_TOOL,
      READ_TEXT_IMAGE_TOOL,
    ]);
  });

  it("keeps a registry entry as it is, and does not add the app tool twice", () => {
    const registry = { ...spec(ASK_USER), description: "from the backend" };
    const merged = withAppTools([registry]);
    expect(merged).toEqual([
      registry,
      GENERATE_IMAGE_SPEC,
      EDIT_IMAGE_SPEC,
      UPSCALE_IMAGE_SPEC,
      SPEAK_TEXT_SPEC,
      TRANSCRIBE_AUDIO_SPEC,
      READ_TEXT_IMAGE_SPEC,
    ]);
  });

  it("knows the app's tools by name", () => {
    expect(isAppTool(GENERATE_IMAGE_TOOL)).toBe(true);
    expect(isAppTool(READ_TEXT_IMAGE_TOOL)).toBe(true);
    expect(isAppTool("read_text_file")).toBe(false);
  });

  it("returns every app tool when the registry is empty", () => {
    expect(withAppTools([])).toEqual(APP_TOOLS);
  });
});

describe("the ask_user app tool", () => {
  it("is a read tool that is not counted as reading files", () => {
    expect(ASK_USER_SPEC).toMatchObject({ name: ASK_USER, risk: "read", source: "native" });
    expect(readsFiles(ASK_USER_SPEC)).toBe(false);
  });

  it("is On in a chat when nothing is saved", () => {
    expect(defaultChatState(ASK_USER)).toBe("on");
  });

  it("offers On and Off in settings, never Request approval", () => {
    expect(toolStateChoices(ASK_USER)).toEqual(["off", "on"]);
    expect(toolStateChoices("read_text_file")).toEqual(["off", "ask", "on"]);
  });
});
