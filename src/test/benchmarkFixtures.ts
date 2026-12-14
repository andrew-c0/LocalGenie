import type { BenchmarkRunConfig } from "../types";

/** Settings of a run saved with them: a typical 4-bit run on the NPU. Tests copy it and change what they need. */
export const RECORDED_CONFIG: BenchmarkRunConfig = {
  configRecorded: true,
  precision: "int4",
  nctx: 4096,
  ngl: 99,
  seed: null,
  temperature: 0.7,
  topP: 0.9,
  maxTokens: 512,
  powerMode: null,
  windowsPowerPlan: null,
  onBattery: false,
  specType: null,
  specDraftModel: null,
  specNMax: null,
  specNMin: null,
  specPMin: null,
  geniexVersion: "1.4.0",
  chipset: "Snapdragon X Elite",
  totalMemoryBytes: 32 * 1024 ** 3,
};

/** Settings of a run saved before settings were kept. */
export const UNRECORDED_CONFIG: BenchmarkRunConfig = {
  configRecorded: false,
  precision: null,
  nctx: null,
  ngl: null,
  seed: null,
  temperature: null,
  topP: null,
  maxTokens: null,
  powerMode: null,
  windowsPowerPlan: null,
  onBattery: null,
  specType: null,
  specDraftModel: null,
  specNMax: null,
  specNMin: null,
  specPMin: null,
  geniexVersion: null,
  chipset: null,
  totalMemoryBytes: null,
};
