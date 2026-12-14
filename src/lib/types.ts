export interface PhotoMeta {
  /** Capture time as a "naive" UTC timestamp (camera clock, no zone). */
  taken: number | null;
  subsec: number;
  orientation: number;
  /** Stored pixel dimensions (before EXIF orientation is applied). */
  width: number;
  height: number;
  exposure: number | null;
  fnumber: number | null;
  iso: number | null;
  focal: number | null;
  model: string | null;
}

export interface Photo {
  relPath: string;
  name: string;
  /** Present in full mode; basic mode (Firefox/Safari) only has the File. */
  handle?: FileSystemFileHandle;
  file: File;
  size: number;
  mtime: number;
  meta: PhotoMeta;
  /** Cache key for thumbnails and metadata. */
  key: string;
}

export interface FolderRecord {
  id: string;
  name: string;
  /** Missing for basic-mode folders (picked with <input webkitdirectory>). */
  handle?: FileSystemDirectoryHandle;
  lastPath: string | null;
  lastIndex: number;
  keepers: string[];
  total: number;
  includeSubfolders: boolean;
  createdAt: number;
  updatedAt: number;
}

export interface Session {
  /** null in basic mode: keepers live in memory and download as a zip. */
  root: FileSystemDirectoryHandle | null;
  folder: FolderRecord;
  photos: Photo[];
}

/** Width/height as displayed, after EXIF orientation. */
export function orientedSize(m: PhotoMeta): { w: number; h: number } {
  const swap = m.orientation >= 5 && m.orientation <= 8;
  return swap ? { w: m.height, h: m.width } : { w: m.width, h: m.height };
}

/** Basic mode only: download the keepers as a zip. progress is 0–100 while zipping, else null. */
export interface ZipAction {
  run: () => void;
  progress: number | null;
}
