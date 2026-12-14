import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { fmtExposure, fmtNum, fmtTaken } from '../lib/format';
import { ImageCache } from '../lib/imageCache';
import { activity, rumble, useInput } from '../lib/input';
import { setSetting, settings } from '../lib/settings';
import { toast } from '../lib/toast';
import type { Photo, ZipAction } from '../lib/types';
import { ControlsHint } from './ControlsHint';
import { Filmstrip } from './Filmstrip';
import { Hint } from './Glyph';
import { Menu } from './Menu';
import { Stage } from './Stage';
import { ZoomLayer } from './ZoomLayer';

interface Props {
  photos: Photo[];
  /** Photo indices to walk (keeper review), or null for every photo. */
  list: number[] | null;
  index: number;
  setIndex: (i: number) => void;
  keepers: Set<string>;
  keeperIndices: number[];
  onKeep: (p: Photo) => boolean;
  onUnkeep: (p: Photo) => boolean;
  onEnd: () => void;
  onJump: () => void;
  onSummary: () => void;
  onReview: () => void;
  onExitReview: () => void;
  onChangeFolder: () => void;
  zip?: ZipAction;
}

/** Keeps something rendered for `ms` after it's switched off, for exit animations. */
function useLinger(on: boolean, ms: number) {
  const [v, setV] = useState(on);
  useEffect(() => {
    if (on) setV(true);
    else {
      const t = setTimeout(() => setV(false), ms);
      return () => clearTimeout(t);
    }
  }, [on, ms]);
  return on || v;
}

