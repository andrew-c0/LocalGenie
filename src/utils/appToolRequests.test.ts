import { describe, expect, it } from "vitest";
import type { ImageGenerateRequest, ImageModel, OcrModel } from "../types";
import type { EditImageArgs } from "./appToolArgs";
import { buildEditToolRequest, buildImageToolRequest, ocrToolMode } from "./appToolRequests";
import { DEFAULT_STRENGTH } from "./imageToImage";
import { NO_PICTURE_LIMITS, type PictureToolLimits } from "./pictureToolLimits";
import { DEVICE_AUTO } from "./playground";

function model(modes: OcrModel["modes"]): Pick<OcrModel, "modes"> {
  return { modes };
}

describe("ocrToolMode", () => {
  const both = model([
    { id: "text", label: "Text" },
    { id: "table", label: "Table" },
  ]);

  it("uses the mode the model asked for when the picked model offers it", () => {
    expect(ocrToolMode(both, "table")).toBe("table");
  });

  it("uses the model's first mode when none was asked for", () => {
    expect(ocrToolMode(both, null)).toBe("text");
    expect(ocrToolMode(model([{ id: "table", label: "Table" }]), null)).toBe("table");
  });

  it("uses the model's first mode when the picked model does not offer the one asked for", () => {
    expect(ocrToolMode(model([{ id: "table", label: "Table" }]), "text")).toBe("table");
  });

  it("reads as text when the model lists no mode", () => {
    expect(ocrToolMode(model([]), null)).toBe("text");
  });
});

function imageModel(imageInput: ImageModel["imageInput"]): ImageModel {
  return {
    id: "org/edit-sd",
    name: "Edit SD",
    description: "",
    license: "",
    licenseUrl: "",
    links: { cardRepo: null, sourceUrl: "", docsUrl: null },
    totalBytes: 1,
    downloaded: true,
    files: [],
    defaults: { width: 512, height: 512, steps: 20, cfgScale: 7 },
    supportsNegativePrompt: true,
    cfgAdjustable: true,
    imageInput,
    repo: null,
    tested: true,
  };
}

const EDIT: EditImageArgs = {
  path: "C:/in/cat.png",
  prompt: "a cat in a hat",
  negativePrompt: null,
  strength: null,
};
const SOURCE = { width: 1000, height: 500 };

/** The edit request of a call, without its reduction (the size reduction has its own tests below). */
function editRequestOf(
  jobId: string,
  model: ImageModel,
  args: EditImageArgs,
  source: { width: number; height: number },
  formDevice: string,
  limits: PictureToolLimits = NO_PICTURE_LIMITS,
): ImageGenerateRequest {
  return buildEditToolRequest(jobId, model, args, source, formDevice, limits).request;
}

