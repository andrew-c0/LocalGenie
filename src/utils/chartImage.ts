/**
 * A PNG of SVG markup that declares its own size (the scorecard and the history table), as base64 without
 * the data URL prefix. Drawn at twice the size, on `background`.
 */
export async function markupToPngBase64(
  markup: string,
  width: number,
  height: number,
  background: string,
): Promise<string> {
  const image = new Image();
  image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(markup)}`;
  await image.decode();

  const scale = 2;
  const canvas = document.createElement("canvas");
  canvas.width = width * scale;
  canvas.height = height * scale;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("the image canvas is not available");
  context.fillStyle = background;
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.scale(scale, scale);
  context.drawImage(image, 0, 0, width, height);

  const png = canvas.toDataURL("image/png");
  return png.slice(png.indexOf(",") + 1);
}
