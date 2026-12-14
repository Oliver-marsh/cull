import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { getRightStick, keysDown } from '../lib/input';
import { orientedSize, type Photo } from '../lib/types';
import { Thumb } from './Thumb';

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

/**
 * True 100% view (one image pixel per screen pixel). Pans with the right stick,
 * WASD or by dragging. Stays mounted across photos so the pan position carries
 * over, which makes comparing focus through a burst easy.
 */
export function ZoomLayer(props: { photo: Photo; fit: ImageBitmap | null; start: { x: number; y: number }; onExit: () => void }) {
  const { photo, fit, start, onExit } = props;
  const wrap = useRef<HTMLDivElement>(null);
  const layer = useRef<HTMLDivElement>(null);
  const mini = useRef<HTMLDivElement>(null);
  const placeholder = useRef<HTMLCanvasElement>(null);
  const center = useRef({ ...start });
  const dpr = window.devicePixelRatio || 1;

  const [full, setFull] = useState<{ key: string; url: string; w: number; h: number } | null>(null);
  const ready = full?.key === photo.key;
  const o = orientedSize(photo.meta);
  const natW = ready ? full.w : o.w;
  const natH = ready ? full.h : o.h;
  const W = natW / dpr;
  const H = natH / dpr;
  const dims = useRef({ W, H });
  dims.current = { W, H };

  // Load the full-resolution original for this photo.
  useEffect(() => {
    let url: string | null = null;
    let cancelled = false;
    (async () => {
      const file = photo.handle ? await photo.handle.getFile().catch(() => photo.file) : photo.file;
      url = URL.createObjectURL(file);
      const img = new Image();
      img.src = url;
      try {
        await img.decode();
      } catch {
        return;
      }
      if (!cancelled) setFull({ key: photo.key, url, w: img.naturalWidth, h: img.naturalHeight });
    })();
    return () => {
      cancelled = true;
      if (url) {
        const u = url;
        // give React a frame to swap the <img> out before revoking
        setTimeout(() => URL.revokeObjectURL(u), 1000);
      }
    };
  }, [photo]);

  const apply = () => {
    const el = wrap.current;
    const { W, H } = dims.current;
    if (!el || !layer.current || !W || !H) return;
    const vw = el.clientWidth;
    const vh = el.clientHeight;
    const c = center.current;
    const hx = vw / 2 / W;
    const hy = vh / 2 / H;
    c.x = W > vw ? clamp(c.x, hx, 1 - hx) : 0.5;
    c.y = H > vh ? clamp(c.y, hy, 1 - hy) : 0.5;
    layer.current.style.transform = `translate3d(${Math.round(vw / 2 - c.x * W)}px, ${Math.round(vh / 2 - c.y * H)}px, 0)`;
    if (mini.current) {
      const fw = Math.min(1, vw / W);
      const fh = Math.min(1, vh / H);
      Object.assign(mini.current.style, {
        left: `${(c.x - fw / 2) * 100}%`,
        top: `${(c.y - fh / 2) * 100}%`,
        width: `${fw * 100}%`,
        height: `${fh * 100}%`,
      });
    }
  };
  useLayoutEffect(apply);

  useLayoutEffect(() => {
    const c = placeholder.current;
    if (!c || !fit) return;
    try {
      c.width = fit.width;
      c.height = fit.height;
      c.getContext('2d')!.drawImage(fit, 0, 0);
    } catch {
      /* closed */
    }
  }, [fit]);

  // Right stick / WASD panning.
  useEffect(() => {
    let raf = 0;
    let last = performance.now();
    const tick = (t: number) => {
      const dt = Math.min(0.05, (t - last) / 1000);
      last = t;
      const rs = getRightStick();
      const curve = (v: number) => Math.sign(v) * Math.pow(Math.abs(v), 1.7);
      let vx = curve(rs.x) * 1900;
      let vy = curve(rs.y) * 1900;
      const k = 1100;
      if (keysDown.has('a')) vx -= k;
      if (keysDown.has('d')) vx += k;
      if (keysDown.has('w')) vy -= k;
      if (keysDown.has('s')) vy += k;
      const { W, H } = dims.current;
      if ((vx || vy) && W && H) {
        center.current.x += (vx * dt) / W;
        center.current.y += (vy * dt) / H;
        apply();
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    window.addEventListener('resize', apply);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', apply);
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Drag to pan; a click without dragging leaves zoom.
  const drag = useRef<{ x: number; y: number; cx: number; cy: number; moved: boolean } | null>(null);
  const onDown = (e: React.PointerEvent) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { x: e.clientX, y: e.clientY, cx: center.current.x, cy: center.current.y, moved: false };
  };
  const onMove = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d) return;
    const dx = e.clientX - d.x;
    const dy = e.clientY - d.y;
    if (Math.abs(dx) + Math.abs(dy) > 4) d.moved = true;
    center.current.x = d.cx - dx / dims.current.W;
    center.current.y = d.cy - dy / dims.current.H;
    apply();
  };
  const onUp = () => {
    if (drag.current && !drag.current.moved) onExit();
    drag.current = null;
  };

  return (
    <div className="zoom" ref={wrap} onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp}>
      <div className="zoom-layer" ref={layer} style={{ width: W, height: H }}>
        {!ready && <canvas ref={placeholder} className="zoom-placeholder" />}
        {ready && <img src={full.url} alt="" draggable={false} style={{ width: W, height: H }} />}
      </div>
      <div className="zoom-hud">
        <div className="minimap" style={{ aspectRatio: natW && natH ? `${natW} / ${natH}` : '3 / 2' }}>
          <Thumb photo={photo} prio={3} />
          <div className="minimap-rect" ref={mini} />
        </div>
        <span className="zoom-label">{ready ? '100%' : <span className="spinner small" />}</span>
      </div>
    </div>
  );
}
