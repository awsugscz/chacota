import { SCENE_MS, WINNER_MS, type OutStep, type Round, type WinnerStep } from './model';

export type Step =
  | { kind: 'waiting'; inMs: number }
  | { kind: 'out'; index: number; elapsed: number }
  /** The scene of `out[index]` ended: its name floats until the next step starts. `elapsed` counts from its reveal. */
  | { kind: 'splash'; index: number; elapsed: number }
  | { kind: 'winner'; elapsed: number }
  | { kind: 'done' };

/** How far a screen has followed the rounds: the round number and how many of its steps. */
export interface Progress {
  n: number;
  steps: number;
}

/** Steps drawn so far: the overboard ones, and the winner once drawn. */
export function stepCount(round: Round): number {
  return round.out.length + (round.winner ? 1 : 0);
}

export function progressOf(round: Round | null): Progress {
  return round ? { n: round.n, steps: stepCount(round) } : { n: 0, steps: 0 };
}

/** True when `round` is further along than what a screen has seen. */
export function isAhead(round: Round, seen: Progress): boolean {
  return round.n > seen.n || (round.n === seen.n && stepCount(round) > seen.steps);
}

/** The steps of `round` that a screen at `seen` has not applied yet. */
export function newSteps(round: Round, seen: Progress): { out: OutStep[]; winner: WinnerStep | null } {
  if (!isAhead(round, seen)) return { out: [], winner: null };
  if (round.n > seen.n) return { out: round.out, winner: round.winner };
  // The winner is always the last step: a screen that has it is never behind.
  return { out: round.out.slice(seen.steps), winner: round.winner };
}

/**
 * When an "al agua" step is revealed: the end of its scene. Until then nothing may show that this
 * entry went overboard (the bag on the big screen, the phone's flood).
 */
export function revealOf(step: OutStep): number {
  return step.startsAt + SCENE_MS[step.scene];
}

/** The end of the winner scene; null until the winner is drawn. */
export function roundEndsAt(round: Round): number | null {
  return round.winner ? round.winner.startsAt + WINNER_MS : null;
}

export function roundOver(round: Round, now: number): boolean {
  const end = roundEndsAt(round);
  return end !== null && now >= end;
}

/** The newest step is over: an overboard one's scene ended (its name stays afloat), or the round ended. */
export function stepDone(round: Round, now: number): boolean {
  if (round.winner) return roundOver(round, now);
  const last = round.out[round.out.length - 1];
  return last === undefined || now >= revealOf(last);
}

export function stepAt(round: Round, now: number): Step {
  if (roundOver(round, now)) return { kind: 'done' };
  if (round.winner && now >= round.winner.startsAt) return { kind: 'winner', elapsed: now - round.winner.startsAt };
  // The newest overboard step that started: its scene, then its splash until the next step starts.
  for (let i = round.out.length - 1; i >= 0; i--) {
    const o = round.out[i]!;
    if (now < o.startsAt) continue;
    const reveal = revealOf(o);
    return now < reveal ? { kind: 'out', index: i, elapsed: now - o.startsAt } : { kind: 'splash', index: i, elapsed: now - reveal };
  }
  const first = round.out[0]?.startsAt ?? round.winner?.startsAt ?? now;
  return { kind: 'waiting', inMs: first - now };
}

/** The next moment a screen changes during a round (a step starts or is revealed, or the round ends). */
export function nextBoundary(round: Round | null, now: number): number | undefined {
  if (!round) return undefined;
  const end = roundEndsAt(round);
  const times = [...round.out.flatMap((o) => [o.startsAt, revealOf(o)]), ...(round.winner && end !== null ? [round.winner.startsAt, end] : [])].filter(
    (t) => t > now,
  );
  return times.length > 0 ? Math.min(...times) : undefined;
}

/** The overboard steps already revealed, in order. */
export function revealedOut(round: Round | null, now: number): OutStep[] {
  return round ? round.out.filter((o) => now >= revealOf(o)) : [];
}
