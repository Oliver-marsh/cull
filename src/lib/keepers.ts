import type { Photo } from './types';

export const KEEPERS_DIR = 'Keepers';

async function keepersDir(root: FileSystemDirectoryHandle, create: boolean) {
  try {
    return await root.getDirectoryHandle(KEEPERS_DIR, { create });
  } catch (e) {
    if ((e as DOMException).name === 'NotFoundError') return null;
    throw e;
  }
}

async function existing(dir: FileSystemDirectoryHandle, name: string): Promise<File | null> {
  try {
    return await (await dir.getFileHandle(name)).getFile();
  } catch (e) {
    const n = (e as DOMException).name;
    if (n === 'NotFoundError' || n === 'TypeMismatchError') return null;
    throw e;
  }
}

export type KeepResult = 'copied' | 'already-there' | 'name-clash';

/**
 * Copies a photo into Keepers. Never overwrites: if a file with the same name is
 * already there, a same-sized one counts as our copy and anything else is skipped.
 * Only reads the original.
 */
export async function copyToKeepers(root: FileSystemDirectoryHandle, photo: Photo): Promise<KeepResult> {
  const dir = (await keepersDir(root, true))!;
  const there = await existing(dir, photo.name);
  if (there) return there.size === photo.size ? 'already-there' : 'name-clash';

  const source = photo.handle ? await photo.handle.getFile() : photo.file;
  const fh = await dir.getFileHandle(photo.name, { create: true });
  // createWritable writes to a temporary swap file and only commits on close().
  const w = await fh.createWritable({ keepExistingData: false });
  try {
    await w.write(source);
    await w.close();
  } catch (e) {
    await w.abort().catch(() => {});
    await dir.removeEntry(photo.name).catch(() => {});
    throw e;
  }
  return 'copied';
}

export type UnkeepResult = 'removed' | 'not-there' | 'left-alone';

/** Removes the copy from Keepers only, and only if it looks like our copy. */
export async function removeFromKeepers(root: FileSystemDirectoryHandle, photo: Photo): Promise<UnkeepResult> {
  const dir = await keepersDir(root, false);
  if (!dir) return 'not-there';
  const there = await existing(dir, photo.name);
  if (!there) return 'not-there';
  if (there.size !== photo.size) return 'left-alone';
  await dir.removeEntry(photo.name);
  return 'removed';
}

/** The Keepers folder on disk is the source of truth for what has been kept. */
export async function readKeepers(root: FileSystemDirectoryHandle, photos: Photo[]): Promise<Set<string>> {
  const kept = new Set<string>();
  const dir = await keepersDir(root, false);
  if (!dir) return kept;
  const sizes = new Map<string, number>();
  const pending: Promise<void>[] = [];
  for await (const entry of dir.values()) {
    if (entry.kind !== 'file') continue;
    pending.push(entry.getFile().then((f) => void sizes.set(entry.name, f.size)).catch(() => {}));
  }
  await Promise.all(pending);
  for (const p of photos) {
    if (sizes.get(p.name) === p.size) kept.add(p.relPath);
  }
  return kept;
}
