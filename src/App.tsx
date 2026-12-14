import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { findFolderByName, findOrCreateFolder, saveFolder } from './lib/db';
import { copyToKeepers, readKeepers, removeFromKeepers } from './lib/keepers';
import { folderNameOf, loadPhotos, loadPhotosFromFiles, pickJpegs, type Progress } from './lib/scan';
import { fullMode, isMobileDevice } from './lib/platform';
import { downloadKeepersZip } from './lib/zip';
import { settings } from './lib/settings';
import { thumbs } from './lib/thumbs';
import { toast } from './lib/toast';
import type { Photo, Session } from './lib/types';
import { Home } from './components/Home';
import { Loading } from './components/Loading';
import { StartScreen } from './components/StartScreen';
import { CullView } from './components/CullView';
import { Summary } from './components/Summary';
import { Toasts } from './components/Toasts';
import { MobileScreen } from './components/MobileScreen';

type Screen = 'home' | 'loading' | 'start' | 'cull' | 'summary';

async function ensurePermission(handle: FileSystemDirectoryHandle) {
  const opts = { mode: 'readwrite' as const };
  if (typeof handle.queryPermission !== 'function') return true;
  if ((await handle.queryPermission(opts)) === 'granted') return true;
  try {
    return (await handle.requestPermission(opts)) === 'granted';
  } catch {
    return false;
  }
}

const errText = (e: unknown) => (e instanceof Error ? e.message : String(e));

