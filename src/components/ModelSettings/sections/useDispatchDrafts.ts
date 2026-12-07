import type { DispatchSamplingDraft } from "../../settings/DispatchSamplingGroup/useDispatchSamplingDraft";
import { useDispatchSamplingDraft } from "../../settings/DispatchSamplingGroup/useDispatchSamplingDraft";
import { type DraftsSave, useDraftsSave } from "./useDraftsSave";

export interface DispatchDrafts extends DraftsSave {
  /** The Dispatch profile: the sampling and the context window, in one draft for the tab's one Save. */
  profile: DispatchSamplingDraft;
}

/** The Dispatch tab's draft and its save. It lives in the settings page, so a switch between tabs keeps it. */
export function useDispatchDrafts(): DispatchDrafts {
  const profile = useDispatchSamplingDraft();
  return { profile, ...useDraftsSave([profile]) };
}
