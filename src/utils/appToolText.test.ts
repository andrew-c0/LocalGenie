import { describe, expect, it } from "vitest";
import {
  EDIT_IMAGE_TOOL,
  GENERATE_IMAGE_TOOL,
  READ_TEXT_IMAGE_TOOL,
  SPEAK_TEXT_TOOL,
  TRANSCRIBE_AUDIO_TOOL,
  UPSCALE_IMAGE_TOOL,
} from "./appTools";
import {
  editFailedText,
  editResultText,
  imageResultText,
  isOutOfMemoryMessage,
  isRuntimeMissingMessage,
  isSlotBusyMessage,
  noModelText,
  noSpeechFoundText,
  noTextFoundText,
  notEnoughMemoryText,
  ocrFailedText,
  ocrResultText,
  outOfMemoryAfterUnloadText,
  outOfMemoryNoChatModelText,
  restoreFailedNote,
  runtimeMissingToolText,
  speechResultText,
  transcribeFailedText,
  transcriptResultText,
  upscaleFailedText,
  upscaleResultText,
} from "./appToolText";

describe("the transcription result the model reads", () => {
  it("gives one line naming the file, then the words", () => {
    expect(transcriptResultText("meeting.wav", "Hello there.")).toBe(
      "Transcript of meeting.wav:\nHello there.",
    );
  });

  it("says no speech was found in a file with none", () => {
    expect(noSpeechFoundText("silence.wav")).toBe("No speech was found in silence.wav.");
  });

  it("says the transcription failed, with the reason", () => {
    expect(transcribeFailedText("the model file is missing")).toBe(
      "Transcribing the audio failed: the model file is missing",
    );
  });
});

describe("the result the model reads for a picture's text", () => {
  it("gives one line naming the file, then the text", () => {
    expect(ocrResultText("receipt.png", "Total 4.20")).toBe("Text in receipt.png:\nTotal 4.20");
  });

  it("says no text was found in a picture with none", () => {
    expect(noTextFoundText("blank.jpg")).toBe("No text was found in blank.jpg.");
  });

  it("says the reading failed, with the reason", () => {
    expect(ocrFailedText("GenieX is busy")).toBe(
      "Reading the text from the picture failed: GenieX is busy",
    );
  });
});

describe("the result the model reads", () => {
  it("names the size, the model and the file of a picture", () => {
    expect(imageResultText({ width: 512, height: 768 }, "SDXL Turbo", "C:/out/a.png")).toBe(
      "Generated a 512×768 image with SDXL Turbo, saved as C:/out/a.png.",
    );
  });

  it("says a picture was reduced to the limit set in Settings, with the size asked for", () => {
    const reduction = {
      requested: { width: 2048, height: 2048 },
      limit: { width: 1024, height: 1024 },
    };
    expect(
      imageResultText({ width: 1024, height: 1024 }, "Z-Image", "C:/out/a.png", reduction),
    ).toBe(
      "Generated a 1024×1024 image with Z-Image (the requested 2048×2048 was above the 1024×1024 limit set in Settings), saved as C:/out/a.png.",
    );
  });

  it("says the same for an edited picture", () => {
    const reduction = {
      requested: { width: 720, height: 368 },
      limit: { width: 512, height: 512 },
    };
    expect(editResultText("cat.png", { width: 352, height: 176 }, "C:/out/e.png", reduction)).toBe(
      "Edited cat.png into a 352×176 image (the requested 720×368 was above the 512×512 limit set in Settings), saved as C:/out/e.png.",
    );
  });

  it("names the length of the speech, rounded to whole seconds", () => {
    expect(speechResultText(3.6, "C:/out/a.wav")).toBe(
      "Saved 4 seconds of speech as C:/out/a.wav.",
    );
  });

  it("leaves the length out when it is not known", () => {
    expect(speechResultText(null, "C:/out/a.wav")).toBe("Saved speech as C:/out/a.wav.");
  });

  it("says the chat model could not be reloaded, and what to do", () => {
    const note = restoreFailedNote("qwen3", "the server did not start");
    expect(note).toContain("qwen3");
    expect(note).toContain("could not be reloaded");
    expect(note).toContain("the server did not start");
  });
});

