import { describe, expect, it } from "vitest";
import { facetFactsOf } from "./hubFacts";
import type { HubFacetSummary } from "./hubModelInfo";

const BASE: HubFacetSummary = {
  task: null,
  library: null,
  license: null,
  paramCount: null,
  paramCountApproximate: false,
  quantBits: [],
  baseRepo: null,
  baseRelation: null,
} as unknown as HubFacetSummary;

function factValue(facts: ReturnType<typeof facetFactsOf>, label: string) {
  return facts.find((fact) => fact.label === label);
}

describe("facetFactsOf", () => {
  it("lists the six facts in order", () => {
    expect(facetFactsOf(BASE).map((fact) => fact.label)).toEqual([
      "Task",
      "Parameters",
      "Library",
      "Licence",
      "Model tree",
      "Quantisation",
    ]);
  });

  it("gives a null value for a fact the model does not have", () => {
    expect(factValue(facetFactsOf(BASE), "Task")?.value).toBeNull();
    expect(factValue(facetFactsOf(BASE), "Quantisation")?.value).toBeNull();
  });

  it("names the base repo of a quantised model in the model tree", () => {
    const facts = facetFactsOf({
      ...BASE,
      baseRepo: "org/base",
      baseRelation: "finetune",
    } as HubFacetSummary);
    expect(factValue(facts, "Model tree")?.value).toBe("Fine-tune of org/base");
  });

  it("says the model is a base model when it names no base repo", () => {
    expect(factValue(facetFactsOf(BASE), "Model tree")?.value).toBe("Base model");
  });

  it("uses the 4-bit and 8-bit tags when no file list is given", () => {
    const facts = facetFactsOf({ ...BASE, quantBits: [4, 8] } as HubFacetSummary);
    expect(factValue(facts, "Quantisation")?.value).toBe("4-bit, 8-bit");
  });
});
