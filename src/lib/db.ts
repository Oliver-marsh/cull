import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import type { FolderRecord, PhotoMeta } from './types';

interface CullDB extends DBSchema {
  folders: { key: string; value: FolderRecord };
  meta: { key: string; value: PhotoMeta };
  thumbs: { key: string; value: Blob };
}

let dbp: Promise<IDBPDatabase<CullDB>> | null = null;

export function db() {
  dbp ??= openDB<CullDB>('cull', 1, {
    upgrade(d) {
      d.createObjectStore('folders', { keyPath: 'id' });
      d.createObjectStore('meta');
      d.createObjectStore('thumbs');
    },
  });
  return dbp;
}

export async function allFolders(): Promise<FolderRecord[]> {
  const list = await (await db()).getAll('folders');
  return list.sort((a, b) => b.updatedAt - a.updatedAt);
}

export async function saveFolder(rec: FolderRecord) {
  await (await db()).put('folders', rec);
}

export async function forgetFolder(id: string) {
  await (await db()).delete('folders', id);
}

/** Finds the stored record for this directory, or makes a new one. */
export async function findOrCreateFolder(handle: FileSystemDirectoryHandle): Promise<FolderRecord> {
  for (const rec of await allFolders()) {
    try {
      if (rec.handle && (await rec.handle.isSameEntry(handle))) {
        rec.handle = handle;
        return rec;
      }
    } catch {
      /* stale handle */
    }
  }
  return newFolder(handle.name, handle);
}

/**
 * Basic mode has no handles, so a folder is recognised by its name and photo
 * count (good enough to resume progress when the same folder is picked again).
 */
export async function findFolderByName(name: string, total: number): Promise<FolderRecord> {
  const list = await allFolders();
  const hit =
    list.find((r) => !r.handle && r.name === name && r.total === total) ??
    list.find((r) => !r.handle && r.name === name);
  return hit ?? newFolder(name);
}

function newFolder(name: string, handle?: FileSystemDirectoryHandle): FolderRecord {
  const now = Date.now();
  return {
    id: crypto.randomUUID(),
    name,
    handle,
    lastPath: null,
    lastIndex: 0,
    keepers: [],
    total: 0,
    includeSubfolders: false,
    createdAt: now,
    updatedAt: now,
  };
}

export async function getMetaMany(keys: string[]): Promise<(PhotoMeta | undefined)[]> {
  const tx = (await db()).transaction('meta');
  const out = await Promise.all(keys.map((k) => tx.store.get(k)));
  await tx.done;
  return out;
}

export async function putMetaMany(entries: [string, PhotoMeta][]) {
  if (!entries.length) return;
  const tx = (await db()).transaction('meta', 'readwrite');
  await Promise.all(entries.map(([k, v]) => tx.store.put(v, k)));
  await tx.done;
}

export async function getThumb(key: string) {
  return (await db()).get('thumbs', key);
}

export async function putThumb(key: string, blob: Blob) {
  await (await db()).put('thumbs', blob, key);
}
