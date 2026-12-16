import { beforeEach, describe, expect, it, vi } from "vitest";
import { listSpeechHubReleases } from "../services/playground";
import type { SpeechHubRelease } from "../types";
import { useSpeechHubStore } from "./speechHubStore";

vi.mock("../services/playground", () => ({
  listSpeechHubReleases: vi.fn(),
}));

const listMock = vi.mocked(listSpeechHubReleases);

const RELEASE: SpeechHubRelease = {
  assetName: "sherpa-onnx-whisper-tiny.en.tar.bz2",
  name: "Whisper tiny (English)",
  sizeBytes: 1000,
  downloadCount: 3,
  updatedAt: "2026-03-01T00:00:00Z",
  engine: "whisper",
  engineLabel: "Whisper",
  unsupportedReason: null,
  modelId: null,
};

const EMPTY = { releases: null, isLoading: false, error: null };

/** Resets every list to its first state before each test. */
function resetStore() {
  useSpeechHubStore.setState({ lists: { stt: EMPTY, tts: EMPTY, audio: EMPTY } });
}

describe("useSpeechHubStore", () => {
  beforeEach(() => {
    listMock.mockReset();
    resetStore();
  });

  it("reads the list of the kind it is given and keeps the others apart", async () => {
    listMock.mockResolvedValue([RELEASE]);
    await useSpeechHubStore.getState().load("tts", false);
    expect(listMock).toHaveBeenCalledWith("tts", false);
    expect(useSpeechHubStore.getState().lists.tts.releases).toEqual([RELEASE]);
    expect(useSpeechHubStore.getState().lists.tts.isLoading).toBe(false);
    expect(useSpeechHubStore.getState().lists.stt.releases).toBeNull();
    expect(useSpeechHubStore.getState().lists.audio.releases).toBeNull();
  });

  it("keeps the first-read error apart from a list, with the text of the failure", async () => {
    listMock.mockRejectedValue("connection refused");
    await useSpeechHubStore.getState().load("stt", false);
    expect(useSpeechHubStore.getState().lists.stt.releases).toBeNull();
    expect(useSpeechHubStore.getState().lists.stt.error).toBe("connection refused");
  });

  it("keeps the rows when a refresh fails, and shows the error beside them", async () => {
    listMock.mockResolvedValueOnce([RELEASE]);
    await useSpeechHubStore.getState().load("stt", false);
    listMock.mockRejectedValueOnce("network is unreachable");
    await useSpeechHubStore.getState().load("stt", true);
    expect(useSpeechHubStore.getState().lists.stt.releases).toEqual([RELEASE]);
    expect(useSpeechHubStore.getState().lists.stt.error).toBe("network is unreachable");
  });

  it("clears the error on a successful retry", async () => {
    listMock.mockRejectedValueOnce("offline");
    await useSpeechHubStore.getState().load("audio", false);
    listMock.mockResolvedValueOnce([RELEASE]);
    await useSpeechHubStore.getState().load("audio", true);
    expect(useSpeechHubStore.getState().lists.audio.releases).toEqual([RELEASE]);
    expect(useSpeechHubStore.getState().lists.audio.error).toBeNull();
  });

  it("reads a list only once when asked for it again", async () => {
    listMock.mockResolvedValue([RELEASE]);
    useSpeechHubStore.getState().loadIfNeeded("stt");
    await vi.waitFor(() => expect(useSpeechHubStore.getState().lists.stt.releases).not.toBeNull());
    useSpeechHubStore.getState().loadIfNeeded("stt");
    expect(listMock).toHaveBeenCalledTimes(1);
  });

  it("does not start a second read of the same list while one runs", async () => {
    listMock.mockResolvedValue([RELEASE]);
    const first = useSpeechHubStore.getState().load("tts", false);
    await useSpeechHubStore.getState().load("tts", true);
    await first;
    expect(listMock).toHaveBeenCalledTimes(1);
    expect(useSpeechHubStore.getState().lists.tts.releases).toEqual([RELEASE]);
  });
});
