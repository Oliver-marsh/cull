import { useEffect, useRef } from 'react';
import { fmtNum } from '../lib/format';
import type { Session, ZipAction } from '../lib/types';
import { useFocusNav } from './nav';
import { Hint } from './Glyph';
import { Thumb } from './Thumb';

export function Summary(props: {
  session: Session;
  keepers: Set<string>;
  keeperIndices: number[];
  index: number;
  onContinue: () => void;
  onReview: () => void;
  onStart: () => void;
  onHome: () => void;
  zip?: ZipAction;
}) {
  const { session, keepers, keeperIndices, index, onContinue, onReview, onStart, onHome, zip } = props;
  const total = session.photos.length;
  const done = index >= total - 1;
  const rate = total ? (keepers.size / total) * 100 : 0;
  const ref = useRef<HTMLDivElement>(null);
  const first = useRef<HTMLButtonElement>(null);

  useEffect(() => first.current?.focus(), []);
  useFocusNav(ref, (e) => {
    if (e.btn === 'B' && !e.repeat) {
      onContinue();
      return true;
    }
    if (e.btn === 'Start' && !e.repeat) {
      onContinue();
      return true;
    }
  });

  const preview = keeperIndices.slice(0, 12);

  return (
    <div className="summary screen-in" ref={ref}>
      <div className="summary-kicker">{done ? 'All done' : 'So far'}</div>
      <div className="summary-big">
        <span className="gold count-up">{fmtNum(keepers.size)}</span>
        <span className="summary-of">
          kept out of {fmtNum(total)}
          <small>
            {rate < 10 ? rate.toFixed(1) : Math.round(rate)}% keep rate
            {!done && ` · at photo ${fmtNum(index + 1)}`}
          </small>
        </span>
      </div>

      {preview.length > 0 && (
        <div className="summary-strip">
          {preview.map((i, n) => (
            <div key={i} className="summary-thumb" style={{ animationDelay: `${n * 45}ms` }}>
              <Thumb photo={session.photos[i]} prio={2} />
            </div>
          ))}
          {keeperIndices.length > preview.length && (
            <div className="summary-more">+{fmtNum(keeperIndices.length - preview.length)}</div>
          )}
        </div>
      )}

      {zip ? (
        <div className="summary-where muted">
          Basic mode: your keepers are only marked in this tab. Download them as a zip to keep them.
        </div>
      ) : (
        <div className="summary-where muted">
          Copies are in <strong>{session.folder.name}/Keepers</strong>
        </div>
      )}

      <div className="summary-actions">
        {zip && (
          <button className="btn-primary" data-nav data-native="1" onClick={zip.run} disabled={!keepers.size || zip.progress != null}>
            {zip.progress != null ? `Zipping… ${Math.round(zip.progress)}%` : 'Download keepers (.zip)'}
          </button>
        )}
        <button ref={first} className={zip ? 'btn-ghost' : 'btn-primary'} data-nav data-native="1" onClick={onReview} disabled={!keepers.size}>
          Review keepers
        </button>
        <button className="btn-ghost" data-nav data-native="1" onClick={onContinue}>
          {done ? 'Back to the last photo' : 'Keep culling'}
        </button>
        <button className="btn-ghost" data-nav data-native="1" onClick={onStart}>
          Jump to a photo
        </button>
        <button className="btn-ghost" data-nav data-native="1" onClick={onHome}>
          Choose another folder
        </button>
      </div>
      <footer className="legend center">
        <Hint btn="A" label="Select" />
        <Hint btn="B" label="Back" />
      </footer>
    </div>
  );
}
