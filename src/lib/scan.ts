import { getMetaMany, putMetaMany } from './db';
import { readMeta } from './exif';
import type { Photo, PhotoMeta } from './types';
import { KEEPERS_DIR } from './keepers';

const JPEG = /\.jpe?g$/i;

interface Found {
  relPath: string;
  name: string;
  handle?: FileSystemFileHandle;
  file?: File;
}

export type Progress = { phase: 'scan' | 'meta'; done: number; total: number };

async function walk(dir: FileSystemDirectoryHandle, prefix: string, recursive: boolean, out: Found[], onFound: () => void) {
  for await (const entry of dir.values()) {
    if (entry.kind === 'file') {
      if (JPEG.test(entry.name) && !entry.name.startsWith('._')) {
        out.push({ relPath: prefix + entry.name, name: entry.name, handle: entry });
        onFound();
      }
    } else if (recursive) {
      // Never read our own output folder back in, and skip hidden/system folders.
      if (prefix === '' && entry.name.toLowerCase() === KEEPERS_DIR.toLowerCase()) continue;
      if (entry.name.startsWith('.') || entry.name.startsWith('$')) continue;
      await walk(entry, `${prefix}${entry.name}/`, recursive, out, onFound);
    }
  }
}

const collator = new Intl.Collator('en', { numeric: true, sensitivity: 'base' });

export function comparePhotos(a: Photo, b: Photo) {
  const ta = a.meta.taken;
  const tb = b.meta.taken;
  if (ta != null && tb != null) {
    if (ta !== tb) return ta - tb;
    if (a.meta.subsec !== b.meta.subsec) return a.meta.subsec - b.meta.subsec;
  } else if (ta != null) return -1;
  else if (tb != null) return 1;
  return collator.compare(a.relPath, b.relPath);
}

async function pool<T>(items: T[], n: number, fn: (item: T, i: number) => Promise<void>) {
  let next = 0;
  const run = async () => {
    while (next < items.length) {
      const i = next++;
      await fn(items[i], i);
    }
  };
  await Promise.all(Array.from({ length: Math.min(n, items.length) }, run));
}

export async function loadPhotos(
  root: FileSystemDirectoryHandle,
  folderId: string,
  recursive: boolean,
  onProgress: (p: Progress) => void,
): Promise<Photo[]> {
  const found: Found[] = [];
  let lastTick = 0;
  await walk(root, '', recursive, found, () => {
    const now = performance.now();
    if (now - lastTick > 60) {
      lastTick = now;
      onProgress({ phase: 'scan', done: found.length, total: 0 });
    }
  });
  return finish(found, folderId, onProgress);
}

/**
 * Basic mode: the files picked with <input webkitdirectory>. Their
 * webkitRelativePath starts with the chosen folder's own name.
 */
export function folderNameOf(list: File[]): string {
  const first = list.find((f) => f.webkitRelativePath)?.webkitRelativePath ?? '';
  return first.split('/')[0] || 'Photos';
}

export async function loadPhotosFromFiles(
  list: File[],
  folderId: string,
  recursive: boolean,
  onProgress: (p: Progress) => void,
): Promise<Photo[]> {
  const found = pickJpegs(list, recursive);
  onProgress({ phase: 'scan', done: found.length, total: 0 });
  return finish(found, folderId, onProgress);
}

/** The JPEGs Cull would load from a picked file list. */
export function pickJpegs(list: File[], recursive: boolean): Found[] {
  const found: Found[] = [];
  for (const file of list) {
    const parts = (file.webkitRelativePath || file.name).split('/');
    if (parts.length > 1) parts.shift(); // the root folder's name
    const relPath = parts.join('/');
    const name = parts[parts.length - 1];
    if (!JPEG.test(name) || name.startsWith('._')) continue;
    if (parts.length > 1) {
      if (!recursive) continue;
      if (parts[0].toLowerCase() === KEEPERS_DIR.toLowerCase()) continue;
      if (parts.slice(0, -1).some((d) => d.startsWith('.') || d.startsWith('$'))) continue;
    }
    found.push({ relPath, name, file });
  }
  return found;
}

async function finish(found: Found[], folderId: string, onProgress: (p: Progress) => void): Promise<Photo[]> {
  let lastTick = 0;
  const files = new Array<File>(found.length);
  await pool(found, 16, async (f, i) => {
    files[i] = f.file ?? (await f.handle!.getFile());
  });
  const keys = found.map((f, i) => `${folderId}|${f.relPath}|${files[i].size}|${files[i].lastModified}`);
  const cached = await getMetaMany(keys);

  const metas = new Array<PhotoMeta>(found.length);
  const fresh: [string, PhotoMeta][] = [];
  let done = 0;
  onProgress({ phase: 'meta', done, total: found.length });
  await pool(found, 12, async (_f, i) => {
    let m = cached[i];
    if (!m) {
      m = await readMeta(files[i]);
      fresh.push([keys[i], m]);
    }
    metas[i] = m;
    done++;
    const now = performance.now();
    if (now - lastTick > 50) {
      lastTick = now;
      onProgress({ phase: 'meta', done, total: found.length });
    }
  });
  onProgress({ phase: 'meta', done: found.length, total: found.length });
  putMetaMany(fresh).catch(() => {});

  const photos: Photo[] = found.map((f, i) => ({
    relPath: f.relPath,
    name: f.name,
    handle: f.handle,
    file: files[i],
    size: files[i].size,
    mtime: files[i].lastModified,
    meta: metas[i],
    key: keys[i],
  }));
  return photos.sort(comparePhotos);
}
