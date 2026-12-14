import { toasts } from '../lib/toast';

const ICON: Record<string, string> = { keep: '★', warn: '!', pad: '🎮', info: '' };

export function Toasts() {
  const list = toasts.use();
  return (
    <div className="toasts" aria-live="polite">
      {list.map((t) => (
        <div key={t.id} className={`toast toast-${t.kind}`}>
          {ICON[t.kind] && <span className="toast-icon">{ICON[t.kind]}</span>}
          {t.text}
        </div>
      ))}
    </div>
  );
}