export default function App() {
  const [screen, setScreen] = useState<Screen>('home');
  const [mobile, setMobile] = useState(isMobileDevice);
  const [session, setSession] = useState<Session | null>(null);
  const [progress, setProgress] = useState<Progress & { name: string }>({ phase: 'scan', done: 0, total: 0, name: '' });
  const [keepers, setKeepers] = useState<Set<string>>(new Set());
  const [index, setIndex] = useState(0);
  const [resumeIndex, setResumeIndex] = useState(-1);
  /** When set, culling walks only these photo indices (keeper review). */
  const [review, setReview] = useState<number[] | null>(null);

  const keepersRef = useRef(keepers);
  keepersRef.current = keepers;
  const sessionRef = useRef(session);
  sessionRef.current = session;
  const indexRef = useRef(index);
  indexRef.current = index;

  // ---- open a folder ---------------------------------------------------------
  const openFolder = useCallback(async (handle: FileSystemDirectoryHandle) => {
    if (!(await ensurePermission(handle))) {
      toast('Cull needs permission to read this folder and write Keepers', 'warn', 4000);
      return;
    }
    thumbs.reset();
    setProgress({ phase: 'scan', done: 0, total: 0, name: handle.name });
    setScreen('loading');
    try {
      const rec = await findOrCreateFolder(handle);
      const recursive = settings.get().includeSubfolders;
      const photos = await loadPhotos(handle, rec.id, recursive, (p) => setProgress({ ...p, name: handle.name }));
      if (!photos.length) {
        toast(recursive ? 'No JPEGs in that folder or its subfolders' : 'No JPEGs in that folder', 'warn', 3500);
        setScreen('home');
        return;
      }
      const kept = await readKeepers(handle, photos);
      const resume = rec.lastPath ? photos.findIndex((p) => p.relPath === rec.lastPath) : -1;
      Object.assign(rec, {
        name: handle.name,
        total: photos.length,
        includeSubfolders: recursive,
        keepers: [...kept],
        updatedAt: Date.now(),
      });
      await saveFolder(rec);
      setSession({ root: handle, folder: rec, photos });
      setKeepers(kept);
      setResumeIndex(resume);
      setIndex(Math.max(0, resume));
      setReview(null);
      thumbs.backgroundFill(photos, Math.max(0, resume));
      setScreen('start');
    } catch (e) {
      toast(`Couldn't read the folder: ${errText(e)}`, 'warn', 5000);
      setScreen('home');
    }
  }, []);

  // ---- basic mode (Firefox / Safari): a picked file list --------------------
  const openFiles = useCallback(async (list: File[]) => {
    const name = folderNameOf(list);
    const recursive = settings.get().includeSubfolders;
    thumbs.reset();
    setProgress({ phase: 'scan', done: 0, total: 0, name });
    setScreen('loading');
    try {
      const rec = await findFolderByName(name, pickJpegs(list, recursive).length);
      const photos = await loadPhotosFromFiles(list, rec.id, recursive, (p) => setProgress({ ...p, name }));
      if (!photos.length) {
        toast(recursive ? 'No JPEGs in that folder or its subfolders' : 'No JPEGs in that folder', 'warn', 3500);
        setScreen('home');
        return;
      }
      const paths = new Set(photos.map((p) => p.relPath));
      const kept = new Set(rec.keepers.filter((k) => paths.has(k)));
      const resume = rec.lastPath ? photos.findIndex((p) => p.relPath === rec.lastPath) : -1;
      Object.assign(rec, { name, total: photos.length, includeSubfolders: recursive, keepers: [...kept], updatedAt: Date.now() });
      await saveFolder(rec);
      setSession({ root: null, folder: rec, photos });
      setKeepers(kept);
      downloaded.current = kept.size ? '' : keyOf(kept);
      setResumeIndex(resume);
      setIndex(Math.max(0, resume));
      setReview(null);
      thumbs.backgroundFill(photos, Math.max(0, resume));
      setScreen('start');
    } catch (e) {
      toast(`Couldn't read the folder: ${errText(e)}`, 'warn', 5000);
      setScreen('home');
    }
  }, []);

  // Which keeper set was last downloaded as a zip (basic mode), to warn before leaving.
  const keyOf = (k: Set<string>) => [...k].sort().join('\n');
  const downloaded = useRef('');
  const [zipping, setZipping] = useState<number | null>(null);
  const downloadKeepers = useCallback(async () => {
    const s = sessionRef.current;
    if (!s || zipping != null) return;
    const kept = s.photos.filter((p) => keepersRef.current.has(p.relPath));
    if (!kept.length) {
      toast('No keepers yet', 'info');
      return;
    }
    setZipping(0);
    try {
      const parts = await downloadKeepersZip(s.folder.name, kept, (pct) => setZipping(pct));
      downloaded.current = keyOf(keepersRef.current);
      toast(parts > 1 ? `Downloaded ${parts} zip files` : 'Keepers zip downloaded', 'info', 3500);
    } catch (e) {
      toast(`Couldn't make the zip: ${errText(e)}`, 'warn', 5000);
    } finally {
      setZipping(null);
    }
  }, [zipping]);

  useEffect(() => {
    if (fullMode || !session) return;
    const warn = (e: BeforeUnloadEvent) => {
      if (keepersRef.current.size && keyOf(keepersRef.current) !== downloaded.current) {
        e.preventDefault();
        e.returnValue = '';
      }
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [session]);

  useEffect(() => {
    if (import.meta.env.DEV) (window as unknown as { __cullOpen: unknown }).__cullOpen = openFolder;
  }, [openFolder]);

  // ---- persistence -----------------------------------------------------------
  const persist = useCallback(() => {
    const s = sessionRef.current;
    if (!s) return;
    const p = s.photos[indexRef.current];
    const rec = s.folder;
    if (p) {
      rec.lastPath = p.relPath;
      rec.lastIndex = indexRef.current;
    }
    rec.keepers = [...keepersRef.current];
    rec.updatedAt = Date.now();
    saveFolder(rec).catch(() => {});
  }, []);

  useEffect(() => {
    if (screen !== 'cull') return;
    const t = setTimeout(persist, 400);
    return () => clearTimeout(t);
  }, [index, keepers, screen, persist]);

  useEffect(() => {
    const flush = () => screen === 'cull' && persist();
    window.addEventListener('pagehide', flush);
    document.addEventListener('visibilitychange', flush);
    return () => {
      window.removeEventListener('pagehide', flush);
      document.removeEventListener('visibilitychange', flush);
    };
  }, [screen, persist]);

  // ---- keep / unkeep ---------------------------------------------------------
  const ops = useRef<Promise<unknown>>(Promise.resolve());
  const enqueue = <T,>(fn: () => Promise<T>) => {
    const p = ops.current.then(fn);
    ops.current = p.catch(() => {});
    return p;
  };
  const mark = (relPath: string, on: boolean) =>
    setKeepers((s) => {
      if (s.has(relPath) === on) return s;
      const n = new Set(s);
      if (on) n.add(relPath);
      else n.delete(relPath);
      return n;
    });

  const keep = useCallback((p: Photo) => {
    const s = sessionRef.current;
    if (!s || keepersRef.current.has(p.relPath)) return false;
    mark(p.relPath, true);
    if (!s.root) return true; // basic mode: kept in memory, downloaded as a zip
    const root = s.root;
    enqueue(() => copyToKeepers(root, p))
      .then((r) => {
        if (r === 'name-clash') {
          mark(p.relPath, false);
          toast(`Skipped: a different “${p.name}” is already in Keepers`, 'warn', 4500);
        }
      })
      .catch((e) => {
        mark(p.relPath, false);
        toast(`Couldn't copy ${p.name}: ${errText(e)}`, 'warn', 5000);
      });
    return true;
  }, []);

  const unkeep = useCallback((p: Photo) => {
    const s = sessionRef.current;
    if (!s || !keepersRef.current.has(p.relPath)) return false;
    mark(p.relPath, false);
    if (!s.root) return true;
    const root = s.root;
    enqueue(() => removeFromKeepers(root, p))
      .then((r) => {
        if (r === 'left-alone') {
          toast(`Unmarked. The ${p.name} in Keepers isn't an exact copy, so it was left alone`, 'warn', 5000);
        }
      })
      .catch((e) => {
        mark(p.relPath, true);
        toast(`Couldn't remove ${p.name} from Keepers: ${errText(e)}`, 'warn', 5000);
      });
    return true;
  }, []);

  // ---- navigation between screens -------------------------------------------
  const keeperIndices = useMemo(
    () => (session ? session.photos.flatMap((p, i) => (keepers.has(p.relPath) ? [i] : [])) : []),
    [session, keepers],
  );

  const startCull = (i: number) => {
    setIndex(i);
    setReview(null);
    setScreen('cull');
  };

  const startReview = () => {
    if (!keeperIndices.length) {
      toast('No keepers yet', 'info');
      return;
    }
    setReview(keeperIndices);
    setIndex(keeperIndices[0]);
    setScreen('cull');
  };

  const leaveCull = (to: Screen) => {
    persist();
    if (to === 'start') setResumeIndex(index);
    setScreen(to);
  };

  if (mobile) return <MobileScreen onContinue={() => setMobile(false)} />;

  const zip = fullMode ? undefined : { run: downloadKeepers, progress: zipping };

  return (
    <div className="app">
      {screen === 'home' && <Home onOpen={openFolder} onOpenFiles={openFiles} />}
      {screen === 'loading' && <Loading progress={progress} />}
      {screen === 'start' && session && (
        <StartScreen
          session={session}
          keepers={keepers}
          resumeIndex={resumeIndex}
          onOpen={startCull}
          onReview={startReview}
          onBack={() => setScreen('home')}
          zip={zip}
        />
      )}
      {screen === 'cull' && session && (
        <CullView
          key={review ? 'review' : 'all'}
          photos={session.photos}
          list={review}
          index={index}
          setIndex={setIndex}
          keepers={keepers}
          keeperIndices={keeperIndices}
          onKeep={keep}
          onUnkeep={unkeep}
          onEnd={() => leaveCull('summary')}
          onJump={() => leaveCull('start')}
          onSummary={() => leaveCull('summary')}
          onReview={startReview}
          onExitReview={() => setReview(null)}
          onChangeFolder={() => leaveCull('home')}
          zip={zip}
        />
      )}
      {screen === 'summary' && session && (
        <Summary
          session={session}
          keepers={keepers}
          keeperIndices={keeperIndices}
          index={index}
          onContinue={() => setScreen('cull')}
          onReview={startReview}
          onStart={() => {
            setResumeIndex(index);
            setScreen('start');
          }}
          onHome={() => setScreen('home')}
          zip={zip}
        />
      )}
      <Toasts />
    </div>
  );
}
