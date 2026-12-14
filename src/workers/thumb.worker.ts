/// <reference lib="webworker" />
// Makes small JPEG thumbnails off the main thread.
const MAX_EDGE = 400;

self.onmessage = async (e: MessageEvent<{ id: string; file: File; w: number; h: number }>) => {
  const { id, file, w, h } = e.data;
  try {
    const opts: ImageBitmapOptions = { imageOrientation: 'from-image', resizeQuality: 'medium' };
    if (w && h) {
      const s = Math.min(1, MAX_EDGE / Math.max(w, h));
      opts.resizeWidth = Math.max(1, Math.round(w * s));
      opts.resizeHeight = Math.max(1, Math.round(h * s));
    }
    const bmp = await createImageBitmap(file, opts);
    const s = Math.min(1, MAX_EDGE / Math.max(bmp.width, bmp.height));
    const cw = Math.max(1, Math.round(bmp.width * s));
    const ch = Math.max(1, Math.round(bmp.height * s));
    const canvas = new OffscreenCanvas(cw, ch);
    const ctx = canvas.getContext('2d')!;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(bmp, 0, 0, cw, ch);
    bmp.close();
    const blob = await canvas.convertToBlob({ type: 'image/jpeg', quality: 0.8 });
    (self as unknown as Worker).postMessage({ id, blob });
  } catch (err) {
    (self as unknown as Worker).postMessage({ id, error: String(err) });
  }
};
