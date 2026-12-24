'use client';

import type { Clock } from '@chacota/live/web';
import { useEffect, useRef } from 'react';
import type { Round } from '../model';
import { soundOn } from './sound-setting';
import { dueCues, SOUND_FILES, type Sound } from './sounds';

/**
 * Plays the round's sounds on time, live only: a cue more than `LATE_MS` in the past never plays,
 * so a screen that opens or reloads later stays quiet. The switch is read when a cue is due, and a
 * browser that won't play yet (no click or key on this tab) stays silent without an error.
 * `enabled` holds it until the screen may read the clock.
 */
export function useRoundSounds(round: Round | null, clock: Clock, enabled: boolean): void {
  const audio = useRef<Partial<Record<Sound, HTMLAudioElement>>>({});
  const played = useRef(new Set<string>());

  // Loaded when the screen opens, so the first one is not late.
  useEffect(() => {
    const loaded: Partial<Record<Sound, HTMLAudioElement>> = {};
    for (const sound of Object.keys(SOUND_FILES) as Sound[]) {
      const a = new Audio(SOUND_FILES[sound]);
      a.preload = 'auto';
      loaded[sound] = a;
    }
    audio.current = loaded;
    return () => {
      for (const a of Object.values(loaded)) a.pause();
      audio.current = {};
    };
  }, []);

  useEffect(() => {
    if (!enabled) return;
    const timers = dueCues(round, clock.now(), played.current).map((cue) =>
      setTimeout(() => {
        played.current.add(cue.key);
        const a = audio.current[cue.sound];
        if (!a || !soundOn()) return;
        a.currentTime = 0;
        void a.play().catch(() => undefined);
      }, cue.inMs),
    );
    return () => timers.forEach(clearTimeout);
  }, [round, clock, enabled]);
}
