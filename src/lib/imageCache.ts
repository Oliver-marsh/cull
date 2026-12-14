import { orientedSize, type Photo } from './types';

interface Entry {
  photo: Photo;
  bitmap: ImageBitmap | null;
  state: 'queued' | 'loading' | 'ready' | 'error';
  dead: boolean;
}

/** Decodes a photo at exactly the size it will be shown at, with EXIF orientation applied. */
export async function decodeFit(photo: Photo, vw: number, vh: number): Promise<ImageBitmap> {
  const opts: ImageBitmapOptions = { imageOrientation: 'from-image' };
  const { w, h } = orientedSize(photo.meta);
  if (w && h) {
    const s = Math.min(vw / w, vh / h);
    if (s < 0.98) {
      opts.resizeWidth = Math.max(1, Math.round(w * s));
      opts.resizeHeight = Math.max(1, Math.round(h * s));
      opts.resizeQuality = 'high';
    }
  }
  try {
    return await createImageBitmap(photo.file, opts);
  } catch (e) {
    // The File snapshot can go stale; get a fresh one from the handle.
    if (!photo.handle) throw e;
    return createImageBitmap(await photo.handle.getFile(), opts);
  }
}

/**
 * Keeps decoded, screen-sized bitmaps for a small window of photos around the
 * current one, and closes everything else so big folders don't leak memory.
 */
export class ImageCache {
  private entries = new Map<string, Entry>();
  private order: string[] = [];
  private active = 0;
  private listeners = new Set<() => void>();

  constructor(private maxConcurrent = 2) {}

  subscribe(fn: () => void) {
    this.listeners.add(fn);
    return () => void this.listeners.delete(fn);
  }

  private emit() {
    this.listeners.forEach((l) => l());
  }

  bitmap(photo: Photo | undefined): ImageBitmap | null {
    return photo ? this.entries.get(photo.key)?.bitmap ?? null : null;
  }

  failed(photo: Photo | undefined) {
    return photo ? this.entries.get(photo.key)?.state === 'error' : false;
  }

  /** Photos in priority order: current first, then neighbours. Anything else is dropped. */
  prime(photos: Photo[]) {
    const keep = new Set(photos.map((p) => p.key));
    for (const [k, e] of this.entries) {
      if (!keep.has(k)) {
        e.dead = true;
        e.bitmap?.close();
        this.entries.delete(k);
      }
    }
    this.order = photos.map((p) => p.key);
    for (const p of photos) {
      if (!this.entries.has(p.key)) {
        this.entries.set(p.key, { photo: p, bitmap: null, state: 'queued', dead: false });
      }
    }
    this.pump();
  }

  private pump() {
    while (this.active < this.maxConcurrent) {
      let next: Entry | undefined;
      for (const k of this.order) {
        const e = this.entries.get(k);
        if (e?.state === 'queued') { next = e; break; }
      }
      if (!next) return;
      const entry = next;
      entry.state = 'loading';
      this.active++;
      const dpr = window.devicePixelRatio || 1;
      decodeFit(entry.photo, window.innerWidth * dpr, window.innerHeight * dpr)
        .then(
          (bmp) => {
            if (entry.dead) bmp.close();
            else {
              entry.bitmap = bmp;
              entry.state = 'ready';
              this.emit();
            }
          },
          () => {
            entry.state = 'error';
            this.emit();
          },
        )
        .finally(() => {
          this.active--;
          this.pump();
        });
    }
  }

  /** Throw everything away (e.g. after the window is resized). */
  clear() {
    for (const e of this.entries.values()) {
      e.dead = true;
      e.bitmap?.close();
    }
    this.entries.clear();
  }

}
