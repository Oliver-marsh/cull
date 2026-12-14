import { useEffect, useState } from 'react';
import { db, getThumb, putThumb } from './db';
import { orientedSize, type Photo } from './types';

interface Job { photo: Photo; prio: number; seq: number }

const MAX_URLS = 1200;

/**
 * Thumbnail service: memory (object URLs, LRU) → IndexedDB → worker pool.
 * Visible items ask with high priority; the rest of the folder fills in slowly
 * in the background so the grid and filmstrip are instant next time.
 */
class ThumbStore {
  private urls = new Map<string, string>();
  private refs = new Map<string, number>();
  private listeners = new Map<string, Set<() => void>>();
  private queue = new Map<string, Job>();
  private inflight = new Set<string>();
  private looking = new Set<string>();
  private idle: Worker[] = [];
  private seq = 0;
  private background: Photo[] = [];
  private bgIndex = 0;
  private workerCount: number;

  constructor() {
    const hc = navigator.hardwareConcurrency || 4;
    this.workerCount = Math.max(1, Math.min(3, Math.floor(hc / 2)));
  }

  private spawn() {
    const w = new Worker(new URL('../workers/thumb.worker.ts', import.meta.url), { type: 'module' });
    w.onmessage = (e: MessageEvent<{ id: string; blob?: Blob; error?: string }>) => {
      const { id, blob } = e.data;
      this.inflight.delete(id);
      if (blob) {
        putThumb(id, blob).catch(() => {});
        if (this.listeners.get(id)?.size) this.setUrl(id, blob);
      }
      this.idle.push(w);
      this.pump();
    };
    return w;
  }

  private ensureWorkers() {
    if (this.idle.length + this.inflight.size > 0 || this.workerCount === 0) return;
    for (let i = 0; i < this.workerCount; i++) this.idle.push(this.spawn());
  }

  url(key: string) {
    return this.urls.get(key) ?? null;
  }

  private setUrl(key: string, blob: Blob) {
    if (this.urls.has(key)) return;
    this.urls.set(key, URL.createObjectURL(blob));
    this.evict();
    this.listeners.get(key)?.forEach((l) => l());
  }

  private evict() {
    if (this.urls.size <= MAX_URLS) return;
    for (const [k, u] of this.urls) {
      if (this.urls.size <= MAX_URLS * 0.85) break;
      if (this.refs.get(k)) continue;
      URL.revokeObjectURL(u);
      this.urls.delete(k);
    }
  }

  watch(photo: Photo, prio: number, fn: () => void) {
    const key = photo.key;
    let set = this.listeners.get(key);
    if (!set) this.listeners.set(key, (set = new Set()));
    set.add(fn);
    this.refs.set(key, (this.refs.get(key) ?? 0) + 1);
    // touch for LRU
    const u = this.urls.get(key);
    if (u) {
      this.urls.delete(key);
      this.urls.set(key, u);
      // It may have arrived between the caller's render and this subscription.
      queueMicrotask(fn);
    } else {
      this.request(photo, prio);
    }
    return () => {
      set!.delete(fn);
      const r = (this.refs.get(key) ?? 1) - 1;
      if (r <= 0) this.refs.delete(key);
      else this.refs.set(key, r);
      const job = this.queue.get(key);
      if (job && !set!.size && job.prio > 0) job.prio = 0;
    };
  }

  private request(photo: Photo, prio: number) {
    const key = photo.key;
    if (this.urls.has(key) || this.inflight.has(key)) return;
    const job = this.queue.get(key);
    if (job) {
      job.prio = Math.max(job.prio, prio);
      job.seq = ++this.seq;
      return;
    }
    if (this.looking.has(key)) return;
    this.looking.add(key);
    getThumb(key)
      .then((blob) => {
        this.looking.delete(key);
        if (blob) this.setUrl(key, blob);
        else {
          this.queue.set(key, { photo, prio, seq: ++this.seq });
          this.pump();
        }
      })
      .catch(() => this.looking.delete(key));
  }

  private pump() {
    this.ensureWorkers();
    while (this.idle.length) {
      let best: Job | null = null;
      for (const j of this.queue.values()) {
        if (!best || j.prio > best.prio || (j.prio === best.prio && j.seq > best.seq)) best = j;
      }
      if (!best) {
        if (!this.fillBackground()) return;
        continue;
      }
      this.queue.delete(best.photo.key);
      this.inflight.add(best.photo.key);
      const { w, h } = orientedSize(best.photo.meta);
      this.idle.pop()!.postMessage({ id: best.photo.key, file: best.photo.file, w, h });
    }
  }

  /** Queues the next few background photos that have no cached thumbnail. */
  private fillBackground(): boolean {
    if (this.bgIndex >= this.background.length) return false;
    const batch = this.background.slice(this.bgIndex, this.bgIndex + 24);
    this.bgIndex += batch.length;
    void (async () => {
      const store = (await db()).transaction('thumbs').store;
      const has = await Promise.all(batch.map((p) => store.getKey(p.key)));
      batch.forEach((p, i) => {
        if (!has[i] && !this.urls.has(p.key) && !this.inflight.has(p.key) && !this.queue.has(p.key)) {
          this.queue.set(p.key, { photo: p, prio: -1, seq: 0 });
        }
      });
      this.pump();
    })();
    return false;
  }

  /** Slowly pre-generate thumbnails for a whole folder, nearest-first from `from`. */
  backgroundFill(photos: Photo[], from = 0) {
    const ordered: Photo[] = [];
    for (let d = 0; ordered.length < photos.length; d++) {
      if (from + d < photos.length) ordered.push(photos[from + d]);
      if (d > 0 && from - d >= 0) ordered.push(photos[from - d]);
      if (from + d >= photos.length && from - d < 0) break;
    }
    this.background = ordered;
    this.bgIndex = 0;
    this.pump();
  }

  /** Drop pending work, e.g. when switching folders. */
  reset() {
    this.queue.clear();
    this.background = [];
    this.bgIndex = 0;
  }
}

export const thumbs = new ThumbStore();

/** Returns an object URL for the photo's thumbnail once it's ready. */
export function useThumb(photo: Photo | undefined, prio = 1): string | null {
  const [, bump] = useState(0);
  useEffect(() => {
    if (!photo) return;
    return thumbs.watch(photo, prio, () => bump((n) => n + 1));
  }, [photo, prio]);
  return photo ? thumbs.url(photo.key) : null;
}
