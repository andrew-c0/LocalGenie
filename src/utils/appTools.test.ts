import { describe, expect, it } from "vitest";
import type { ToolSpec } from "../types";
import { APP_TOOLS, ASK_USER_SPEC, withAppTools } from "./appTools";
import { ASK_USER } from "./askUser";
import { defaultChatState, readsFiles, toolStateChoices } from "./toolAccess";

function spec(name: string): ToolSpec {
  return { id: name, name, description: "", parameters: {}, risk: "read", source: "native" };
}

describe("withAppTools", () => {
  it("adds the app's tools after the registry's", () => {
    expect(withAppTools([spec("read_text_file")]).map((tool) => tool.name)).toEqual([
      "read_text_file",
      ASK_USER,
    ]);
  });

  it("keeps a registry entry as it is, and does not add the app tool twice", () => {
    const registry = { ...spec(ASK_USER), description: "from the backend" };
    const merged = withAppTools([registry]);
    expect(merged).toEqual([registry]);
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
