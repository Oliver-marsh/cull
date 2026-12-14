import { useEffect, useRef } from 'react';
import type { Btn } from '../lib/input';
import { fullMode } from '../lib/platform';
import { useFocusNav } from './nav';
import { Glyph } from './Glyph';

const ROWS: [Btn[], string][] = [
  [['Left', 'Right'], 'Previous / next photo (hold to fly)'],
  [['A'], 'Keep'],
  [['B'], 'Unkeep'],
  [['Y'], '100% zoom'],
  [['X'], 'Filmstrip'],
  [['LB', 'RB'], 'Back / forward 10'],
  [['LT', 'RT'], 'Previous / next keeper'],
  [['Start'], 'Menu'],
];

export function Welcome({ onChoose, onClose }: { onChoose: () => void; onClose: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const first = useRef<HTMLButtonElement>(null);
  useEffect(() => first.current?.focus(), []);
  useFocusNav(ref, (e) => {
    if ((e.btn === 'B' || e.btn === 'Start') && !e.repeat) {
      onClose();
      return true;
    }
  });

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className="welcome"
        ref={ref}
        role="dialog"
        aria-modal="true"
        aria-labelledby="welcome-title"
        onClick={(e) => e.stopPropagation()}
      >
        <h2 id="welcome-title">Welcome to Cull</h2>
        <p className="welcome-lead">
          Choose a folder of JPEGs, step through them one at a time and keep the good ones.{' '}
          {fullMode
            ? 'Keepers are copied into a Keepers folder next to your photos.'
            : 'When you are done, download your keepers as a zip.'}{' '}
          Your originals are never moved or changed.
        </p>

        <table className="welcome-table">
          <thead>
            <tr>
              <th>Action</th>
              <th>Controller</th>
              <th>Keyboard</th>
            </tr>
          </thead>
          <tbody>
            {ROWS.map(([btns, label]) => (
              <tr key={label}>
                <td>{label}</td>
                <td>
                  <span className="controls-btns">
                    {btns.map((b) => (
                      <Glyph key={b} btn={b} device="xbox" />
                    ))}
                  </span>
                </td>
                <td>
                  <span className="controls-btns">
                    {btns.map((b) => (
                      <Glyph key={b} btn={b} device="keyboard" />
                    ))}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="welcome-note muted">
          Xbox and PlayStation controllers work over USB or Bluetooth. Press any button once so the browser sees it.
        </p>
        <p className="welcome-note privacy-note">
          <span aria-hidden>🔒</span> Your photos stay on your computer. Nothing is uploaded, and there is no tracking.
        </p>

        <div className="welcome-actions">
          <button ref={first} className="btn-primary big" data-nav data-native="1" onClick={onChoose}>
            Choose folder
          </button>
          <button className="btn-ghost" data-nav data-native="1" onClick={onClose}>
            Not now
          </button>
        </div>
      </div>
    </div>
  );
}
