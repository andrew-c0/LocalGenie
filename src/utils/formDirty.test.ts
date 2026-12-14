import { describe, expect, it } from "vitest";
import { mcpDraftChanged, memoryDraftChanged, skillDraftChanged } from "./formDirty";
import type { McpDraft } from "./mcpServers";

const BASE_DRAFT: McpDraft = {
  name: "files",
  transport: "stdio",
  command: "npx",
  argsText: "server",
  cwd: "",
  env: [{ id: "a", key: "TOKEN", value: "1" }],
  url: "",
  headers: [],
};

describe("memoryDraftChanged", () => {
  it("is unchanged when the text matches the saved text, ignoring the ends", () => {
    expect(memoryDraftChanged("Likes tea", "Likes tea")).toBe(false);
    expect(memoryDraftChanged("Likes tea", "  Likes tea \n")).toBe(false);
  });

  it("is changed when the text differs, and a new entry is changed once it has text", () => {
    expect(memoryDraftChanged("Likes tea", "Likes coffee")).toBe(true);
    expect(memoryDraftChanged("", "")).toBe(false);
    expect(memoryDraftChanged("", "A fact")).toBe(true);
  });
});

describe("skillDraftChanged", () => {
  const saved = { name: "Mail", description: "Reads mail", body: "1. open" };

  it("is unchanged when all three fields match", () => {
    expect(skillDraftChanged(saved, { ...saved })).toBe(false);
  });

  it("is changed when any one field differs", () => {
    expect(skillDraftChanged(saved, { ...saved, name: "Post" })).toBe(true);
    expect(skillDraftChanged(saved, { ...saved, description: "" })).toBe(true);
    expect(skillDraftChanged(saved, { ...saved, body: "1. open\n2. read" })).toBe(true);
  });

  it("treats a new skill's empty fields as unchanged", () => {
    const empty = { name: "", description: "", body: "" };
    expect(skillDraftChanged(empty, empty)).toBe(false);
  });
});

describe("mcpDraftChanged", () => {
  it("is unchanged for a copy with other row ids", () => {
    const copy: McpDraft = { ...BASE_DRAFT, env: [{ id: "zz", key: "TOKEN", value: "1" }] };
    expect(mcpDraftChanged(BASE_DRAFT, copy)).toBe(false);
  });

  it("is changed when a field or a row's value changes", () => {
    expect(mcpDraftChanged(BASE_DRAFT, { ...BASE_DRAFT, command: "uvx" })).toBe(true);
    expect(
      mcpDraftChanged(BASE_DRAFT, { ...BASE_DRAFT, env: [{ id: "a", key: "TOKEN", value: "2" }] }),
    ).toBe(true);
  });

  it("is changed when a row is added or removed", () => {
    expect(mcpDraftChanged(BASE_DRAFT, { ...BASE_DRAFT, env: [] })).toBe(true);
    expect(
      mcpDraftChanged(BASE_DRAFT, {
        ...BASE_DRAFT,
        headers: [{ id: "h", key: "X", value: "y" }],
      }),
    ).toBe(true);
  });
});
