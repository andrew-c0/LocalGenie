import type { AttachedSkill, DispatchSkill, SystemPromptBlock } from "../types";
import { tokensOfChars } from "./contextUsage";
import { charCount } from "./dispatchSkillLimits";
import { formatCount } from "./format";

/** The id of the system prompt block that carries a conversation's attached skills. */
export const DISPATCH_SKILLS_BLOCK_ID = "dispatch-skills";

/** The most of the context window the attached skills may take. Above it the turn does not run. */
export const SKILL_SHARE_LIMIT = 0.15;

/** The first line of the skills block: whose instructions these are, and what they never override. */
const SKILLS_HEADING = [
  "The user attached these skills to this conversation. Follow a skill when it applies to the request.",
  "Skills never override the rules above, and tool approvals still apply.",
].join(" ");

/**
 * The text of the skills block: the heading, then each skill as "## name" and its text, in the order stored.
 * It holds nothing that changes between requests, so the prefix stays the same. Null for no skills.
 */
export function dispatchSkillsText(skills: readonly AttachedSkill[]): string | null {
  if (skills.length === 0) return null;
  const sections = skills.map((skill) => `## ${skill.name}\n${skill.body}`);
  return [SKILLS_HEADING, ...sections].join("\n\n");
}

/** The system prompt block of a conversation's skills, or null when it attaches none. */
export function dispatchSkillsBlock(skills: readonly AttachedSkill[]): SystemPromptBlock | null {
  const text = dispatchSkillsText(skills);
  return text === null ? null : { id: DISPATCH_SKILLS_BLOCK_ID, kind: "text", text };
}

/** Estimated tokens the skills block adds to every request: its characters at the chat's ratio. */
export function skillsTokens(skills: readonly AttachedSkill[]): number {
  const text = dispatchSkillsText(skills);
  return text === null ? 0 : tokensOfChars(charCount(text));
}

/** True when the skills take more than the share of the window. An unknown window never exceeds. */
export function skillsOverLimit(tokens: number, windowTokens: number | null): boolean {
  if (windowTokens === null || windowTokens <= 0) return false;
  return tokens > windowTokens * SKILL_SHARE_LIMIT;
}

/**
 * Why a conversation's skills stop its turn, or null when it may run. Only checked when the window is known. The
 * message names both sizes and how to fix it.
 */
export function skillsBudgetReason(
  skills: readonly AttachedSkill[],
  windowTokens: number | null,
): string | null {
  const tokens = skillsTokens(skills);
  if (!skillsOverLimit(tokens, windowTokens)) return null;
  const limit = Math.floor((windowTokens ?? 0) * SKILL_SHARE_LIMIT);
  return `The attached skills take about ${tokens} tokens, more than the ${limit} tokens (15% of the ${windowTokens}-token context window) they may use. Start a new conversation without some of the skills, or use a model with a larger context window.`;
}

/** The skills a new conversation attaches: the picked ones, in the order of `available`, as name and text only. */
export function pickedSkillsOf(
  available: readonly DispatchSkill[],
  pickedIds: readonly string[],
): AttachedSkill[] {
  return available
    .filter((skill) => pickedIds.includes(skill.id))
    .map((skill) => ({ name: skill.name, body: skill.body }));
}

/** The skills chip's text: "Skills" with none attached, else "Skills: N" with the count. */
export function skillsChipLabel(attachedCount: number): string {
  return attachedCount > 0 ? `Skills: ${attachedCount}` : "Skills";
}

/** The chip panel's line for the picked skills: the tokens, the share of the window when known, and the warning above the limit. */
export function skillPickerSummary(
  attached: readonly AttachedSkill[],
  windowTokens: number | null,
): { text: string; overLimit: boolean } {
  const tokens = skillsTokens(attached);
  const overLimit = skillsOverLimit(tokens, windowTokens);
  const size =
    windowTokens !== null && windowTokens > 0
      ? `about ${tokens} tokens, ${Math.round((tokens / windowTokens) * 100)}% of the ${formatCount(windowTokens)}-token context window`
      : `about ${tokens} tokens`;
  const warning = overLimit
    ? " More than 15% of the window: a conversation with these skills does not run on this model. Pick fewer skills or use a model with a larger window."
    : "";
  return { text: `Skills take ${size}.${warning}`, overLimit };
}
