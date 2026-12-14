import { useEffect, useRef, useState } from 'react';
import { allFolders, forgetFolder } from '../lib/db';
import { fmtNum, timeAgo } from '../lib/format';
import { padConnected } from '../lib/input';
import { setSetting, settings } from '../lib/settings';
import { toast } from '../lib/toast';
import type { FolderRecord } from '../lib/types';
import { useFocusNav } from './nav';
import { fullMode } from '../lib/platform';
import { Hint } from './Glyph';
import { Welcome } from './Welcome';

export function Home({
  onOpen,
  onOpenFiles,
}: {
  onOpen: (h: FileSystemDirectoryHandle) => void;
  onOpenFiles: (files: File[]) => void;
}) {
  const s = settings.use();
  const pad = padConnected.use();
  const [recent, setRecent] = useState<FolderRecord[]>([]);
  const [welcome, setWelcome] = useState(!s.welcomeSeen);
  const ref = useRef<HTMLDivElement>(null);
  const chooseRef = useRef<HTMLButtonElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    allFolders()
      .then((list) => setRecent(list.filter((r) => (fullMode ? !!r.handle : !r.handle))))
      .catch(() => {});
    chooseRef.current?.focus();
  }, []);

  useFocusNav(ref, undefined, !welcome);

  const closeWelcome = () => {
    setWelcome(false);
    setSetting('welcomeSeen', true);
    setTimeout(() => chooseRef.current?.focus());
  };

  const choose = async () => {
    if (!fullMode) {
      inputRef.current?.click();
      return;
    }
    try {
      const h = await window.showDirectoryPicker({ id: 'cull', mode: 'readwrite', startIn: 'pictures' });
      onOpen(h);
    } catch (e) {
      const name = (e as DOMException).name;
      if (name === 'SecurityError' || name === 'NotAllowedError') {
        toast('Browsers only open the folder picker from a click or the Enter key', 'info', 4000);
      } else if (name !== 'AbortError') {
        toast(`Couldn't open the folder picker: ${(e as Error).message}`, 'warn');
      }
    }
  };

  const forget = async (id: string) => {
    await forgetFolder(id);
    setRecent((r) => r.filter((x) => x.id !== id));
  };

  return (
    <div className="home screen-in" ref={ref}>
      <div className="home-inner">
        <div className="brand">
          <span className="brand-mark" aria-hidden>
            <span />
          </span>
          <h1>Cull</h1>
        </div>
        <p className="tagline">One photo at a time. Keep the good ones.</p>

        <>
            <button ref={chooseRef} className="btn-primary big" data-nav data-native="1" onClick={choose}>
              Choose folder
            </button>
            {!fullMode && (
              <input
                ref={inputRef}
                type="file"
                hidden
                multiple
                accept="image/jpeg,.jpg,.jpeg"
                {...{ webkitdirectory: '', directory: '' }}
                onChange={(e) => {
                  const files = [...(e.currentTarget.files ?? [])];
                  e.currentTarget.value = '';
                  if (files.length) onOpenFiles(files);
                }}
              />
            )}
            <label className="switch-row">
              <button
                role="switch"
                aria-checked={s.includeSubfolders}
                className={`switch ${s.includeSubfolders ? 'on' : ''}`}
                data-nav
                data-native="1"
                onClick={() => setSetting('includeSubfolders', !s.includeSubfolders)}
              >
                <span />
              </button>
              Include subfolders
            </label>
            <div className={`mode-banner ${fullMode ? 'full' : 'basic'}`} role="status">
              {fullMode ? (
                <>
                  <strong>Full mode.</strong> Keepers are copied into a <em>Keepers</em> folder next to your photos.
                </>
              ) : (
                <>
                  <strong>Basic mode.</strong> This browser can't save into folders, so you'll download your keepers
                  as a zip. For full mode, use Chrome or Edge.
                </>
              )}
            </div>
        </>

        {recent.length > 0 && (
          <div className="recent">
            <div className="section-label">Recent folders</div>
            {!fullMode && <div className="recent-note muted">Choose the same folder again to pick up where you left off.</div>}
            {recent.slice(0, 6).map((r) => {
              const pct = r.total ? ((r.lastIndex + 1) / r.total) * 100 : 0;
              return (
                <div key={r.id} className="recent-row">
                  <button
                    className="recent-item"
                    data-nav
                    data-native="1"
                    onClick={() => (r.handle ? onOpen(r.handle) : inputRef.current?.click())}
                  >
                    <span className="recent-name">{r.name}</span>
                    <span className="recent-meta">
                      {r.lastPath ? `${fmtNum(r.lastIndex + 1)} / ${fmtNum(r.total)}` : `${fmtNum(r.total)} photos`}
                      {'  ·  '}
                      <span className="gold">{fmtNum(r.keepers.length)} kept</span>
                      {'  ·  '}
                      {timeAgo(r.updatedAt)}
                    </span>
                    <span className="recent-bar">
                      <span style={{ width: `${pct}%` }} />
                    </span>
                  </button>
                  <button className="recent-x" title="Forget this folder (files are untouched)" onClick={() => forget(r.id)}>
                    ×
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>
      <div className="home-foot">
        {pad ? <Hint btn="A" label="Select" /> : <span className="muted">Plug in a controller and press any button</span>}
        <span className="muted">🔒 Photos never leave your computer · originals are never changed</span>
        <nav className="home-links">
          <button className="linkish" onClick={() => setWelcome(true)}>Controls</button>
          <a href="/">Home</a>
          <a href="/about/">About</a>
          <a href="/privacy/">Privacy</a>
        </nav>
      </div>
      {welcome && (
        <Welcome
          onClose={closeWelcome}
          onChoose={() => {
            closeWelcome();
            choose();
          }}
        />
      )}
    </div>
  );
}
