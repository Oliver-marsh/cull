import { lastDevice, type Btn, type Device } from '../lib/input';

const KEY_LABEL: Partial<Record<Btn, string>> = {
  A: 'Space', B: '⌫', X: 'F', Y: 'Z', LB: 'PgUp', RB: 'PgDn', LT: ',', RT: '.',
  Start: 'Esc', Select: 'I', Left: '←', Right: '→', Up: '↑', Down: '↓', Home: 'Home', End: 'End',
};

const XBOX: Partial<Record<Btn, [string, string]>> = {
  A: ['A', '#5dbb46'], B: ['B', '#e5484d'], X: ['X', '#3e7bf0'], Y: ['Y', '#f2b705'],
};

const SHOULDER: Record<'xbox' | 'playstation', Partial<Record<Btn, string>>> = {
  xbox: { LB: 'LB', RB: 'RB', LT: 'LT', RT: 'RT', Start: 'Menu', Select: 'View' },
  playstation: { LB: 'L1', RB: 'R1', LT: 'L2', RT: 'R2', Start: 'Options', Select: 'Share' },
};

function PsFace({ btn }: { btn: Btn }) {
  const s = { width: 11, height: 11 };
  const common = { fill: 'none', strokeWidth: 2.2, strokeLinecap: 'round' as const };
  switch (btn) {
    case 'A':
      return <svg viewBox="0 0 12 12" {...s}><path d="M2 2l8 8M10 2l-8 8" stroke="#8fb4ff" {...common} /></svg>;
    case 'B':
      return <svg viewBox="0 0 12 12" {...s}><circle cx="6" cy="6" r="4.2" stroke="#ff6b78" {...common} /></svg>;
    case 'X':
      return <svg viewBox="0 0 12 12" {...s}><rect x="2" y="2" width="8" height="8" rx="0.6" stroke="#f19ad6" {...common} /></svg>;
    case 'Y':
      return <svg viewBox="0 0 12 12" {...s}><path d="M6 1.8L10.4 9.8H1.6Z" stroke="#4fd1b5" strokeLinejoin="round" {...common} /></svg>;
    default:
      return null;
  }
}

function Dpad({ btn }: { btn: Btn }) {
  const rot = { Up: 0, Right: 90, Down: 180, Left: 270 }[btn as 'Up'] ?? 0;
  return (
    <svg viewBox="0 0 16 16" width="15" height="15">
      <path d="M6 1h4v5h5v4h-5v5H6v-5H1V6h5z" fill="rgba(255,255,255,.22)" />
      <path d="M6 1h4v5H6z" fill="#fff" transform={`rotate(${rot} 8 8)`} />
    </svg>
  );
}

export function Glyph({ btn, device }: { btn: Btn; device?: Device }) {
  const live = lastDevice.use();
  const d = device ?? live;
  if (d === 'keyboard') {
    return <kbd className="glyph key">{KEY_LABEL[btn] ?? btn}</kbd>;
  }
  if (btn === 'A' || btn === 'B' || btn === 'X' || btn === 'Y') {
    if (d === 'playstation') return <span className="glyph face ps"><PsFace btn={btn} /></span>;
    const [l, c] = XBOX[btn]!;
    return <span className="glyph face" style={{ color: c }}>{l}</span>;
  }
  if (btn === 'Left' || btn === 'Right' || btn === 'Up' || btn === 'Down') {
    return <span className="glyph dpad"><Dpad btn={btn} /></span>;
  }
  const label = SHOULDER[d][btn] ?? btn;
  return <span className="glyph pill">{label}</span>;
}

/** "(A) Keep" style legend item */
export function Hint({ btn, label, alt }: { btn: Btn; label: string; alt?: Btn }) {
  return (
    <span className="hint">
      <Glyph btn={btn} />
      {alt && <Glyph btn={alt} />}
      <span>{label}</span>
    </span>
  );
}
