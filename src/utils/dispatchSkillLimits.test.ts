import { describe, expect, it } from "vitest";
import type { DispatchSkill } from "../types";
import {
  canAddSkill,
  canAttachSkill,
  charCount,
  SKILL_BODY_MAX_CHARS,
  SKILL_DESCRIPTION_MAX_CHARS,
  SKILL_NAME_MAX_CHARS,
  SKILLS_MAX_ATTACHED,
  SKILLS_MAX_TOTAL,
  sameSkillName,
  skillFieldErrors,
  skillFormIsValid,
} from "./dispatchSkillLimits";

const VALID = { name: "Plan", description: "", body: "1. Plan it." };

function saved(id: string, name: string): DispatchSkill {
  return { id, name, description: "", body: "text", enabled: true, createdAt: 1, updatedAt: 1 };
}

describe("the limits", () => {
  it("mirror the backend's constants", () => {
    expect(SKILL_NAME_MAX_CHARS).toBe(40);
    expect(SKILL_DESCRIPTION_MAX_CHARS).toBe(160);
    expect(SKILL_BODY_MAX_CHARS).toBe(4000);
    expect(SKILLS_MAX_TOTAL).toBe(30);
    expect(SKILLS_MAX_ATTACHED).toBe(8);
  });

  it("count characters, not UTF-16 units", () => {
    expect(charCount("abc")).toBe(3);
    expect(charCount("😀".repeat(40))).toBe(40);
  });
});

describe("skillFieldErrors", () => {
  it("accepts a valid skill", () => {
    expect(skillFormIsValid(skillFieldErrors(VALID))).toBe(true);
  });

  it("needs a name and text", () => {
    const errors = skillFieldErrors({ name: "  ", description: "", body: " " });
    expect(errors.name).toBe("A skill needs a name.");
    expect(errors.body).toBe("A skill needs its text (the steps to follow).");
    expect(skillFormIsValid(errors)).toBe(false);
  });

  it("allows an empty description", () => {
    expect(skillFieldErrors({ ...VALID, description: "" }).description).toBeNull();
  });

  it("limits the name to 40 characters after trimming", () => {
    expect(skillFieldErrors({ ...VALID, name: `  ${"a".repeat(40)}  ` }).name).toBeNull();
    expect(skillFieldErrors({ ...VALID, name: "a".repeat(41) }).name).toBe(
      "A skill name can be at most 40 characters.",
    );
  });

  it("limits the description to 160 characters", () => {
    expect(skillFieldErrors({ ...VALID, description: "d".repeat(160) }).description).toBeNull();
    expect(skillFieldErrors({ ...VALID, description: "d".repeat(161) }).description).toBe(
      "A skill description can be at most 160 characters.",
    );
  });

  it("limits the text to 4,000 characters", () => {
    expect(skillFieldErrors({ ...VALID, body: "b".repeat(4000) }).body).toBeNull();
    expect(skillFieldErrors({ ...VALID, body: "b".repeat(4001) }).body).toBe(
      "A skill's text can be at most 4000 characters.",
    );
  });

  it("refuses a name already used by another skill, ignoring case", () => {
    const skills = [saved("a", "Sort Files")];
    expect(skillFieldErrors({ ...VALID, name: "sort files" }, skills).name).toBe(
      'A skill named "sort files" already exists.',
    );
  });

  it("lets a skill keep its own name when it is edited", () => {
    const skills = [saved("a", "Plan")];
    expect(skillFieldErrors(VALID, skills, "a").name).toBeNull();
    expect(skillFieldErrors(VALID, skills, "other").name).not.toBeNull();
  });
});

describe("sameSkillName", () => {
  it("compares names ignoring case", () => {
    expect(sameSkillName("Plan", "PLAN")).toBe(true);
    expect(sameSkillName("Plan", "Plans")).toBe(false);
  });
});

describe("the counts", () => {
  it("allow a new skill up to 30 saved, and an attach up to 8", () => {
    expect(canAddSkill(29)).toBe(true);
    expect(canAddSkill(30)).toBe(false);
    expect(canAttachSkill(7)).toBe(true);
    expect(canAttachSkill(8)).toBe(false);
  });
});
