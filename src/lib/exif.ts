import type { PhotoMeta } from './types';

export function emptyMeta(): PhotoMeta {
  return {
    taken: null, subsec: 0, orientation: 1, width: 0, height: 0,
    exposure: null, fnumber: null, iso: null, focal: null, model: null,
  };
}

/** Reads capture date, orientation, size and exposure info from a JPEG's header. */
export async function readMeta(file: File): Promise<PhotoMeta> {
  const buf = await file.slice(0, 256 * 1024).arrayBuffer();
  try {
    return parseJpeg(new DataView(buf));
  } catch {
    return emptyMeta();
  }
}

const TYPE_SIZE: Record<number, number> = { 1: 1, 2: 1, 3: 2, 4: 4, 5: 8, 7: 1, 9: 4, 10: 8 };

function parseJpeg(dv: DataView): PhotoMeta {
  const meta = emptyMeta();
  if (dv.getUint16(0) !== 0xffd8) return meta;
  let off = 2;
  let sofW = 0;
  let sofH = 0;
  while (off + 4 <= dv.byteLength) {
    const marker = dv.getUint16(off);
    if ((marker & 0xff00) !== 0xff00) break;
    if (marker === 0xffd9 || marker === 0xffda) break;
    const len = dv.getUint16(off + 2);
    if (marker === 0xffe1 && off + 10 < dv.byteLength && ascii(dv, off + 4, 4) === 'Exif') {
      parseTiff(dv, off + 10, Math.min(dv.byteLength, off + 2 + len), meta);
    } else if (marker >= 0xffc0 && marker <= 0xffcf && marker !== 0xffc4 && marker !== 0xffc8 && marker !== 0xffcc) {
      if (off + 9 <= dv.byteLength) {
        sofH = dv.getUint16(off + 5);
        sofW = dv.getUint16(off + 7);
      }
      break;
    }
    off += 2 + len;
  }
  // The SOF frame size is the real stored size; prefer it over EXIF's claim.
  if (sofW && sofH) {
    meta.width = sofW;
    meta.height = sofH;
  }
  return meta;
}

function ascii(dv: DataView, off: number, len: number) {
  let s = '';
  for (let i = 0; i < len && off + i < dv.byteLength; i++) {
    const c = dv.getUint8(off + i);
    if (c === 0) break;
    s += String.fromCharCode(c);
  }
  return s;
}

function parseTiff(dv: DataView, start: number, end: number, meta: PhotoMeta) {
  const le = dv.getUint16(start) === 0x4949;
  const u16 = (o: number) => dv.getUint16(start + o, le);
  const u32 = (o: number) => dv.getUint32(start + o, le);
  const i32 = (o: number) => dv.getInt32(start + o, le);
  if (u16(2) !== 42) return;

  type Entry = { type: number; count: number; valOff: number };
  const readIfd = (ifdOff: number) => {
    const tags = new Map<number, Entry>();
    if (start + ifdOff + 2 > end) return tags;
    const n = u16(ifdOff);
    for (let i = 0; i < n; i++) {
      const e = ifdOff + 2 + i * 12;
      if (start + e + 12 > end) break;
      const tag = u16(e);
      const type = u16(e + 2);
      const count = u32(e + 4);
      const size = (TYPE_SIZE[type] ?? 1) * count;
      tags.set(tag, { type, count, valOff: size <= 4 ? e + 8 : u32(e + 8) });
    }
    return tags;
  };

  const num = (t: Entry | undefined): number | null => {
    if (!t || start + t.valOff + 4 > end + 8) return null;
    switch (t.type) {
      case 3: return u16(t.valOff);
      case 4: return u32(t.valOff);
      case 9: return i32(t.valOff);
      case 5: { const d = u32(t.valOff + 4); return d ? u32(t.valOff) / d : null; }
      case 10: { const d = i32(t.valOff + 4); return d ? i32(t.valOff) / d : null; }
      default: return null;
    }
  };
  const str = (t: Entry | undefined) => (t && t.type === 2 ? ascii(dv, start + t.valOff, t.count).trim() : null);

  const ifd0 = readIfd(u32(4));
  meta.orientation = num(ifd0.get(0x0112)) ?? 1;
  if (meta.orientation < 1 || meta.orientation > 8) meta.orientation = 1;
  meta.model = str(ifd0.get(0x0110));

  const exifPtr = num(ifd0.get(0x8769));
  let dateStr = str(ifd0.get(0x0132));
  if (exifPtr) {
    const ex = readIfd(exifPtr);
    dateStr = str(ex.get(0x9003)) ?? str(ex.get(0x9004)) ?? dateStr;
    const sub = str(ex.get(0x9291));
    if (sub && /^\d+$/.test(sub)) meta.subsec = Number(`0.${sub}`);
    meta.exposure = num(ex.get(0x829a));
    meta.fnumber = num(ex.get(0x829d));
    meta.iso = num(ex.get(0x8827));
    meta.focal = num(ex.get(0x920a));
    meta.width = num(ex.get(0xa002)) ?? 0;
    meta.height = num(ex.get(0xa003)) ?? 0;
  }
  meta.taken = parseExifDate(dateStr);
}

function parseExifDate(s: string | null): number | null {
  const m = s?.match(/^(\d{4}):(\d{2}):(\d{2})[ T](\d{2}):(\d{2}):(\d{2})/);
  if (!m) return null;
  const [y, mo, d, h, mi, se] = m.slice(1).map(Number);
  if (!y || !mo || !d) return null;
  return Date.UTC(y, mo - 1, d, h, mi, se);
}
