import type { PhotoMeta } from './types';

const nf = new Intl.NumberFormat('en-GB');
export const fmtNum = (n: number) => nf.format(n);

const full = new Intl.DateTimeFormat('en-GB', {
  weekday: 'short', day: 'numeric', month: 'short', year: 'numeric',
  hour: '2-digit', minute: '2-digit', second: '2-digit', timeZone: 'UTC',
});
const dayFmt = new Intl.DateTimeFormat('en-GB', {
  weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC',
});
const shortDay = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });
const timeFmt = new Intl.DateTimeFormat('en-GB', {
  hour: '2-digit', minute: '2-digit', second: '2-digit', timeZone: 'UTC',
});

export const fmtTaken = (ms: number) => full.format(ms);
export const fmtDay = (ms: number) => dayFmt.format(ms);
export const fmtShortDay = (ms: number) => shortDay.format(ms);
export const fmtTime = (ms: number) => timeFmt.format(ms);

export function dayKey(ms: number | null) {
  if (ms == null) return 'undated';
  return new Date(ms).toISOString().slice(0, 10);
}

export function fmtExposure(m: PhotoMeta): string {
  const parts: string[] = [];
  if (m.exposure) {
    parts.push(m.exposure >= 1 ? `${+m.exposure.toFixed(1)}s` : `1/${Math.round(1 / m.exposure)}s`);
  }
  if (m.fnumber) parts.push(`f/${+m.fnumber.toFixed(1)}`);
  if (m.iso) parts.push(`ISO ${m.iso}`);
  if (m.focal) parts.push(`${Math.round(m.focal)}mm`);
  return parts.join('  ·  ');
}

export function timeAgo(ms: number) {
  const s = (Date.now() - ms) / 1000;
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
  const d = Math.floor(s / 86400);
  if (d === 1) return 'yesterday';
  if (d < 30) return `${d} days ago`;
  return dayFmt.format(ms);
}
