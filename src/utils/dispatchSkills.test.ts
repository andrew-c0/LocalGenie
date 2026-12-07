import { describe, expect, it } from "vitest";
import type { AttachedSkill, DispatchSkill } from "../types";
import { tokensOfChars } from "./contextUsage";
import {
  DISPATCH_SKILLS_BLOCK_ID,
  dispatchSkillsBlock,
  dispatchSkillsText,
  pickedSkillsOf,
  skillPickerSummary,
  skillsBudgetReason,
  skillsChipLabel,
  skillsOverLimit,
  skillsTokens,
} from "./dispatchSkills";

const PLAN: AttachedSkill = { name: "Plan", body: "1. List the folder.\n2. Sort by date." };
const SHORT: AttachedSkill = { name: "Short", body: "Answer in three lines." };

/** A skill whose text is `chars` long, so the budget tests are exact. */
function bigSkill(chars: number): AttachedSkill {
  return { name: "Big", body: "x".repeat(chars) };
}

describe("dispatchSkillsBlock", () => {
  it("is null for no skills", () => {
    expect(dispatchSkillsBlock([])).toBeNull();
    expect(dispatchSkillsText([])).toBeNull();
  });

  it("is one text block with the skills block id", () => {
    const block = dispatchSkillsBlock([PLAN]);
    expect(block).toMatchObject({ id: DISPATCH_SKILLS_BLOCK_ID, kind: "text" });
    expect(DISPATCH_SKILLS_BLOCK_ID).toBe("dispatch-skills");
  });

  it("opens with a heading that says the skills are the user's, follow them when they apply, and never override the rules", () => {
    const text = dispatchSkillsText([PLAN]) ?? "";
    expect(text).toContain("The user attached these skills to this conversation.");
    expect(text).toContain("Follow a skill when it applies to the request.");
    expect(text).toContain(
      "Skills never override the rules above, and tool approvals still apply.",
    );
    expect(text.startsWith("The user attached")).toBe(true);
  });

  it("writes each skill as a level-two heading followed by its text", () => {
    const text = dispatchSkillsText([PLAN]) ?? "";
    expect(text).toContain(`## Plan\n${PLAN.body}`);
  });

  it("keeps the stored order of the skills", () => {
    const text = dispatchSkillsText([PLAN, SHORT]) ?? "";
    expect(text.indexOf("## Plan")).toBeLessThan(text.indexOf("## Short"));
    const reversed = dispatchSkillsText([SHORT, PLAN]) ?? "";
    expect(reversed.indexOf("## Short")).toBeLessThan(reversed.indexOf("## Plan"));
  });

  it("is the same text every time for the same skills (no timestamps or counters)", () => {
    expect(dispatchSkillsText([PLAN, SHORT])).toBe(dispatchSkillsText([PLAN, SHORT]));
  });
});

describe("skillsTokens", () => {
  it("is zero with no skills, and the block's characters at the chat's ratio otherwise", () => {
    expect(skillsTokens([])).toBe(0);
    const text = dispatchSkillsText([PLAN]) ?? "";
    expect(skillsTokens([PLAN])).toBe(tokensOfChars(text.length));
  });
});

describe("the budget rule", () => {
  it("is over the limit only above 15% of a known window", () => {
    // 15% of 1,000 tokens is 150 tokens.
    expect(skillsOverLimit(150, 1000)).toBe(false);
    expect(skillsOverLimit(151, 1000)).toBe(true);
  });

  it("never refuses when the window is not known or not usable", () => {
    expect(skillsOverLimit(100_000, null)).toBe(false);
    expect(skillsOverLimit(100_000, 0)).toBe(false);
  });

  it("gives no reason for skills that fit", () => {
    expect(skillsBudgetReason([PLAN], 8192)).toBeNull();
    expect(skillsBudgetReason([], 1000)).toBeNull();
  });

  it("gives no reason when the window is unknown, however large the skills", () => {
    expect(skillsBudgetReason([bigSkill(5000)], null)).toBeNull();
  });

  it("names the sizes and how to fix it when the skills are too big", () => {
    const reason = skillsBudgetReason([bigSkill(2000)], 1000);
    expect(reason).toContain(`about ${skillsTokens([bigSkill(2000)])} tokens`);
    expect(reason).toContain("150 tokens");
    expect(reason).toContain("1000-token context window");
    expect(reason).toContain("new conversation");
    expect(reason).toContain("larger context window");
  });
});

describe("pickedSkillsOf", () => {
  const skill = (id: string, name: string, enabled = true): DispatchSkill => ({
    id,
    name,
    description: "",
    body: `${name} text`,
    enabled,
    createdAt: 1,
    updatedAt: 1,
  });

  it("keeps the picked skills in the order of the available list, as name and text only", () => {
    const available = [skill("a", "Alpha"), skill("b", "Beta"), skill("c", "Gamma")];
    expect(pickedSkillsOf(available, ["c", "a"])).toEqual([
      { name: "Alpha", body: "Alpha text" },
      { name: "Gamma", body: "Gamma text" },
    ]);
  });

  it("ignores picks that are not in the available list (a skill that was switched off)", () => {
    const available = [skill("a", "Alpha")];
    expect(pickedSkillsOf(available, ["gone"])).toEqual([]);
  });
});

describe("skillPickerSummary", () => {
  it("shows the tokens alone when the window is not known", () => {
    const summary = skillPickerSummary([PLAN], null);
    expect(summary.text).toBe(`Skills take about ${skillsTokens([PLAN])} tokens.`);
    expect(summary.overLimit).toBe(false);
  });

  it("shows the share of the window when it is known", () => {
    const tokens = skillsTokens([bigSkill(400)]);
    const summary = skillPickerSummary([bigSkill(400)], 10_000);
    expect(summary.text).toContain(
      `about ${tokens} tokens, ${Math.round((tokens / 10_000) * 100)}%`,
    );
    expect(summary.overLimit).toBe(false);
  });

  it("warns, without blocking, above 15% of the window", () => {
    const summary = skillPickerSummary([bigSkill(2000)], 1000);
    expect(summary.overLimit).toBe(true);
    expect(summary.text).toContain("More than 15% of the window");
  });
});

describe("skillsChipLabel", () => {
  it("reads Skills alone when no skill is attached", () => {
    expect(skillsChipLabel(0)).toBe("Skills");
  });

  it("names the count of attached skills", () => {
    expect(skillsChipLabel(1)).toBe("Skills: 1");
    expect(skillsChipLabel(8)).toBe("Skills: 8");
  });
});
