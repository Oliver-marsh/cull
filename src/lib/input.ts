import { useEffect, useRef } from 'react';
import { createStore } from './store';
import { settings } from './settings';
import { toast } from './toast';

export type Btn =
  | 'A' | 'B' | 'X' | 'Y' | 'LB' | 'RB' | 'LT' | 'RT'
  | 'Select' | 'Start' | 'Up' | 'Down' | 'Left' | 'Right' | 'Home' | 'End';

export type Device = 'keyboard' | 'xbox' | 'playstation';

export interface InputEvt { btn: Btn; repeat: boolean; device: Device }
type Handler = (e: InputEvt) => void;

/** Whichever input was used last; drives which button glyphs we show. */
export const lastDevice = createStore<Device>('keyboard');
export const padConnected = createStore<Device | null>(null);

// --- handler stack: only the top-most screen/modal receives input ---------
const stack: { current: Handler }[] = [];
function dispatch(e: InputEvt) {
  if (lastDevice.get() !== e.device) lastDevice.set(e.device);
  activity.set((n) => n + 1);
  stack[stack.length - 1]?.current(e);
}
/** Bumps on every input; used to wake the overlay. */
export const activity = createStore(0);

export function useInput(handler: Handler, enabled = true) {
  const ref = useRef(handler);
  ref.current = handler;
  useEffect(() => {
    if (!enabled) return;
    const entry = { current: (e: InputEvt) => ref.current(e) };
    stack.push(entry);
    return () => {
      const i = stack.indexOf(entry);
      if (i >= 0) stack.splice(i, 1);
    };
  }, [enabled]);
}

// --- keyboard ---------------------------------------------------------------
const KEYMAP: Record<string, Btn> = {
  ArrowLeft: 'Left', ArrowRight: 'Right', ArrowUp: 'Up', ArrowDown: 'Down',
  ' ': 'A', Enter: 'A', Backspace: 'B',
  z: 'Y', Z: 'Y', f: 'X', F: 'X',
  Escape: 'Start', i: 'Select', I: 'Select', Tab: 'Select',
  PageUp: 'LB', PageDown: 'RB',
  ',': 'LT', '[': 'LT', '.': 'RT', ']': 'RT',
  Home: 'Home', End: 'End',
};

export const keysDown = new Set<string>();

window.addEventListener('keydown', (e) => {
  const t = e.target as HTMLElement | null;
  if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)) return;
  keysDown.add(e.key.toLowerCase());
  if (e.ctrlKey || e.altKey || e.metaKey) return;
  const btn = KEYMAP[e.key];
  if (!btn) return;
  // Let Enter/Space activate a focused button natively (needed for the folder picker).
  if ((e.key === 'Enter' || e.key === ' ') && t?.tagName === 'BUTTON' && t.dataset.native === '1') return;
  e.preventDefault();
  dispatch({ btn, repeat: e.repeat, device: 'keyboard' });
});
window.addEventListener('keyup', (e) => keysDown.delete(e.key.toLowerCase()));
window.addEventListener('blur', () => keysDown.clear());

// --- gamepad ----------------------------------------------------------------
const PAD_BUTTONS: [number, Btn][] = [
  [0, 'A'], [1, 'B'], [2, 'X'], [3, 'Y'], [4, 'LB'], [5, 'RB'],
  [6, 'LT'], [7, 'RT'], [8, 'Select'], [9, 'Start'],
  [12, 'Up'], [13, 'Down'], [14, 'Left'], [15, 'Right'],
];
const REPEATING = new Set<Btn>(['Up', 'Down', 'Left', 'Right', 'LB', 'RB']);

export function padLayout(id: string): Device {
  if (/xbox|045e|xinput/i.test(id)) return 'xbox';
  // Sony pads report vendor 054c; a DualShock 4 just calls itself "Wireless Controller".
  return /054c|sony|dualsense|dualshock|wireless controller|playstation/i.test(id) ? 'playstation' : 'xbox';
}

