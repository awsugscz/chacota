'use client';

import { useSyncExternalStore } from 'react';

/** Per browser: two presenter screens on two devices can each be muted on their own. */
const KEY = 'chacota.rifa.sound';
const listeners = new Set<() => void>();

/** This screen's choice when the browser would not keep it (storage blocked or full). */
let unsaved: boolean | undefined;

/** On unless this browser (or, when storage fails, this screen) turned it off. */
export function soundOn(): boolean {
  if (unsaved !== undefined) return unsaved;
  try {
    return window.localStorage.getItem(KEY) !== 'off';
  } catch {
    return true;
  }
}

export function setSoundOn(on: boolean): void {
  try {
    window.localStorage.setItem(KEY, on ? 'on' : 'off');
    unsaved = undefined;
  } catch {
    // Not remembered, but this screen still follows the press.
    unsaved = on;
  }
  for (const l of listeners) l();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  // Another tab of this browser changed it.
  const onStorage = (e: StorageEvent) => e.key === KEY && listener();
  window.addEventListener('storage', onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener('storage', onStorage);
  };
}

/** The switch's state. The server render and hydration say on; the browser's choice follows right after. */
export function useSoundOn(): boolean {
  return useSyncExternalStore(subscribe, soundOn, () => true);
}
