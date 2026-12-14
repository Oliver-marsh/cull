import type { RefObject } from 'react';
import { useInput, type InputEvt } from '../lib/input';

/**
 * Lets a controller (or arrow keys) move focus between elements marked
 * [data-nav] inside `ref`, and press A to click the focused one.
 */
export function useFocusNav(
  ref: RefObject<HTMLElement | null>,
  extra?: (e: InputEvt) => boolean | void,
  enabled = true,
) {
  useInput((e) => {
    if (extra?.(e)) return;
    const root = ref.current;
    if (!root) return;
    const els = [...root.querySelectorAll<HTMLElement>('[data-nav]')].filter(
      (el) => !el.hasAttribute('disabled') && el.offsetParent !== null,
    );
    if (!els.length) return;
    const i = els.indexOf(document.activeElement as HTMLElement);
    const move = (d: number) => {
      const next = els[i < 0 ? 0 : Math.max(0, Math.min(els.length - 1, i + d))];
      next.focus();
      next.scrollIntoView({ block: 'nearest' });
    };
    if (e.btn === 'Up' || e.btn === 'Left') move(-1);
    else if (e.btn === 'Down' || e.btn === 'Right') move(1);
    else if (e.btn === 'A' && !e.repeat) (i >= 0 ? els[i] : els[0]).click();
  }, enabled);
}
