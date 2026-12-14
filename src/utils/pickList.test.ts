import { describe, expect, it } from "vitest";
import {
  countInUse,
  filterPickItems,
  groupPickItems,
  type PickItem,
  UNAVAILABLE_GROUP_TITLE,
} from "./pickList";

function pick(id: string, overrides: Partial<PickItem> = {}): PickItem {
  return {
    id,
    name: id,
    description: null,
    group: null,
    checked: false,
    available: true,
    reason: null,
    marks: [],
    ...overrides,
  };
}

describe("filterPickItems", () => {
  const items = [
    pick("read", { name: "Read file", description: "Reads a text file", group: "Files" }),
    pick("fetch", { name: "Fetched page", description: "Downloads a web page", group: "Web" }),
  ];

  it("keeps every pick for an empty or blank query", () => {
    expect(filterPickItems(items, "")).toHaveLength(2);
    expect(filterPickItems(items, "   ")).toHaveLength(2);
  });

  it("matches the name, the description and the group, without case", () => {
    expect(filterPickItems(items, "FILE").map((i) => i.id)).toEqual(["read"]);
    expect(filterPickItems(items, "download").map((i) => i.id)).toEqual(["fetch"]);
    expect(filterPickItems(items, "web").map((i) => i.id)).toEqual(["fetch"]);
  });

  it("needs every word of the query to match", () => {
    expect(filterPickItems(items, "read web")).toEqual([]);
    expect(filterPickItems(items, "text file").map((i) => i.id)).toEqual(["read"]);
  });
});

describe("groupPickItems", () => {
  it("groups in the order the groups first appear", () => {
    const groups = groupPickItems([
      pick("a", { group: "Web" }),
      pick("b", { group: "Files" }),
      pick("c", { group: "Web" }),
    ]);
    expect(groups.map((group) => group.title)).toEqual(["Web", "Files"]);
    expect(groups[0]?.items.map((i) => i.id)).toEqual(["a", "c"]);
  });

  it("shows a pick without a group under no heading", () => {
    const groups = groupPickItems([pick("a"), pick("b")]);
    expect(groups).toEqual([{ title: null, items: [pick("a"), pick("b")] }]);
  });

  it("puts every pick that cannot be picked in a last unavailable group", () => {
    const groups = groupPickItems([
      pick("off", { group: "Files", available: false, reason: "Off" }),
      pick("on", { group: "Files" }),
      pick("other", { group: "Web", available: false }),
    ]);
    expect(groups.map((group) => group.title)).toEqual(["Files", UNAVAILABLE_GROUP_TITLE]);
    expect(groups[1]?.items.map((i) => i.id)).toEqual(["off", "other"]);
  });

  it("leaves out an empty group", () => {
    expect(groupPickItems([])).toEqual([]);
  });
});

describe("countInUse", () => {
  it("counts the checked items", () => {
    expect(
      countInUse([pick("a", { checked: true }), pick("b"), pick("c", { checked: true })]),
    ).toBe(2);
  });
});
