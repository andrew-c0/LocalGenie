import { beforeEach, describe, expect, it, vi } from "vitest";
import type { DispatchSkill } from "../types";
import { useDispatchSkillStore, withoutSkill, withSkill } from "./dispatchSkillStore";

const listDispatchSkills = vi.fn();
const saveDispatchSkill = vi.fn();
const deleteDispatchSkill = vi.fn();
vi.mock("../services/dispatchSkills", () => ({
  listDispatchSkills: () => listDispatchSkills(),
  saveDispatchSkill: (...args: unknown[]) => saveDispatchSkill(...args),
  deleteDispatchSkill: (...args: unknown[]) => deleteDispatchSkill(...args),
}));

function skill(id: string, name: string, overrides: Partial<DispatchSkill> = {}): DispatchSkill {
  return {
    id,
    name,
    description: "",
    body: `${name} steps`,
    enabled: true,
    createdAt: 1,
    updatedAt: 1,
    ...overrides,
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(console, "warn").mockImplementation(() => undefined);
  useDispatchSkillStore.setState({ skills: [], loaded: false, loadError: null });
});

describe("the list helpers", () => {
  it("withSkill adds a new skill and sorts the list by name", () => {
    const list = withSkill([skill("a", "Alpha")], skill("c", "Gamma"));
    expect(list.map((s) => s.name)).toEqual(["Alpha", "Gamma"]);
  });

  it("withSkill replaces the skill with the same id rather than keeping two, and stays sorted", () => {
    const list = withSkill([skill("a", "Alpha"), skill("b", "Beta")], skill("a", "Aardvark"));
    expect(list.map((s) => `${s.id}:${s.name}`)).toEqual(["a:Aardvark", "b:Beta"]);
  });

  it("withoutSkill removes the skill with the id", () => {
    expect(withoutSkill([skill("a", "Alpha"), skill("b", "Beta")], "a").map((s) => s.id)).toEqual([
      "b",
    ]);
  });
});

describe("load", () => {
  it("reads the skills sorted by name and marks the list loaded", async () => {
    listDispatchSkills.mockResolvedValue([skill("b", "Beta"), skill("a", "Alpha")]);
    await useDispatchSkillStore.getState().load();
    const state = useDispatchSkillStore.getState();
    expect(state.skills.map((s) => s.name)).toEqual(["Alpha", "Beta"]);
    expect(state.loaded).toBe(true);
    expect(state.loadError).toBeNull();
  });

  it("keeps the first-load failure as the raw error, and a retry can clear it", async () => {
    const failure = new Error("database locked");
    listDispatchSkills.mockRejectedValueOnce(failure);
    await useDispatchSkillStore.getState().load();
    expect(useDispatchSkillStore.getState()).toMatchObject({ loaded: false, loadError: failure });

    listDispatchSkills.mockResolvedValueOnce([skill("a", "Alpha")]);
    await useDispatchSkillStore.getState().load();
    expect(useDispatchSkillStore.getState()).toMatchObject({ loaded: true, loadError: null });
  });
});

describe("save", () => {
  it("passes the input to the service and puts the saved skill into the list", async () => {
    useDispatchSkillStore.setState({ skills: [skill("a", "Alpha")], loaded: true });
    const input = { id: null, name: "Gamma", description: "", body: "steps", enabled: true };
    saveDispatchSkill.mockResolvedValue(skill("c", "Gamma"));

    const saved = await useDispatchSkillStore.getState().save(input);

    expect(saveDispatchSkill).toHaveBeenCalledWith(input);
    expect(saved.id).toBe("c");
    expect(useDispatchSkillStore.getState().skills.map((s) => s.name)).toEqual(["Alpha", "Gamma"]);
  });

  it("rejects with the backend's reason and leaves the list as it was", async () => {
    useDispatchSkillStore.setState({ skills: [skill("a", "Alpha")], loaded: true });
    saveDispatchSkill.mockRejectedValue('A skill named "Alpha" already exists.');

    await expect(
      useDispatchSkillStore
        .getState()
        .save({ id: null, name: "Alpha", description: "", body: "x", enabled: true }),
    ).rejects.toBe('A skill named "Alpha" already exists.');
    expect(useDispatchSkillStore.getState().skills).toHaveLength(1);
  });
});

describe("remove", () => {
  it("removes the skill once the service has deleted it", async () => {
    useDispatchSkillStore.setState({ skills: [skill("a", "Alpha"), skill("b", "Beta")] });
    deleteDispatchSkill.mockResolvedValue(undefined);
    await useDispatchSkillStore.getState().remove("a");
    expect(deleteDispatchSkill).toHaveBeenCalledWith("a");
    expect(useDispatchSkillStore.getState().skills.map((s) => s.id)).toEqual(["b"]);
  });

  it("keeps the skill when the delete fails", async () => {
    useDispatchSkillStore.setState({ skills: [skill("a", "Alpha")] });
    deleteDispatchSkill.mockRejectedValue(new Error("locked"));
    await expect(useDispatchSkillStore.getState().remove("a")).rejects.toThrow("locked");
    expect(useDispatchSkillStore.getState().skills.map((s) => s.id)).toEqual(["a"]);
  });
});
