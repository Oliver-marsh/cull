import { memo } from 'react';
import type { Photo } from '../lib/types';
import { Thumb } from './Thumb';

const W = 104;
const STEP = W + 8;
const SPAN = 14;

export const Filmstrip = memo(function Filmstrip(props: {
  open: boolean;
  photos: Photo[];
  list: number[] | null;
  pos: number;
  len: number;
  keepers: Set<string>;
  onPick: (pos: number) => void;
}) {
  const { open, photos, list, pos, len, keepers, onPick } = props;
  const items = [];
  for (let p = Math.max(0, pos - SPAN); p <= Math.min(len - 1, pos + SPAN); p++) {
    const photo = photos[list ? list[p] : p];
    const kept = keepers.has(photo.relPath);
    items.push(
      <div
        key={photo.key}
        className={`film-item ${p === pos ? 'cur' : ''} ${kept ? 'kept' : ''}`}
        style={{ left: p * STEP }}
        onClick={() => onPick(p)}
      >
        <Thumb photo={photo} prio={2} />
        {kept && <span className="film-star">★</span>}
      </div>,
    );
  }
  return (
    <div className={`filmstrip ${open ? 'open' : ''}`}>
      <div className="film-track" style={{ transform: `translateX(${-pos * STEP - W / 2}px)` }}>
        {items}
      </div>
    </div>
  );
});
