import { memo } from 'react';
import { useThumb } from '../lib/thumbs';
import type { Photo } from '../lib/types';

export const Thumb = memo(function Thumb({ photo, prio = 2, className = '' }: { photo: Photo; prio?: number; className?: string }) {
  const url = useThumb(photo, prio);
  return (
    <span className={`thumb ${url ? 'loaded' : ''} ${className}`}>
      {url && <img src={url} alt="" draggable={false} decoding="async" />}
    </span>
  );
});
