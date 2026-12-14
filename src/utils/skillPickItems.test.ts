import { describe, expect, it } from "vitest";
import type { DispatchSkill } from "../types";
import { SKILL_OFF_REASON, skillPickItems } from "./skillPickItems";

function skill(id: string, enabled: boolean, description = ""): DispatchSkill {
  return {
    id,
    name: `Skill ${id}`,
    description,
    body: "Steps.",
    enabled,
    createdAt: 0,
    updatedAt: 0,
  };
}

describe("skillPickItems", () => {
  const skills = [skill("a", true, "  Plans  "), skill("b", false), skill("c", true)];

  it("ticks only the picked skills that are on", () => {
    const items = skillPickItems(skills, ["a", "b"]);
    expect(items.map((item) => item.checked)).toEqual([true, false, false]);
  });

  it("gives a skill that is off in Settings its reason and no tick", () => {
    const off = skillPickItems(skills, ["b"])[1];
    expect(off).toMatchObject({ available: false, checked: false, reason: SKILL_OFF_REASON });
  });

  it("trims the description, and reads an empty one as none", () => {
    const items = skillPickItems(skills, []);
    expect(items[0]?.description).toBe("Plans");
    expect(items[2]?.description).toBeNull();
  });

  it("gives no group, so the list is flat", () => {
    expect(skillPickItems(skills, []).every((item) => item.group === null)).toBe(true);
  });
});