describe("the sentences for a tool that cannot run", () => {
  it("says the tool is on and which model to download, for each tool that needs one", () => {
    expect(noModelText(GENERATE_IMAGE_TOOL)).toBe(
      "The Generate image tool is on, but no text to image model is downloaded. Tell the user to download one in Models > Playground models.",
    );
    expect(noModelText(SPEAK_TEXT_TOOL)).toBe(
      "The Speak text tool is on, but no text to speech model is downloaded. Tell the user to download one in Models > Playground models.",
    );
    expect(noModelText(TRANSCRIBE_AUDIO_TOOL)).toContain("no speech to text model is downloaded");
    expect(noModelText(READ_TEXT_IMAGE_TOOL)).toContain("no OCR model is downloaded");
  });

  it("says a runtime is not installed, with where to install it, without the trailing full stop doubled", () => {
    expect(
      runtimeMissingToolText(
        GENERATE_IMAGE_TOOL,
        "the stable-diffusion.cpp runtime is not installed.",
      ),
    ).toBe(
      "The Generate image tool is on, but the stable-diffusion.cpp runtime is not installed. Tell the user to install it in Settings > Runtimes.",
    );
  });

  it("gives the memory needed and free in gigabytes", () => {
    const GIB = 1024 ** 3;
    expect(notEnoughMemoryText("SDXL", 4.5 * GIB, 2 * GIB)).toBe(
      "Not enough free memory to run SDXL; about 4.5 GB needed, 2.0 GB free.",
    );
  });
});

describe("classifying the backend's refusals", () => {
  it("recognises the busy slot messages of the image and speech jobs", () => {
    expect(
      isSlotBusyMessage("An image is already being generated. Wait for it to finish or cancel it."),
    ).toBe(true);
    expect(
      isSlotBusyMessage("A speech job is already running. Wait for it to finish or cancel it."),
    ).toBe(true);
    expect(isSlotBusyMessage("stable-diffusion.cpp is not installed")).toBe(false);
  });

  it("recognises a runtime that is not installed", () => {
    expect(isRuntimeMissingMessage("stable-diffusion.cpp is not installed")).toBe(true);
    expect(isRuntimeMissingMessage("An image is already being generated.")).toBe(false);
  });
});

describe("recognising a job that ran out of memory", () => {
  it("recognises the sd-cli weight capacity log, whatever the case", () => {
    const log =
      "[E] RAM weight capacity exceeded. Requested 2427425280 bytes, 1781723136 bytes available, 0 bytes resident --- model_manager.cpp:1359";
    expect(isOutOfMemoryMessage(log)).toBe(true);
    expect(isOutOfMemoryMessage("WEIGHT CAPACITY EXCEEDED")).toBe(true);
  });

  it("recognises the other out-of-memory phrases", () => {
    expect(isOutOfMemoryMessage("CUDA out of memory")).toBe(true);
    expect(isOutOfMemoryMessage("failed to allocate 512 MB")).toBe(true);
    expect(isOutOfMemoryMessage("Not Enough Memory for the model")).toBe(true);
    expect(isOutOfMemoryMessage("std::bad_alloc")).toBe(true);
    expect(isOutOfMemoryMessage("cannot allocate memory for the tensor")).toBe(true);
  });

  it("does not read other failures as out of memory", () => {
    expect(isOutOfMemoryMessage("stable-diffusion.cpp is not installed")).toBe(false);
    expect(isOutOfMemoryMessage("The prompt is empty.")).toBe(false);
    expect(isOutOfMemoryMessage("")).toBe(false);
  });
});

describe("the sentence that leads an out-of-memory result", () => {
  it("says the job ran out of memory even with the chat model unloaded", () => {
    expect(outOfMemoryAfterUnloadText("SDXL Turbo")).toBe(
      "There was not enough free memory to run SDXL Turbo, even with the chat model unloaded.",
    );
  });

  it("says no chat model was loaded to free", () => {
    expect(outOfMemoryNoChatModelText("SDXL Turbo")).toBe(
      "There was not enough free memory to run SDXL Turbo; no chat model was loaded to free.",
    );
  });
});

describe("the texts of the edit and upscale tools", () => {
  it("names the model kind each needs when none is downloaded", () => {
    expect(noModelText(EDIT_IMAGE_TOOL)).toBe(
      "The Edit image tool is on, but no image to image model is downloaded. Tell the user to download one in Models > Playground models.",
    );
    expect(noModelText(UPSCALE_IMAGE_TOOL)).toBe(
      "The Upscale image tool is on, but no upscale model is downloaded. Tell the user to download one in Models > Playground models.",
    );
  });

  it("gives the edit result as the input's name, the new size and the path", () => {
    expect(editResultText("cat.png", { width: 512, height: 768 }, "C:/out/edit.png")).toBe(
      "Edited cat.png into a 512×768 image, saved as C:/out/edit.png.",
    );
  });

  it("gives the upscale result with the reported size, or without it", () => {
    expect(upscaleResultText("cat.png", { width: 2048, height: 1536 }, "C:/out/up.png")).toBe(
      "Upscaled cat.png to 2048×1536, saved as C:/out/up.png.",
    );
    expect(upscaleResultText("cat.png", null, "C:/out/up.png")).toBe(
      "Upscaled cat.png, saved as C:/out/up.png.",
    );
  });

  it("says each failed, with the reason", () => {
    expect(editFailedText("out of memory")).toBe("Editing the image failed: out of memory");
    expect(upscaleFailedText("picture too large")).toBe(
      "Upscaling the image failed: picture too large",
    );
  });
});
