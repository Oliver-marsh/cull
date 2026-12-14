import { createStore } from './store';

export type ToastKind = 'info' | 'keep' | 'warn' | 'pad';
export interface Toast { id: number; text: string; kind: ToastKind }

export const toasts = createStore<Toast[]>([]);
let seq = 0;

export function toast(text: string, kind: ToastKind = 'info', ms = 2600) {
  const id = ++seq;
  toasts.set((t) => [...t.filter((x) => x.text !== text), { id, text, kind }].slice(-3));
  setTimeout(() => toasts.set((t) => t.filter((x) => x.id !== id)), ms);
}
