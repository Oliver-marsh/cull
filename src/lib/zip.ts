import type { Photo } from './types';

/** Zips bigger than this are split into parts so the browser doesn't run out of memory. */
const PART_BYTES = 1024 * 1024 * 1024;

function save(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

function uniqueName(name: string, used: Set<string>) {
  if (!used.has(name.toLowerCase())) return name;
  const dot = name.lastIndexOf('.');
  const base = dot > 0 ? name.slice(0, dot) : name;
  const ext = dot > 0 ? name.slice(dot) : '';
  for (let n = 2; ; n++) {
    const next = `${base} (${n})${ext}`;
    if (!used.has(next.toLowerCase())) return next;
  }
}

/**
 * Downloads the keepers as "<folder> Keepers.zip" (or several parts for very
 * big sets). JPEGs are already compressed, so they are stored, not deflated.
 * Everything happens in this tab; nothing is uploaded.
 */
export async function downloadKeepersZip(
  folderName: string,
  photos: Photo[],
  onProgress?: (pct: number) => void,
): Promise<number> {
  const { default: JSZip } = await import('jszip');
  const parts: Photo[][] = [[]];
  let size = 0;
  for (const p of photos) {
    if (size + p.size > PART_BYTES && parts[parts.length - 1].length) {
      parts.push([]);
      size = 0;
    }
    parts[parts.length - 1].push(p);
    size += p.size;
  }

  const total = photos.reduce((n, p) => n + p.size, 0) || 1;
  let doneBytes = 0;
  for (let i = 0; i < parts.length; i++) {
    const zip = new JSZip();
    const used = new Set<string>();
    for (const p of parts[i]) {
      const name = uniqueName(p.name, used);
      used.add(name.toLowerCase());
      zip.file(name, p.file, { date: new Date(p.mtime), binary: true });
    }
    const partBytes = parts[i].reduce((n, p) => n + p.size, 0);
    const blob = await zip.generateAsync({ type: 'blob', compression: 'STORE', streamFiles: true }, (m) =>
      onProgress?.(((doneBytes + (m.percent / 100) * partBytes) / total) * 100),
    );
    doneBytes += partBytes;
    const suffix = parts.length > 1 ? ` (part ${i + 1} of ${parts.length})` : '';
    save(blob, `${folderName} Keepers${suffix}.zip`);
  }
  onProgress?.(100);
  return parts.length;
}
