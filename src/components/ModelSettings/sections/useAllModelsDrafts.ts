import type { DraftPart } from "../../../utils/allModelsDrafts";
import type { CompactionDraft } from "../../settings/CompactionGroup/useCompactionDraft";
import { useCompactionDraft } from "../../settings/CompactionGroup/useCompactionDraft";
import type { RamHeadroomDraft } from "../../settings/RamHeadroomGroup/useRamHeadroomDraft";
import { useRamHeadroomDraft } from "../../settings/RamHeadroomGroup/useRamHeadroomDraft";
import { type DraftsSave, useDraftsSave } from "./useDraftsSave";

export interface AllModelsDrafts extends DraftsSave {
  memory: RamHeadroomDraft;
  compaction: CompactionDraft;
}

/** The "For all models" drafts as one: one Save for the card, and one reset. The Dispatch drafts are separate. */
export function useAllModelsDrafts(): AllModelsDrafts {
  const memory = useRamHeadroomDraft();
  const compaction = useCompactionDraft();
  const parts: DraftPart[] = [memory, compaction];
  return { memory, compaction, ...useDraftsSave(parts) };
}
