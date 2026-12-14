import { useLayoutEffect, useRef } from 'react';
import { useThumb } from '../lib/thumbs';
import type { Photo } from '../lib/types';

/** The photo, fit to screen. Shows the thumbnail until the full decode is ready. */
export function Stage(props: {
  photo: Photo;
  bitmap: ImageBitmap | null;
  failed: boolean;
  hidden: boolean;
  onZoomAt: (x: number, y: number) => void;
}) {
  const { photo, bitmap, failed, hidden, onZoomAt } = props;
  const canvas = useRef<HTMLCanvasElement>(null);
  const thumb = useThumb(photo, 3);

  useLayoutEffect(() => {
    const c = canvas.current;
    if (!c || !bitmap) return;
    try {
      c.width = bitmap.width;
      c.height = bitmap.height;
      c.getContext('2d')!.drawImage(bitmap, 0, 0);
    } catch {
      /* bitmap was closed under us; the next one is on its way */
    }
  }, [bitmap]);

  const click = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const c = e.currentTarget;
    const r = c.getBoundingClientRect();
    const s = Math.min(r.width / c.width, r.height / c.height);
    const w = c.width * s;
    const h = c.height * s;
    const x = (e.clientX - r.left - (r.width - w) / 2) / w;
    const y = (e.clientY - r.top - (r.height - h) / 2) / h;
    if (x >= 0 && x <= 1 && y >= 0 && y <= 1) onZoomAt(x, y);
  };

  return (
    <div className={`stage ${hidden ? 'behind' : ''}`}>
      {!bitmap && thumb && <img className="stage-thumb" src={thumb} alt="" draggable={false} />}
      {!bitmap && !thumb && !failed && <div className="spinner" />}
      {failed && <div className="stage-error">Couldn't decode {photo.name}</div>}
      <canvas ref={canvas} className={`stage-canvas ${bitmap ? '' : 'empty'}`} onClick={click} />
    </div>
  );
}
