/** Full mode = File System Access API (Chrome/Edge desktop): keepers are copied into a Keepers folder. */
export const fullMode = typeof window.showDirectoryPicker === 'function';

/** Phones and tablets: Cull needs a folder of photos on a computer. */
export function isMobileDevice(): boolean {
  const uaData = (navigator as Navigator & { userAgentData?: { mobile?: boolean } }).userAgentData;
  if (uaData?.mobile) return true;
  const ua = navigator.userAgent;
  if (/Android|iPhone|iPad|iPod|Mobile|Silk|Kindle/i.test(ua)) return true;
  // iPadOS reports itself as a Mac; touch points give it away.
  if (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1) return true;
  return false;
}