describe("buildEditToolRequest", () => {
  it("sends the picture and a strength for a re-draw model, at the default strength", () => {
    const request = editRequestOf("job-1", imageModel("init"), EDIT, SOURCE, DEVICE_AUTO);
    expect(request).toMatchObject({
      jobId: "job-1",
      modelId: "org/edit-sd",
      prompt: "a cat in a hat",
      inputPath: "C:/in/cat.png",
      strength: DEFAULT_STRENGTH,
      seed: -1,
    });
    expect(request).not.toHaveProperty("device");
  });

  it("sends the picture with no strength for an instruction edit model", () => {
    const request = editRequestOf(
      "job-2",
      imageModel("reference"),
      { ...EDIT, strength: 0.9 },
      SOURCE,
      DEVICE_AUTO,
    );
    expect(request.inputPath).toBe("C:/in/cat.png");
    expect(request).not.toHaveProperty("strength");
  });

  it("clamps a strength the model sent to the Playground's range", () => {
    const high = editRequestOf(
      "j",
      imageModel("init"),
      { ...EDIT, strength: 3 },
      SOURCE,
      DEVICE_AUTO,
    );
    const low = editRequestOf(
      "j",
      imageModel("init"),
      { ...EDIT, strength: -1 },
      SOURCE,
      DEVICE_AUTO,
    );
    expect(high.strength).toBe(1);
    expect(low.strength).toBe(0.05);
  });

  it("sizes the output from the input picture's shape, on the model's native pixel count, in steps of 16", () => {
    // A 2:1 input at the native 512 x 512 pixel count: 724 x 362, then 720 x 368 in steps of 16. With no Settings
    // limit that Playground size is kept, though it is a little over the 512 x 512 pixel count.
    const request = editRequestOf("j", imageModel("init"), EDIT, SOURCE, DEVICE_AUTO);
    expect(request).toMatchObject({ width: 720, height: 368 });
  });

  it("uses the model's native size when the input's size is not known", () => {
    const request = editRequestOf(
      "j",
      imageModel("init"),
      EDIT,
      { width: 0, height: 0 },
      DEVICE_AUTO,
    );
    expect(request).toMatchObject({ width: 512, height: 512 });
  });

  it("sends the device the Playground form picks, and the negative prompt to a model that takes one", () => {
    const request = editRequestOf(
      "j",
      imageModel("init"),
      { ...EDIT, negativePrompt: "blur" },
      SOURCE,
      "gpu-0",
    );
    expect(request).toMatchObject({ device: "gpu-0", negativePrompt: "blur" });
  });

  it("caps the output to the largest picture the settings set, keeping the shape, and reports the reduction", () => {
    const planned = buildEditToolRequest("j", imageModel("init"), EDIT, SOURCE, DEVICE_AUTO, {
      steps: null,
      maxPixels: 256 * 256,
    });
    expect([planned.request.width, planned.request.height]).toEqual([352, 176]);
    expect(planned.reduction).toEqual({
      requested: { width: 720, height: 368 },
      limit: { width: 256, height: 256 },
    });
  });

  it("reports no reduction when the limit is the usual size or above it", () => {
    const usual = buildEditToolRequest(
      "j",
      imageModel("init"),
      EDIT,
      SOURCE,
      DEVICE_AUTO,
      NO_PICTURE_LIMITS,
    );
    const above = buildEditToolRequest("j", imageModel("init"), EDIT, SOURCE, DEVICE_AUTO, {
      steps: null,
      maxPixels: 2048 * 2048,
    });
    expect(usual.reduction).toBeNull();
    expect(above.reduction).toBeNull();
    expect([above.request.width, above.request.height]).toEqual([720, 368]);
  });

  it("uses the steps the settings set, and the model's steps when none is set", () => {
    const set = editRequestOf("j", imageModel("init"), EDIT, SOURCE, DEVICE_AUTO, {
      steps: 4,
      maxPixels: null,
    });
    const unset = editRequestOf("j", imageModel("init"), EDIT, SOURCE, DEVICE_AUTO);
    expect(set.steps).toBe(4);
    expect(unset.steps).toBe(20);
  });

  it("keeps an edit within the picture limit when the model's native size is 2048, with no Settings limit", () => {
    const large = {
      ...imageModel("init"),
      defaults: { width: 2048, height: 2048, steps: 20, cfgScale: 7 },
    };
    const request = editRequestOf("j", large, EDIT, SOURCE, DEVICE_AUTO);
    expect([request.width, request.height]).toEqual([1456, 720]);
    expect(request.width * request.height).toBeLessThanOrEqual(1024 * 1024);
  });

  it("reports no reduction for an edit whose size is kept as the Playground made it", () => {
    const planned = buildEditToolRequest(
      "j",
      imageModel("init"),
      EDIT,
      SOURCE,
      DEVICE_AUTO,
      NO_PICTURE_LIMITS,
    );
    expect(planned.reduction).toBeNull();
  });
});

describe("buildImageToolRequest size limit and steps", () => {
  const model = {
    id: "org/z-image",
    defaults: { width: 1024, height: 1024, steps: 8, cfgScale: 1 },
    supportsNegativePrompt: false,
  };
  const args = (width: number | null, height: number | null) => ({
    prompt: "a fox",
    negativePrompt: null,
    width,
    height,
  });

  it("draws a picture over the model's usual size at that size, and reports the reduction", () => {
    const planned = buildImageToolRequest(
      "j",
      model,
      args(2048, 2048),
      DEVICE_AUTO,
      NO_PICTURE_LIMITS,
    );
    expect([planned.request.width, planned.request.height]).toEqual([1024, 1024]);
    expect(planned.reduction).toEqual({
      requested: { width: 2048, height: 2048 },
      limit: { width: 1024, height: 1024 },
    });
  });

  it("keeps a wide request's shape under the usual size, with each side in steps of 8", () => {
    const planned = buildImageToolRequest(
      "j",
      model,
      args(2048, 1024),
      DEVICE_AUTO,
      NO_PICTURE_LIMITS,
    );
    expect([planned.request.width, planned.request.height]).toEqual([1448, 720]);
    expect(planned.request.width * planned.request.height).toBeLessThanOrEqual(1024 * 1024);
  });

  it("keeps a size under the limit as it was asked, with no reduction", () => {
    const planned = buildImageToolRequest(
      "j",
      model,
      args(768, 512),
      DEVICE_AUTO,
      NO_PICTURE_LIMITS,
    );
    expect(planned.request).toMatchObject({ width: 768, height: 512 });
    expect(planned.reduction).toBeNull();
  });

  it("caps to the largest picture the settings set, as a square", () => {
    const limits: PictureToolLimits = { steps: null, maxPixels: 512 * 512 };
    const planned = buildImageToolRequest("j", model, args(2048, 2048), DEVICE_AUTO, limits);
    expect([planned.request.width, planned.request.height]).toEqual([512, 512]);
    expect(planned.reduction?.limit).toEqual({ width: 512, height: 512 });
  });

  it("uses the steps the settings set, and the model's steps when none is set", () => {
    const set = buildImageToolRequest("j", model, args(null, null), DEVICE_AUTO, {
      steps: 20,
      maxPixels: null,
    });
    const unset = buildImageToolRequest(
      "j",
      model,
      args(null, null),
      DEVICE_AUTO,
      NO_PICTURE_LIMITS,
    );
    expect(set.request.steps).toBe(20);
    expect(unset.request.steps).toBe(8);
  });
});
