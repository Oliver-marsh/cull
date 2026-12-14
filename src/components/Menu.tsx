import { useState } from 'react';
import { fmtNum } from '../lib/format';
import { useInput } from '../lib/input';
import { setSetting, settings, type Settings } from '../lib/settings';
import type { ZipAction } from '../lib/types';
import { Hint } from './Glyph';

type Item =
  | { kind: 'action'; label: string; detail?: string; run: () => void }
  | { kind: 'choice'; label: string; key: keyof Settings; options: [unknown, string][] };

export function Menu(props: {
  inReview: boolean;
  keeperCount: number;
  filmstrip: boolean;
  setFilmstrip: (v: boolean) => void;
  onClose: () => void;
  onJump: () => void;
  onSummary: () => void;
  onReview: () => void;
  onExitReview: () => void;
  onControls: () => void;
  onChangeFolder: () => void;
  zip?: ZipAction;
}) {
  const s = settings.use();
  const [page, setPage] = useState<'main' | 'settings'>('main');
  const [sel, setSel] = useState(0);
  const p = props;

  const main: Item[] = [
    { kind: 'action', label: 'Resume', run: p.onClose },
    { kind: 'action', label: 'Jump to photo or date', run: p.onJump },
    { kind: 'action', label: 'Summary', run: p.onSummary },
    p.inReview
      ? { kind: 'action', label: 'Back to all photos', run: () => { p.onExitReview(); p.onClose(); } }
      : { kind: 'action', label: 'Review keepers', detail: fmtNum(p.keeperCount), run: () => { p.onReview(); p.onClose(); } },
    ...(p.zip
      ? [{ kind: 'action', label: 'Download keepers (.zip)', detail: p.zip.progress != null ? `${Math.round(p.zip.progress)}%` : undefined, run: p.zip.run } as Item]
      : []),
    { kind: 'action', label: 'Controls', run: p.onControls },
    { kind: 'action', label: 'Settings', detail: '›', run: () => { setPage('settings'); setSel(0); } },
    { kind: 'action', label: 'Choose another folder', run: p.onChangeFolder },
  ];

  const prefs: Item[] = [
    { kind: 'choice', label: 'Info overlay', key: 'overlayDelay', options: [[2500, 'Fades after 2.5 s'], [5000, 'Fades after 5 s'], [0, 'Always shown']] },
    { kind: 'choice', label: 'Info visible', key: 'overlayOn', options: [[true, 'On'], [false, 'Off']] },
    { kind: 'choice', label: 'Filmstrip', key: 'filmstrip', options: [[true, 'On'], [false, 'Off']] },
    { kind: 'choice', label: 'Zoom stays on between photos', key: 'zoomSticky', options: [[true, 'On'], [false, 'Off']] },
    { kind: 'choice', label: 'Controller vibration', key: 'rumble', options: [[true, 'On'], [false, 'Off']] },
    { kind: 'choice', label: 'Include subfolders (next open)', key: 'includeSubfolders', options: [[true, 'On'], [false, 'Off']] },
  ];

  const items = page === 'main' ? main : prefs;

  const cycle = (item: Item, dir: number) => {
    if (item.kind !== 'choice') return;
    const i = item.options.findIndex(([v]) => v === s[item.key]);
    const next = item.options[(i + dir + item.options.length) % item.options.length][0];
    if (item.key === 'filmstrip') p.setFilmstrip(next as boolean);
    else setSetting(item.key, next as never);
  };

  const activate = (item: Item) => (item.kind === 'action' ? item.run() : cycle(item, 1));

  useInput((e) => {
    switch (e.btn) {
      case 'Up': setSel((v) => (v - 1 + items.length) % items.length); break;
      case 'Down': setSel((v) => (v + 1) % items.length); break;
      case 'Left': cycle(items[sel], -1); break;
      case 'Right': cycle(items[sel], 1); break;
      case 'A': if (!e.repeat) activate(items[sel]); break;
      case 'B': if (!e.repeat) { if (page === 'settings') { setPage('main'); setSel(main.findIndex((i) => i.label === 'Settings')); } else p.onClose(); } break;
      case 'Start': if (!e.repeat) p.onClose(); break;
    }
  });

  const valueOf = (item: Item) => {
    if (item.kind !== 'choice') return item.detail;
    const v = item.key === 'filmstrip' ? p.filmstrip : s[item.key];
    return item.options.find(([o]) => o === v)?.[1];
  };

  return (
    <div className="modal-backdrop" onClick={p.onClose}>
      <div className="menu" onClick={(e) => e.stopPropagation()}>
        <div className="menu-title">
          {page === 'settings' && (
            <button className="icon-btn" onClick={() => { setPage('main'); setSel(main.findIndex((i) => i.label === 'Settings')); }}>‹</button>
          )}
          {page === 'main' ? 'Menu' : 'Settings'}
        </div>
        {items.map((item, i) => (
          <button
            key={item.label}
            className={`menu-item ${i === sel ? 'sel' : ''}`}
            onMouseEnter={() => setSel(i)}
            onClick={() => activate(item)}
          >
            <span>{item.label}</span>
            <span className={`menu-value ${item.kind === 'choice' ? 'choice' : ''}`}>
              {item.kind === 'choice' && <span className="chev">‹</span>}
              {valueOf(item)}
              {item.kind === 'choice' && <span className="chev">›</span>}
            </span>
          </button>
        ))}
        <div className="menu-legend">
          <Hint btn="A" label="Select" />
          <Hint btn="B" label={page === 'main' ? 'Close' : 'Back'} />
        </div>
      </div>
    </div>
  );
}
