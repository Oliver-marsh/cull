import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { dayKey, fmtDay, fmtNum, fmtShortDay, fmtTime } from '../lib/format';
import { useInput } from '../lib/input';
import type { Photo, Session, ZipAction } from '../lib/types';
import { Hint } from './Glyph';
import { Thumb } from './Thumb';

interface Day { key: string; label: string; first: number; count: number; kept: number }

function groupDays(photos: Photo[], keepers: Set<string>): Day[] {
  const days: Day[] = [];
  photos.forEach((p, i) => {
    const k = dayKey(p.meta.taken);
    let d = days[days.length - 1];
    if (!d || d.key !== k) {
      d = { key: k, label: p.meta.taken != null ? fmtDay(p.meta.taken) : 'No capture date', first: i, count: 0, kept: 0 };
      days.push(d);
    }
    d.count++;
    if (keepers.has(p.relPath)) d.kept++;
  });
  return days;
}

const GAP = 6;
const MIN_CELL = 176;

export function StartScreen(props: {
  session: Session;
  keepers: Set<string>;
  resumeIndex: number;
  onOpen: (i: number) => void;
  onReview: () => void;
  onBack: () => void;
  zip?: ZipAction;
}) {
  const { session, keepers, resumeIndex, onOpen, onReview, onBack, zip } = props;
  const { photos, folder } = session;
  const days = useMemo(() => groupDays(photos, keepers), [photos, keepers]);
  const dayStarts = useMemo(() => new Set(days.map((d) => d.first)), [days]);
  const [sel, setSel] = useState(Math.max(0, resumeIndex));

  // ---- virtualised grid geometry ----
  const gridRef = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  const [scrollTop, setScrollTop] = useState(0);
  useLayoutEffect(() => {
    const el = gridRef.current!;
    const ro = new ResizeObserver(() => setSize({ w: el.clientWidth, h: el.clientHeight }));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const cols = Math.max(2, Math.floor((size.w + GAP) / (MIN_CELL + GAP)));
  const cellW = size.w ? (size.w - GAP * (cols - 1)) / cols : MIN_CELL;
  const cellH = Math.round(cellW * (2 / 3));
  const rowH = cellH + GAP;
  const rows = Math.ceil(photos.length / cols);
  const firstRow = Math.max(0, Math.floor(scrollTop / rowH) - 2);
  const lastRow = Math.min(rows - 1, Math.ceil((scrollTop + size.h) / rowH) + 2);

  const scrollToIndex = (i: number, align: 'nearest' | 'start' | 'center') => {
    const el = gridRef.current;
    if (!el || !size.h) return;
    const top = Math.floor(i / cols) * rowH;
    if (align === 'start') el.scrollTop = top - GAP;
    else if (align === 'center') el.scrollTop = top - size.h / 2 + cellH / 2;
    else if (top < el.scrollTop) el.scrollTop = top - GAP;
    else if (top + cellH > el.scrollTop + size.h) el.scrollTop = top + cellH - size.h + GAP;
  };

  // centre on the resume point once the grid has a size
  const centred = useRef(false);
  useEffect(() => {
    if (!centred.current && size.h) {
      centred.current = true;
      scrollToIndex(sel, 'center');
    }
  });
  const hovered = useRef(false);
  useEffect(() => {
    if (hovered.current) hovered.current = false;
    else scrollToIndex(sel, 'nearest');
  }, [sel]); // eslint-disable-line react-hooks/exhaustive-deps

  const dayOf = (i: number) => {
    let lo = 0;
    let hi = days.length - 1;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (days[mid].first <= i) lo = mid;
      else hi = mid - 1;
    }
    return lo;
  };
  const selDay = dayOf(sel);
  const topDay = days[dayOf(Math.min(photos.length - 1, Math.floor(scrollTop / rowH + 0.3) * cols))];

  const railRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    railRef.current?.querySelector('.day.active')?.scrollIntoView({ block: 'nearest' });
  }, [selDay]);

  const jumpDay = (d: number) => {
    const day = days[Math.max(0, Math.min(days.length - 1, d))];
    setSel(day.first);
    scrollToIndex(day.first, 'start');
  };

  useInput((e) => {
    const n = photos.length;
    switch (e.btn) {
      case 'Left': setSel((s) => Math.max(0, s - 1)); break;
      case 'Right': setSel((s) => Math.min(n - 1, s + 1)); break;
      case 'Up': setSel((s) => Math.max(0, s - cols)); break;
      case 'Down': setSel((s) => Math.min(n - 1, s + cols)); break;
      case 'LB': jumpDay(selDay - (sel === days[selDay].first ? 1 : 0)); break;
      case 'RB': jumpDay(selDay + 1); break;
      case 'Home': setSel(0); break;
      case 'End': setSel(n - 1); break;
      case 'A': if (!e.repeat) onOpen(sel); break;
      case 'Start': if (!e.repeat) onOpen(resumeIndex >= 0 ? resumeIndex : 0); break;
      case 'Y': if (!e.repeat) onOpen(0); break;
      case 'X': if (!e.repeat) onReview(); break;
      case 'B': if (!e.repeat) onBack(); break;
    }
  });

  const first = photos.find((p) => p.meta.taken != null)?.meta.taken;
  const last = [...photos].reverse().find((p) => p.meta.taken != null)?.meta.taken;
  const resumePhoto = resumeIndex >= 0 ? photos[resumeIndex] : undefined;

  const cells = [];
  for (let r = firstRow; r <= lastRow; r++) {
    for (let c = 0; c < cols; c++) {
      const i = r * cols + c;
      if (i >= photos.length) break;
      const p = photos[i];
      const kept = keepers.has(p.relPath);
      cells.push(
        <div
          key={p.key}
          className={`cell ${i === sel ? 'sel' : ''} ${kept ? 'kept' : ''}`}
          style={{ transform: `translate(${c * (cellW + GAP)}px, ${r * rowH}px)`, width: cellW, height: cellH }}
          onClick={() => onOpen(i)}
          onMouseEnter={() => {
            hovered.current = true;
            setSel(i);
          }}
          title={p.relPath}
        >
          <Thumb photo={p} prio={2} />
          {dayStarts.has(i) && p.meta.taken != null && <span className="cell-day">{fmtShortDay(p.meta.taken)}</span>}
          {i === resumeIndex && <span className="cell-resume">Left off here</span>}
          {kept && <span className="cell-star">★</span>}
          <span className="cell-num">{fmtNum(i + 1)}</span>
        </div>,
      );
    }
  }

  return (
    <div className="start screen-in">
      <header className="start-head">
        <button className="back" onClick={onBack}>‹ Folders</button>
        <div className="start-title">
          <h2>{folder.name}</h2>
          <div className="start-stats">
            {fmtNum(photos.length)} photos
            <span className="dot" />
            <span className="gold">{fmtNum(keepers.size)} kept</span>
            {first != null && last != null && (
              <>
                <span className="dot" />
                {fmtShortDay(first) === fmtShortDay(last) ? fmtDay(first) : `${fmtShortDay(first)} – ${fmtDay(last)}`}
              </>
            )}
          </div>
        </div>
        <div className="start-actions">
          {resumePhoto && (
            <button className="resume-card" onClick={() => onOpen(resumeIndex)}>
              <Thumb photo={resumePhoto} prio={3} />
              <span>
                <strong>Resume where I left off</strong>
                <small>
                  Photo {fmtNum(resumeIndex + 1)} of {fmtNum(photos.length)}
                </small>
              </span>
            </button>
          )}
          <button className={resumePhoto ? 'btn-ghost' : 'btn-primary'} onClick={() => onOpen(0)}>
            Start from the beginning
          </button>
          {keepers.size > 0 && (
            <button className="btn-ghost" onClick={onReview}>
              Review keepers <span className="gold">{fmtNum(keepers.size)}</span>
            </button>
          )}
          {zip && keepers.size > 0 && (
            <button className="btn-ghost" onClick={zip.run} disabled={zip.progress != null}>
              {zip.progress != null ? `Zipping… ${Math.round(zip.progress)}%` : 'Download keepers (.zip)'}
            </button>
          )}
        </div>
      </header>

      <div className="start-body">
        <nav className="rail" ref={railRef}>
          {days.map((d, i) => (
            <button key={d.key} className={`day ${i === selDay ? 'active' : ''}`} onClick={() => jumpDay(i)}>
              <span className="day-label">{d.label}</span>
              <span className="day-count">
                {fmtNum(d.count)}
                {d.kept > 0 && <span className="gold"> · {d.kept}★</span>}
              </span>
            </button>
          ))}
        </nav>
        <div className="grid-wrap">
          {topDay && <div className="grid-sticky">{topDay.label}</div>}
          <div className="grid" ref={gridRef} onScroll={(e) => setScrollTop(e.currentTarget.scrollTop)}>
            <div className="grid-inner" style={{ height: rows * rowH }}>
              {cells}
            </div>
          </div>
        </div>
      </div>

      <footer className="legend">
        <span className="legend-sel">
          {photos[sel]?.name}
          {photos[sel]?.meta.taken != null && <span className="muted"> · {fmtTime(photos[sel].meta.taken!)}</span>}
        </span>
        <Hint btn="A" label="Open" />
        {resumePhoto && <Hint btn="Start" label="Resume" />}
        <Hint btn="Y" label="From start" />
        <Hint btn="LB" alt="RB" label="Day" />
        {keepers.size > 0 && <Hint btn="X" label="Keepers" />}
        <Hint btn="B" label="Folders" />
      </footer>
    </div>
  );
}
