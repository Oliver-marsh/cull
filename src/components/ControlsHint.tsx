import type { Btn } from '../lib/input';
import { Glyph } from './Glyph';

const ROWS: [Btn[], string][] = [
  [['Left', 'Right'], 'Previous / next · hold to fly'],
  [['A'], 'Keep'],
  [['B'], 'Unkeep'],
  [['Y'], '100% zoom · right stick pans'],
  [['X'], 'Filmstrip'],
  [['LB', 'RB'], 'Back / forward 10'],
  [['LT', 'RT'], 'Previous / next keeper'],
  [['Start'], 'Menu'],
  [['Select'], 'Info on / off'],
];

export function ControlsHint({ compact, onClose }: { compact?: boolean; onClose: () => void }) {
  return (
    <div className={compact ? 'controls-hint compact' : 'modal-backdrop'} onClick={compact ? undefined : onClose}>
      <div className="controls-card" onClick={(e) => e.stopPropagation()}>
        <div className="controls-head">
          <span>Controls</span>
          <button className="icon-btn" onClick={onClose} aria-label="Close">×</button>
        </div>
        <div className="controls-grid">
          {ROWS.map(([btns, label]) => (
            <div className="controls-row" key={label}>
              <span className="controls-btns">
                {btns.map((b) => (
                  <Glyph key={b} btn={b} />
                ))}
              </span>
              <span>{label}</span>
            </div>
          ))}
        </div>
        {!compact && <div className="controls-foot muted">Zoomed in: W A S D or drag to pan · click a photo to zoom there</div>}
      </div>
    </div>
  );
}
