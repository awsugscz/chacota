import { CROWN_MS, type Round } from '../model';
import { revealOf } from '../timeline';

export type Sound = 'alAgua' | 'ganador';

/** Served from `apps/web/public/rifa/`. */
export const SOUND_FILES: Record<Sound, string> = { alAgua: '/rifa/al-agua.mp3', ganador: '/rifa/ganador.mp3' };

/** How late a cue may still play: a screen that took a moment to draw still sounds, one opened later does not. */
export const LATE_MS = 500;

export interface Cue {
  key: string;
  sound: Sound;
  at: number;
}

/** Every sound of a round as far as it was drawn: each overboard step when its chapuzón starts, the winner when the crown lands. */
export function soundCues(round: Round): Cue[] {
  const cues: Cue[] = round.out.map((o, i) => ({ key: `${round.n}:out:${i}`, sound: 'alAgua', at: revealOf(o) }));
  if (round.winner) cues.push({ key: `${round.n}:win`, sound: 'ganador', at: round.winner.startsAt + CROWN_MS });
  return cues;
}

/** The cues still to play from `now`: not played yet and not past by more than `LATE_MS`. */
export function dueCues(round: Round | null, now: number, played: ReadonlySet<string>): { key: string; sound: Sound; inMs: number }[] {
  if (!round) return [];
  return soundCues(round)
    .filter((c) => !played.has(c.key) && c.at >= now - LATE_MS)
    .map((c) => ({ key: c.key, sound: c.sound, inMs: Math.max(0, c.at - now) }));
}