export function CullView(props: Props) {
  const { photos, list, index, setIndex, keepers, keeperIndices, onKeep, onUnkeep, onEnd } = props;
  const s = settings.use();
  const len = list ? list.length : photos.length;
  const pos = list ? Math.max(0, list.indexOf(index)) : index;
  const at = useCallback((p: number) => (list ? list[p] : p), [list]);
  const photo = photos[at(pos)] ?? photos[index];
  const kept = keepers.has(photo.relPath);

  const [menu, setMenu] = useState(false);
  const [controls, setControls] = useState(false);
  const [zoom, setZoom] = useState<{ x: number; y: number } | null>(null);
  const [filmstrip, setFilmstripState] = useState(s.filmstrip);
  const [burst, setBurst] = useState(0);
  const [unburst, setUnburst] = useState(0);
  const [hint, setHint] = useState(!s.hintSeen);
  const filmMounted = useLinger(filmstrip, 300);

  const setFilmstrip = (v: boolean) => {
    setFilmstripState(v);
    setSetting('filmstrip', v);
  };

  // ---- decoded image window ----
  const cache = useMemo(() => new ImageCache(2), []);
  const [, rerender] = useState(0);
  const [sizeTick, setSizeTick] = useState(0);
  useEffect(() => {
    const un = cache.subscribe(() => rerender((n) => n + 1));
    let t = 0;
    const onResize = () => {
      clearTimeout(t);
      t = window.setTimeout(() => {
        cache.clear();
        setSizeTick((n) => n + 1);
      }, 300);
    };
    window.addEventListener('resize', onResize);
    return () => {
      un();
      cache.clear();
      window.removeEventListener('resize', onResize);
    };
  }, [cache]);

  useEffect(() => {
    const window: Photo[] = [];
    for (const d of [0, 1, 2, 3, -1, -2]) {
      const p = pos + d;
      if (p >= 0 && p < len) window.push(photos[at(p)]);
    }
    cache.prime(window);
  }, [pos, len, at, photos, cache, sizeTick]);

  // ---- overlay fade ----
  const act = activity.use();
  const [awake, setAwake] = useState(true);
  useEffect(() => {
    setAwake(true);
    if (!s.overlayDelay || menu) return;
    const t = setTimeout(() => setAwake(false), s.overlayDelay);
    return () => clearTimeout(t);
  }, [act, s.overlayDelay, menu, index]);
  const lastMove = useRef(0);
  const onMouseMove = () => {
    const now = performance.now();
    if (now - lastMove.current > 200) {
      lastMove.current = now;
      activity.set((n) => n + 1);
    }
  };

  // ---- first-run controls hint ----
  const hintStart = useRef(act);
  const closeHint = useCallback(() => {
    setHint(false);
    setSetting('hintSeen', true);
  }, []);
  useEffect(() => {
    if (!hint) return;
    const t = setTimeout(closeHint, 15000);
    return () => clearTimeout(t);
  }, [hint, closeHint]);
  useEffect(() => {
    if (hint && act - hintStart.current > 12) closeHint();
  }, [act, hint, closeHint]);

  // ---- actions ----
  const go = (p: number) => {
    const c = Math.max(0, Math.min(len - 1, p));
    if (c === pos) return;
    setIndex(at(c));
    if (!s.zoomSticky) setZoom(null);
  };

  const jumpKeeper = (dir: 1 | -1) => {
    if (list) return go(pos + dir);
    let target = -1;
    if (dir > 0) target = keeperIndices.find((i) => i > index) ?? -1;
    else for (let k = keeperIndices.length - 1; k >= 0; k--) if (keeperIndices[k] < index) { target = keeperIndices[k]; break; }
    if (target < 0) toast(dir > 0 ? 'No more keepers ahead' : 'No keepers before this one');
    else go(target);
  };

  const doKeep = () => {
    if (onKeep(photo)) {
      setBurst((n) => n + 1);
      rumble();
    } else if (kept) {
      setBurst((n) => n + 1);
    }
  };
  const doUnkeep = () => {
    if (onUnkeep(photo)) {
      setUnburst((n) => n + 1);
      rumble(0.05, 0.2, 40);
    }
  };

  useInput(
    (e) => {
      switch (e.btn) {
        case 'Right':
          if (pos >= len - 1) {
            if (!e.repeat) onEnd();
          } else go(pos + 1);
          break;
        case 'Left': go(pos - 1); break;
        case 'RB': go(pos + 10); break;
        case 'LB': go(pos - 10); break;
        case 'Home': go(0); break;
        case 'End': go(len - 1); break;
        case 'LT': if (!e.repeat) jumpKeeper(-1); break;
        case 'RT': if (!e.repeat) jumpKeeper(1); break;
        case 'A': if (!e.repeat) doKeep(); break;
        case 'B': if (!e.repeat) doUnkeep(); break;
        case 'Y': if (!e.repeat) setZoom((z) => (z ? null : { x: 0.5, y: 0.5 })); break;
        case 'X': if (!e.repeat) setFilmstrip(!filmstrip); break;
        case 'Start': if (!e.repeat) setMenu(true); break;
        case 'Select':
          if (!e.repeat) {
            setSetting('overlayOn', !s.overlayOn);
            toast(s.overlayOn ? 'Info hidden' : 'Info shown');
          }
          break;
      }
    },
    !menu && !controls,
  );
  useInput((e) => !e.repeat && setControls(false), controls);

  const showInfo = s.overlayOn && awake;
  const exif = fmtExposure(photo.meta);

  return (
    <div className={`cull screen-in ${awake ? '' : 'idle'}`} onMouseMove={onMouseMove}>
      <Stage
        photo={photo}
        bitmap={cache.bitmap(photo)}
        failed={cache.failed(photo)}
        hidden={!!zoom}
        onZoomAt={(x, y) => setZoom({ x, y })}
      />
      {zoom && <ZoomLayer photo={photo} fit={cache.bitmap(photo)} start={zoom} onExit={() => setZoom(null)} />}

      {burst > 0 && (
        <div key={`b${burst}`} className="burst" aria-hidden>
          <span className="burst-ring" />
          <span className="burst-ring two" />
          <svg className="burst-star" viewBox="0 0 24 24">
            <path d="M12 2.6l2.9 6 6.6.8-4.9 4.5 1.3 6.5L12 17.2 6.1 20.4l1.3-6.5L2.5 9.4l6.6-.8z" />
          </svg>
        </div>
      )}
      {burst > 0 && <div key={`g${burst}`} className="keep-glow" aria-hidden />}
      {unburst > 0 && (
        <div key={`u${unburst}`} className="unburst" aria-hidden>
          <svg viewBox="0 0 24 24">
            <path d="M12 2.6l2.9 6 6.6.8-4.9 4.5 1.3 6.5L12 17.2 6.1 20.4l1.3-6.5L2.5 9.4l6.6-.8z" />
          </svg>
        </div>
      )}

      <div className={`overlay-top ${showInfo ? 'show' : ''}`}>
        <div className="ov-info">
          <div className="ov-count">
            <strong>{fmtNum(pos + 1)}</strong>
            <span> / {fmtNum(len)}</span>
          </div>
          <div className="ov-name">{photo.relPath}</div>
          <div className="ov-time">{photo.meta.taken != null ? fmtTaken(photo.meta.taken) : 'No capture date'}</div>
          {exif && <div className="ov-exif">{exif}</div>}
        </div>
        {list && <div className="ov-mode">Reviewing keepers</div>}
      </div>

      <div key={`k${burst}-${unburst}`} className={`badge ${kept ? 'on' : ''} ${showInfo ? 'full' : ''}`}>
        <svg viewBox="0 0 24 24">
          <path d="M12 2.6l2.9 6 6.6.8-4.9 4.5 1.3 6.5L12 17.2 6.1 20.4l1.3-6.5L2.5 9.4l6.6-.8z" />
        </svg>
        <span>Keeper</span>
      </div>

      <div className={`overlay-legend ${showInfo && !filmstrip && !hint ? 'show' : ''}`}>
        <Hint btn="A" label={kept ? 'Kept' : 'Keep'} />
        {kept && <Hint btn="B" label="Unkeep" />}
        <Hint btn="Y" label={zoom ? 'Fit' : '100%'} />
        <Hint btn="X" label="Filmstrip" />
        <Hint btn="Start" label="Menu" />
      </div>

      {filmMounted && (
        <Filmstrip
          open={filmstrip}
          photos={photos}
          list={list}
          pos={pos}
          len={len}
          keepers={keepers}
          onPick={(p) => go(p)}
        />
      )}

      {hint && !menu && <ControlsHint compact onClose={closeHint} />}
      {controls && <ControlsHint onClose={() => setControls(false)} />}
      {menu && (
        <Menu
          inReview={!!list}
          keeperCount={keeperIndices.length}
          filmstrip={filmstrip}
          setFilmstrip={setFilmstrip}
          onClose={() => setMenu(false)}
          onJump={props.onJump}
          onSummary={props.onSummary}
          onReview={props.onReview}
          onExitReview={props.onExitReview}
          onControls={() => {
            setMenu(false);
            setControls(true);
          }}
          onChangeFolder={props.onChangeFolder}
          zip={props.zip}
        />
      )}
    </div>
  );
}
