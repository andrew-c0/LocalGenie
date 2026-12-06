import { usePlaygroundStore } from "../stores/playgroundStore";
import type {
  AttachmentRef,
  ImageModel,
  ImageSize,
  PlaygroundImageDone,
  UpscaleModel,
} from "../types";
import type { EditImageArgs, UpscaleImageArgs } from "../utils/appToolArgs";
import { pickEditModel, pickUpscaleModel } from "../utils/appToolModels";
import { imagePhaseText } from "../utils/appToolPhase";
import { buildEditToolRequest, outputRef } from "../utils/appToolRequests";
import { EDIT_IMAGE_TOOL, UPSCALE_IMAGE_TOOL } from "../utils/appTools";
import {
  editFailedText,
  editResultText,
  noModelText,
  upscaleFailedText,
  upscaleResultText,
} from "../utils/appToolText";
import { imageRunSummary } from "../utils/runningTool";
import { fileNameOf } from "../utils/speech";
import { buildUpscaleRequest, upscalePhaseLabel } from "../utils/upscale";
import { readPictureSize } from "./pictureSize";
import { generateImage, listImageModels, listUpscaleModels, upscaleImage } from "./playground";
import { pictureJobResult, runImageToolJob } from "./playgroundToolJobs";
import { type ToolJobResult, toolFailure } from "./playgroundToolRun";
import {
  loadPictureToolLimits,
  loadToolEditModel,
  loadToolUpscaleModel,
} from "./playgroundToolSettings";
import { setRunningSummary } from "./runningCall";

/**
 * The picture jobs of the `edit_image` and `upscale_image` calls. Both run the Playground's image job slot through the
 * swap manager, like generation. The picture the call names is already checked by the caller.
 */

/** The jobs as the requests that wait for them name them ("Waiting for image editing to finish"). */
const EDIT_JOB_LABEL = "image editing";
const UPSCALE_JOB_LABEL = "upscaling";

/** The size the backend reports for an upscaled picture, or null when the job did not report one. */
function reportedSize(done: PlaygroundImageDone): ImageSize | null {
  if (done.width === undefined || done.height === undefined) return null;
  return { width: done.width, height: done.height };
}

/**
 * Changes a picture for an `edit_image` call with the chosen image to image model. The output size follows the input
 * picture (the Playground's rule). The result row shows the new picture first, then the input it came from.
 */
export async function runEditTool(
  args: EditImageArgs,
  sessionId: string,
  isStopped: () => boolean,
): Promise<ToolJobResult> {
  try {
    const model = pickEditModel(await loadToolEditModel(), await listImageModels());
    if (!model) return { status: "error", content: noModelText(EDIT_IMAGE_TOOL) };
    return await runEditJob(model, args, sessionId, isStopped);
  } catch (err) {
    return toolFailure(EDIT_IMAGE_TOOL, err, editFailedText);
  }
}

/** Measures the input picture, then runs the edit with the output sized as the Playground sizes it. */
async function runEditJob(
  model: ImageModel,
  args: EditImageArgs,
  sessionId: string,
  isStopped: () => boolean,
): Promise<ToolJobResult> {
  const source = await readPictureSize(args.path);
  const jobId = crypto.randomUUID();
  const limits = await loadPictureToolLimits("edit");
  const { request, reduction } = buildEditToolRequest(
    jobId,
    model,
    args,
    source,
    usePlaygroundStore.getState().form.device,
    limits,
  );
  const size: ImageSize = { width: request.width, height: request.height };
  setRunningSummary(
    sessionId,
    imageRunSummary({
      modelName: model.name,
      width: size.width,
      height: size.height,
      steps: request.steps,
      prompt: args.prompt,
    }),
  );
  const fileName = fileNameOf(args.path);
  const inputRef: AttachmentRef = outputRef("image", args.path, `${jobId}-input`);
  return runImageToolJob({
    toolName: EDIT_IMAGE_TOOL,
    label: EDIT_JOB_LABEL,
    sessionId,
    isStopped,
    modelName: model.name,
    modelBytes: model.totalBytes,
    jobId,
    start: () => generateImage(request),
    progressText: imagePhaseText,
    describeEnd: (done) =>
      pictureJobResult(
        done,
        jobId,
        (path) => editResultText(fileName, size, path, reduction),
        editFailedText,
        [inputRef],
      ),
    failedText: editFailedText,
  });
}

/**
 * Enlarges a picture for an `upscale_image` call with the chosen upscaling model. The backend refuses a picture over its
 * size limit and a model that is not downloaded; those reasons come back as the failure text.
 */
export async function runUpscaleTool(
  args: UpscaleImageArgs,
  sessionId: string,
  isStopped: () => boolean,
): Promise<ToolJobResult> {
  try {
    const model = pickUpscaleModel(await loadToolUpscaleModel(), await listUpscaleModels());
    if (!model) return { status: "error", content: noModelText(UPSCALE_IMAGE_TOOL) };
    return await runUpscaleJob(model, args.path, sessionId, isStopped);
  } catch (err) {
    return toolFailure(UPSCALE_IMAGE_TOOL, err, upscaleFailedText);
  }
}

function runUpscaleJob(
  model: UpscaleModel,
  picturePath: string,
  sessionId: string,
  isStopped: () => boolean,
): Promise<ToolJobResult> {
  const jobId = crypto.randomUUID();
  const request = buildUpscaleRequest(jobId, model, picturePath);
  const fileName = fileNameOf(picturePath);
  return runImageToolJob({
    toolName: UPSCALE_IMAGE_TOOL,
    label: UPSCALE_JOB_LABEL,
    sessionId,
    isStopped,
    modelName: model.name,
    modelBytes: model.sizeBytes,
    jobId,
    start: () => upscaleImage(request),
    progressText: upscalePhaseLabel,
    describeEnd: (done) =>
      pictureJobResult(
        done,
        jobId,
        (path) => upscaleResultText(fileName, reportedSize(done), path),
        upscaleFailedText,
      ),
    failedText: upscaleFailedText,
  });
}
