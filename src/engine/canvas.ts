export type Ctx = CanvasRenderingContext2D;

export function createLayer(width: number, height: number, cpu = false): Ctx {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  // `cpu` layers are read back often; keeping them off the GPU makes that fast.
  const ctx = canvas.getContext("2d", { willReadFrequently: cpu });
  if (!ctx) throw new Error("Canvas 2D is not available");
  return ctx;
}

/** Black on white becomes the app's line colour on transparent. */
export function darknessToInk(data: Uint8ClampedArray): void {
  for (let i = 0; i < data.length; i += 4) {
    data[i + 3] = 255 - data[i + 1];
    data[i] = 0x2b;
    data[i + 1] = 0x2b;
    data[i + 2] = 0x33;
  }
}

/** iPadOS keeps canvas memory until garbage collection unless the size is zeroed. */
export function freeCanvas(canvas: HTMLCanvasElement): void {
  canvas.width = 0;
  canvas.height = 0;
}

export function toPng(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      freeCanvas(canvas);
      if (blob) resolve(blob);
      else reject(new Error("PNG encoding failed"));
    }, "image/png");
  });
}

export async function loadImage(url: string): Promise<HTMLImageElement> {
  const image = new Image();
  await new Promise<void>((resolve, reject) => {
    image.onload = () => resolve();
    image.onerror = () => reject(new Error("Image could not be decoded"));
    image.src = url;
  });
  // Already loaded, so this only avoids a late decode; Safari sometimes rejects it for SVG.
  await image.decode().catch(() => undefined);
  if (image.naturalWidth === 0) throw new Error("Image could not be decoded");
  return image;
}

export function loadLineArt(markup: string, width: number, height: number): Promise<HTMLImageElement> {
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" ` +
    `viewBox="0 0 1600 1200" preserveAspectRatio="xMidYMid meet">${markup}</svg>`;
  return loadImage(`data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`);
}

export async function loadBlob(blob: Blob): Promise<HTMLImageElement> {
  const url = URL.createObjectURL(blob);
  try {
    return await loadImage(url);
  } finally {
    URL.revokeObjectURL(url);
  }
}