export function padName(id: string) {
  if (/dualsense/i.test(id)) return 'DualSense';
  if (/dualshock|054c/i.test(id)) return 'PlayStation controller';
  if (/xbox|045e|xinput/i.test(id)) return 'Xbox controller';
  return id.replace(/\(.*\)/, '').trim() || 'Controller';
}

interface HoldState { since: number; next: number }
const held = new Map<Btn, HoldState>();
let rightStick = { x: 0, y: 0 };
let leftStickMag = 0;
let activePad: Gamepad | null = null;
let lastStickWake = 0;

export const getRightStick = () => rightStick;

function deadzone(v: number, dz = 0.18) {
  const a = Math.abs(v);
  if (a < dz) return 0;
  return Math.sign(v) * ((a - dz) / (1 - dz));
}

function poll() {
  requestAnimationFrame(poll);
  const pads = navigator.getGamepads?.() ?? [];
  let pad: Gamepad | null = null;
  for (const p of pads) if (p && p.connected) { pad = p; if (p === activePad) break; }
  activePad = pad;
  if (!pad) {
    held.clear();
    rightStick = { x: 0, y: 0 };
    return;
  }
  const device = padLayout(pad.id);
  const now = performance.now();
  const pressed = new Set<Btn>();
  for (const [i, btn] of PAD_BUTTONS) {
    const b = pad.buttons[i];
    if (!b) continue;
    const analog = i === 6 || i === 7;
    const wasDown = held.has(btn);
    const down = analog ? b.value > (wasDown ? 0.3 : 0.55) : b.pressed;
    if (down) pressed.add(btn);
  }
  // Left stick works as a d-pad, with hysteresis.
  const ax = pad.axes[0] ?? 0;
  const ay = pad.axes[1] ?? 0;
  const thr = (b: Btn) => (held.has(b) ? 0.35 : 0.55);
  if (ax < -thr('Left')) pressed.add('Left');
  if (ax > thr('Right')) pressed.add('Right');
  if (ay < -thr('Up')) pressed.add('Up');
  if (ay > thr('Down')) pressed.add('Down');
  leftStickMag = Math.max(Math.abs(ax), Math.abs(ay));

  rightStick = { x: deadzone(pad.axes[2] ?? 0), y: deadzone(pad.axes[3] ?? 0) };
  if ((rightStick.x || rightStick.y) && now - lastStickWake > 250) {
    lastStickWake = now;
    if (lastDevice.get() !== device) lastDevice.set(device);
    activity.set((n) => n + 1);
  }

  for (const btn of [...held.keys()]) if (!pressed.has(btn)) held.delete(btn);
  for (const btn of pressed) {
    const h = held.get(btn);
    if (!h) {
      held.set(btn, { since: now, next: now + 340 });
      dispatch({ btn, repeat: false, device });
    } else if (REPEATING.has(btn) && now >= h.next) {
      // Accelerates the longer you hold; a fully tilted stick goes faster still.
      const t = Math.min(1, (now - h.since - 340) / 1400);
      let interval = 120 - 85 * t;
      if (leftStickMag > 0.9 && (btn === 'Left' || btn === 'Right')) interval *= 0.75;
      h.next = now + interval;
      dispatch({ btn, repeat: true, device });
    }
  }
}
requestAnimationFrame(poll);

window.addEventListener('gamepadconnected', (e) => {
  const device = padLayout(e.gamepad.id);
  padConnected.set(device);
  lastDevice.set(device);
  toast(`${padName(e.gamepad.id)} connected`, 'pad');
});
window.addEventListener('gamepaddisconnected', (e) => {
  if (![...(navigator.getGamepads?.() ?? [])].some((p) => p && p.connected)) padConnected.set(null);
  toast(`${padName(e.gamepad.id)} disconnected`, 'warn');
  if (lastDevice.get() !== 'keyboard') lastDevice.set('keyboard');
});

export function rumble(strong = 0.15, weak = 0.55, ms = 70) {
  if (!settings.get().rumble || !activePad) return;
  const act = (activePad as Gamepad & { vibrationActuator?: { playEffect?: Function } }).vibrationActuator;
  act?.playEffect?.('dual-rumble', { duration: ms, strongMagnitude: strong, weakMagnitude: weak })?.catch?.(() => {});
}
