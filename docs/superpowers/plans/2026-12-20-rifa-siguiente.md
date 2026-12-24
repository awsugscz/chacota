# Rifa solidaria, botón Siguiente, chapuzón y sonidos: plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** El presentador revela cada ronda paso a paso con el botón principal (cada al agua y después el campeón). El nombre de cada al agua se zambulle en grande (el chapuzón) y queda flotando hasta el Siguiente. La pantalla del presentador suena en cada al agua y cuando gana alguien. Todo igual en el modo lista y en el modo QR.

**Architecture:**
- `advance` ya no sortea la ronda entera: saca **un paso por vez**. Si el paso actual todavía corre, no hace nada; si terminó, saca el siguiente; si no hay ronda en curso, empieza una con `k = min(X, en la bolsa − 1)` y saca su primer paso.
- `Round` guarda los pasos que salieron hasta ahora: `out` va creciendo y `winner` es `null` hasta el último paso. El evento `rifa.step` lleva esa ronda.
- La línea de tiempo suma un paso `splash`: el nombre flotando desde que termina la escena de un al agua hasta que arranca el paso siguiente. Mientras tanto, el botón principal dice "Siguiente…" o "¡Ver al campeón! 👑".
- La lógica nueva es pura y se testea sin DynamoDB: `timeline.ts`, `bag.ts`, `host-state.ts`, `phone-state.ts`, `sounds.ts` y `scenes/splash-name.ts`.

**Tech Stack:** TypeScript, Hono, DynamoDB, AppSync Events, Next.js 16 + next-intl 4, React 19, CSS con container queries, `HTMLAudioElement`, Vitest con DynamoDB Local, playwright-core.

**Spec:** `docs/superpowers/specs/2026-12-20-rifa-siguiente-design.md`. Cambia `docs/superpowers/specs/2026-11-24-rifa-design.md`.

El boceto aprobado del chapuzón es la **variante B** (`.rf-b`) de `.superpowers/brainstorm/97571-1797745249/content/chapuzon-vs-empapado.html`, fuera de git. Es la referencia de clases, keyframes, tiempos y `layout()`.

**Decisiones de este plan** (la spec las dejó para el builder):
1. **Evento `rifa.step`:** es `{ type: 'rifa.step'; round: Round }`. Lleva la ronda como está ahora: el paso nuevo y los anteriores, nunca uno futuro. Es más que "solo ese paso" de la spec, pero no adelanta nada. A cambio, una pantalla que se perdió un evento se pone al día con el siguiente.
2. **El ganador sigue oculto durante los 1,5 s de `LEAD_MS`** antes de su escena: en la bolsa, en la lista de ganadores y en el puntaje del celular. La spec dice que ya no hace falta esconderlo, pero sin esto el cartelito se pondría dorado antes de la escena.
3. **La ronda conserva su "al agua: descartar / vuelven"** desde que empieza, como hoy. Un cambio a mitad de ronda vale para la siguiente.
4. **El chapuzón se dibuja en HTML** encima del escenario, portando la variante B del boceto (container queries, `cqw`).
5. **El interruptor de sonido vive en `localStorage`** y se lee en el momento de sonar. Las pestañas del mismo navegador comparten el valor, y su botón se actualiza con el evento `storage`.
6. **`LEAD_MS` queda en 1 500 ms.** Se ajusta después si se siente lento.

## Global Constraints

- Imports entre paquetes del workspace **sin** `.js`. La rifa no importa nada de otra actividad. `packages/*` no mencionan "rifa".
- Sin infraestructura nueva. El reloj es siempre `live.now()` y el azar `crypto.randomInt`, inyectable en los tests.
- **Igual en el modo lista y en el modo QR:** la lógica no distingue el modo, salvo el punto del ganador en QR (`live.addScore`).
- **Tiempos:**
  - Escenas sin cambios: `SCENE_MS` retrete 7 000, globazo 7 000, lagarto 7 500 y micro72 9 000 ms.
  - `WINNER_MS = 6_000` y `LEAD_MS = 1_500`.
  - Nuevos: `CROWN_MS = 1_800` (la corona cae al 30 % de la escena del ganador) y `LATE_MS = 500`.
- **Cuándo un paso está "en curso":**
  - Un al agua, desde que sale hasta `revealOf(out)` = `startsAt + SCENE_MS[scene]`.
  - El ganador, desde que sale hasta `winner.startsAt + WINNER_MS`, que es el fin de la ronda.
  - Una ronda sin su ganador siempre está en juego: no se reinicia ni empieza otra.
- **Textos del botón principal, en es y en:**

  | label | es | en |
  |---|---|---|
  | `open` | Abrir la rifa | Open the raffle |
  | `draw` | Sortear ronda | Draw a round |
  | `outPlaying` | Al agua {n} de {total}… | Overboard {n} of {total}… |
  | `next` | Siguiente · al agua {n} de {total} | Next · overboard {n} of {total} |
  | `champion` | ¡Ver al campeón! 👑 | Reveal the champion! 👑 |
  | `winnerPlaying` | Revelando al campeón… | Revealing the champion… |
- **Chapuzón:**
  - Sello «¡AL AGUA!» (en: «OVERBOARD!») y pie "💧 Al agua · {n} de {total}" (en: "💧 Overboard · {n} of {total}").
  - Una línea hasta 16 caracteres; si no, dos líneas, cortadas en el espacio más cercano a la mitad.
  - Letra en `cqw`: `min(15 en una línea, 12 en dos; 88 / (caracteres de la línea más larga × 0,56))`.
- **Sonidos:**
  - Solo en `Host`. Al agua: `/rifa/al-agua.mp3` en `revealOf(out)`. Ganador: `/rifa/ganador.mp3` en `winner.startsAt + CROWN_MS`.
  - Suenan solo si el momento pasó hace ≤ `LATE_MS`.
  - Interruptor "🔊 Sonido" / "🔇 Sin sonido" (en: "Sound" / "Muted"), prendido por defecto, clave `chacota.rifa.sound` en `localStorage`.
- **Archivos de audio:** `apps/web/public/rifa/al-agua.mp3` y `apps/web/public/rifa/ganador.mp3`. **No tocar ni commitear `apps/web/public/pnpm-workspace.mp3`.**
- Textos en español con voseo y en inglés, en `modules/rifa/messages/{es,en}.json`.
- **Commits:** uno por tarea, en `feat/rifa`.
  - Nunca `.claude/`, `.env*`, `.superpowers/` ni `.impeccable/`.
  - Cada mensaje termina con `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- **Typecheck entre la Task 1 y la Task 5:** `@chacota/rifa` no compila del todo. Cada tarea dice qué errores quedan y en qué archivos. Desde la Task 5, `corepack pnpm typecheck` pasa siempre.

## Review Focus

1. **Recargar en medio de la espera del Siguiente.** La pantalla grande muestra el nombre ya flotando, sin repetir la caída y sin sonar. El botón dice "Siguiente…" y está habilitado. El celular del que se fue al agua sigue inundado. Se cubre con estos tests:
   - Task 1: `stepAt holds the splash until the next step`.
   - Task 3: `advanceState offers the next step once the scene ended`.
   - Task 6: `dueCues skips what is more than LATE_MS late`.
2. **Doble toque del clicker.** Un segundo `advance` mientras corre la escena no hace nada. Dos con la misma versión sacan un solo paso. Tests de la Task 2: `a press while the step plays does nothing` y `concurrent advances draw one step`.
3. **Cambios a mano en medio de la ronda:**
   - Se ignora un descarte que dejaría la ronda sin ganador.
   - Quien vuelve a la bolsa puede salir en un paso siguiente.
   - Los al agua de esta ronda no vuelven a salir en ella.

   Tests de la Task 2: `a discard that would leave the round without a winner is ignored` y `someone restored mid-round can come out later; this round's overboard ones cannot`.
4. **Una pestaña que se perdió un evento o recibe la bolsa adelantada.** Marca también los pasos que no vio, y un cambio a mano hecho después de un paso no se deshace con el siguiente. Tests de la Task 3: `a screen that missed a step marks it too` y `a hand restore after a step is not undone by the next step`.
5. **Nombres largos en el chapuzón.** "María de los Ángeles Gutiérrez" va en dos líneas. Un nombre de 40 letras sin espacios queda en una línea, más chico. Test de la Task 4: `splashLayout splits long names at the space closest to the middle`.

---

### Task 1: Pasos en el modelo, la línea de tiempo y la bolsa

**Files:**
- Modify: `modules/rifa/src/model.ts`, `modules/rifa/src/timeline.ts`, `modules/rifa/src/bag.ts`
- Test: `modules/rifa/test/timeline.test.ts`, `modules/rifa/test/bag.test.ts` (se reescriben; los tests de `drawRound` y Fisher–Yates se van)

**Interfaces:**
- Produces (`model.ts`):
  ```ts
  export const CROWN_MS = 1_800; // la corona cae al 30 % de WINNER_MS (rifa-wcrown)
  export interface WinnerStep { entryId: string; name: string; startsAt: number }
  export interface Round {
    n: number;
    /** Cuántos van al agua en esta ronda: min(X, en la bolsa − 1) al empezarla. */
    k: number;
    onOverboard: OnOverboard;
    /** Los al agua que salieron hasta ahora, en orden. */
    out: OutStep[];
    /** El último paso; null hasta que sale. */
    winner: WinnerStep | null;
  }
  export type RifaEvent =
    | { type: 'rifa.step'; round: Round }
    | { type: 'rifa.bag'; changes?: Record<string, EntryStatus>; reset?: true };
  ```
  `Round.endsAt` y el evento `rifa.round` desaparecen. `OutStep`, `HostSnapshot`, `PlayerSnapshot` y `BagReply` no cambian de forma.
- Produces (`timeline.ts`):
  ```ts
  export type Step =
    | { kind: 'waiting'; inMs: number }
    | { kind: 'out'; index: number; elapsed: number }
    | { kind: 'splash'; index: number; elapsed: number } // elapsed desde revealOf(out[index])
    | { kind: 'winner'; elapsed: number }
    | { kind: 'done' };
  export interface Progress { n: number; steps: number }
  export function stepCount(round: Round): number                 // out.length + (winner ? 1 : 0)
  export function progressOf(round: Round | null): Progress       // { n: 0, steps: 0 } sin ronda
  export function isAhead(round: Round, seen: Progress): boolean  // n mayor, o mismo n con más pasos
  export function newSteps(round: Round, seen: Progress): { out: OutStep[]; winner: WinnerStep | null }
  export function revealOf(step: OutStep): number                 // sin cambios
  export function roundEndsAt(round: Round): number | null        // winner.startsAt + WINNER_MS
  export function roundOver(round: Round, now: number): boolean
  export function stepDone(round: Round, now: number): boolean    // el paso más nuevo terminó
  export function stepAt(round: Round, now: number): Step
  export function nextBoundary(round: Round | null, now: number): number | undefined
  export function revealedOut(round: Round | null, now: number): OutStep[]
  ```
- Produces (`bag.ts`):
  ```ts
  export function poolOf(entries: BagEntry[], round: Round | null): Entry[]
  export function drawStep(entries: BagEntry[], state: RifaState, now: number, randomInt: RandomInt): Round | null
  export function applyStep(state: RifaState, round: Round): RifaState
  export function winOf(n: number, winner: WinnerStep): WinnersItem
  export function isPlaying(state: Pick<RifaState, 'round'>, now: number): boolean // round && !roundOver
  ```
  Se mantienen `bagEntries`, `setStatus`, `resetBag` y `withResetMark`. Se van `drawRound` y `applyRound`.
- **Reglas:**
  - `stepAt`:
    - Si la ronda terminó → `done`.
    - Si el ganador ya arrancó → `winner`.
    - Si no, se toma el último `out[i]` con `startsAt ≤ now`: antes de su `revealOf` es `out`; después es `splash`.
    - Si ningún paso arrancó → `waiting` hasta el primero.

    Así, durante el `LEAD_MS` de un paso nuevo, sigue el `splash` del anterior.
  - `stepDone`:
    - Con ganador: `roundOver`.
    - Sin ganador: `now ≥ revealOf(out.at(-1))`.
  - `newSteps(round, seen)`:
    - Si `round` no está adelante → `{ out: [], winner: null }`.
    - Si `round.n > seen.n` → todos sus pasos.
    - Si es la misma ronda → `out.slice(seen.steps)` y el ganador.
  - `nextBoundary`: cada `startsAt` y cada `revealOf` de los al agua, el `startsAt` del ganador y el fin de la ronda.
  - `revealedOut`: los `out` con `revealOf ≤ now`.
  - `poolOf`: las entradas en `'bag'` cuyo id no está en `round?.out`. El llamador pasa la ronda en curso, o `null`.
  - `drawStep`:
    - Ronda en curso = `state.round`, si no terminó. Si no hay, se arma una nueva: `n = state.rounds + 1`, `k = min(state.overboard, pool − 1)`, `onOverboard = state.onOverboard`, `out = []` y `winner = null`.
    - El paso es un al agua si `out.length < k` y el pozo tiene al menos 2; si no, es el ganador.
    - Primero sortea la entrada, `pool[randomInt(pool.length)]`. Si es al agua, después la escena, `SCENES[randomInt(SCENES.length)]`.
    - `startsAt = now + LEAD_MS`. Con el pozo vacío devuelve `null`.
  - `applyStep(state, round)` aplica `newSteps(round, progressOf(state.round))`:
    - A cada al agua nuevo, con `'discard'`, lo agrega a `discarded`.
    - Al ganador nuevo lo agrega a `won` y suma `winOf(round.n, winner)` a `winners`.
    - Después `rounds = round.n` y `round = round`.

- [ ] **Step 1: Tests que fallan**

```ts
// timeline.test.ts — fixture de toda la tarea
const a: OutStep = { entryId: 'L1', name: 'Beto', scene: 'globazo', startsAt: 2_500 };  // revela a los 9 500
const b: OutStep = { entryId: 'L3', name: 'Dani', scene: 'micro72', startsAt: 20_000 }; // revela a los 29 000
const w: WinnerStep = { entryId: 'L0', name: 'Ana', startsAt: 40_000 };                // termina a los 46 000
const full: Round = { n: 1, k: 2, onOverboard: 'return', out: [a, b], winner: w };
const holding: Round = { ...full, out: [a], winner: null };
const solo: Round = { n: 1, k: 0, onOverboard: 'return', out: [], winner: { ...w, startsAt: 2_500 } };

it('stepAt walks waiting, out, splash, winner and done', () => {
  expect(stepAt(holding, 1_000)).toEqual({ kind: 'waiting', inMs: 1_500 });
  expect(stepAt(holding, 3_700)).toEqual({ kind: 'out', index: 0, elapsed: 1_200 });
  expect(stepAt(holding, 9_500)).toEqual({ kind: 'splash', index: 0, elapsed: 0 });
  expect(stepAt(full, 20_000)).toEqual({ kind: 'out', index: 1, elapsed: 0 });
  expect(stepAt(full, 30_000)).toEqual({ kind: 'splash', index: 1, elapsed: 1_000 });
  expect(stepAt(full, 40_010)).toEqual({ kind: 'winner', elapsed: 10 });
  expect(stepAt(full, 46_000)).toEqual({ kind: 'done' });
  expect(stepAt(solo, 1_000)).toEqual({ kind: 'waiting', inMs: 1_500 });
  expect(stepAt(solo, 2_500)).toEqual({ kind: 'winner', elapsed: 0 });
});
it('stepAt holds the splash until the next step', () => {
  expect(stepAt(holding, 69_500)).toEqual({ kind: 'splash', index: 0, elapsed: 60_000 });
  // El LEAD del paso siguiente sigue mostrando el chapuzón anterior.
  expect(stepAt(full, 19_999)).toEqual({ kind: 'splash', index: 0, elapsed: 10_499 });
  expect(stepAt(full, 39_999)).toEqual({ kind: 'splash', index: 1, elapsed: 10_999 });
});
it('stepDone, roundEndsAt and roundOver', () => {
  expect(stepDone(holding, 9_499)).toBe(false);
  expect(stepDone(holding, 9_500)).toBe(true);
  expect(stepDone(full, 39_000)).toBe(false);
  expect(stepDone(full, 46_000)).toBe(true);
  expect(roundEndsAt(full)).toBe(46_000);
  expect(roundEndsAt(holding)).toBeNull();
  expect(roundOver(holding, 1e12)).toBe(false);
});
it('nextBoundary walks starts, reveals, the winner and the end, and stops while holding', () => {
  expect([1_000, 2_500, 9_500, 20_000, 29_000, 40_000, 46_000].map((t) => nextBoundary(full, t)))
    .toEqual([2_500, 9_500, 20_000, 29_000, 40_000, 46_000, undefined]);
  expect(nextBoundary(holding, 9_500)).toBeUndefined();
  expect(nextBoundary(null, 0)).toBeUndefined();
});
it('revealedOut lists the overboard ones whose scene ended', () => {
  expect(revealedOut(full, 9_499)).toEqual([]);
  expect(revealedOut(full, 9_500)).toEqual([a]);
  expect(revealedOut(full, 29_000)).toEqual([a, b]);
  expect(revealedOut(null, 0)).toEqual([]);
});
it('progress: isAhead and newSteps', () => {
  expect(progressOf(null)).toEqual({ n: 0, steps: 0 });
  expect(progressOf(full)).toEqual({ n: 1, steps: 3 });
  expect(isAhead(full, { n: 1, steps: 2 })).toBe(true);
  expect(isAhead(holding, { n: 1, steps: 1 })).toBe(false);
  expect(isAhead({ ...holding, n: 2 }, { n: 1, steps: 3 })).toBe(true);
  expect(newSteps(full, { n: 1, steps: 1 })).toEqual({ out: [b], winner: w });
  expect(newSteps(full, { n: 0, steps: 0 })).toEqual({ out: [a, b], winner: w });
  expect(newSteps(holding, { n: 1, steps: 1 })).toEqual({ out: [], winner: null });
});

// bag.test.ts — mismo a, b, w, full y holding; seq como hoy
const bag = (out: string[] = [], won: string[] = []): BagEntry[] =>
  ['Ana', 'Beto', 'Cata', 'Dani'].map((name, i) => {
    const id = `L${i}`;
    return { id, name, status: won.includes(id) ? 'won' : out.includes(id) ? 'out' : 'bag' };
  });
const base: RifaState = { mode: 'list', overboard: 2, onOverboard: 'return', opened: true, discarded: [], won: [], winners: [], rounds: 0, round: null };

it('a new round starts with its first step, LEAD_MS from now', () => {
  expect(drawStep(bag(), base, 1_000, seq(1, 1))).toEqual({
    n: 1, k: 2, onOverboard: 'return', winner: null,
    out: [{ entryId: 'L1', name: 'Beto', scene: 'globazo', startsAt: 2_500 }],
  });
});
it('k is min(X, pool − 1); with one in the bag the first step is the winner', () => {
  expect(drawStep(bag(['L2', 'L3']), base, 0, seq(0))!.k).toBe(1);
  expect(drawStep(bag(['L1', 'L2', 'L3']), base, 0, seq(0))).toEqual({
    n: 1, k: 0, onOverboard: 'return', out: [], winner: { entryId: 'L0', name: 'Ana', startsAt: 1_500 },
  });
});
it('the next step draws from the bag minus this round\'s overboard ones', () => {
  const r = drawStep(bag(), { ...base, rounds: 1, round: holding }, 30_000, seq(1, 3))!;
  expect(r.out[1]).toEqual({ entryId: 'L2', name: 'Cata', scene: 'micro72', startsAt: 31_500 });
  expect(r).toMatchObject({ n: 1, k: 2, winner: null });
});
it('after k overboard steps comes the winner', () => {
  const two = { ...holding, out: [a, { ...b, entryId: 'L2', name: 'Cata' }] };
  expect(drawStep(bag(), { ...base, rounds: 1, round: two }, 30_000, seq(1))!.winner)
    .toEqual({ entryId: 'L3', name: 'Dani', startsAt: 31_500 });
});
it('fewer than two in the pool: the winner comes early', () => {
  const r = drawStep(bag(['L0', 'L2']), { ...base, rounds: 1, round: holding }, 30_000, seq(0))!;
  expect(r.out).toHaveLength(1);
  expect(r.winner).toEqual({ entryId: 'L3', name: 'Dani', startsAt: 31_500 });
});
it('a round that is over starts the next one; an empty pool draws nothing', () => {
  const r = drawStep(bag([], ['L0']), { ...base, rounds: 1, round: full }, 46_000, seq(0, 0))!;
  expect(r).toMatchObject({ n: 2, out: [{ entryId: 'L1', startsAt: 47_500 }], winner: null });
  expect(drawStep(bag(['L0', 'L1', 'L2', 'L3']), base, 0, seq(0))).toBeNull();
  expect(drawStep(bag(['L0', 'L2', 'L3']), { ...base, rounds: 1, round: holding }, 30_000, seq(0))).toBeNull();
});
it('applyStep marks only the new steps', () => {
  expect(applyStep(base, holding)).toMatchObject({ discarded: [], won: [], winners: [], rounds: 1, round: holding });
  const d = { ...base, onOverboard: 'discard' as const };
  expect(applyStep(d, { ...holding, onOverboard: 'discard' }).discarded).toEqual(['L1']);
  const won = applyStep(applyStep(base, holding), full);
  expect(won.won).toEqual(['L0']);
  expect(won.winners).toEqual([{ kind: 'win', round: 1, entryId: 'L0', name: 'Ana' }]);
  // Una pantalla o un estado que se salteó un paso aplica los dos.
  expect(applyStep(d, { ...full, onOverboard: 'discard' })).toMatchObject({ discarded: ['L1', 'L3'], won: ['L0'] });
});
it('isPlaying until the winner scene ends; a round without its winner is always playing', () => {
  expect(isPlaying({ round: holding }, 1e12)).toBe(true);
  expect(isPlaying({ round: full }, 45_999)).toBe(true);
  expect(isPlaying({ round: full }, 46_000)).toBe(false);
  expect(isPlaying({ round: null }, 0)).toBe(false);
});
it('poolOf leaves out the round\'s overboard ones and who is not in the bag', () => {
  expect(poolOf(bag(['L2']), holding)).toEqual([{ id: 'L0', name: 'Ana' }, { id: 'L3', name: 'Dani' }]);
});
// Se mantienen, adaptados: 'winners never toggle and reset brings everyone back with one marker'
// y 'winOf and withResetMark are the rules the screens share' (winOf(1, w)).
```

- [ ] **Step 2:** `corepack pnpm --filter @chacota/rifa exec vitest run test/timeline.test.ts test/bag.test.ts` → FAIL (no existen `drawStep`, `stepDone`…).
- [ ] **Step 3:** Implementar `model.ts`, `timeline.ts` y `bag.ts` según las reglas de arriba. `bag.ts` importa `roundOver`, `progressOf` y `newSteps` de `timeline.ts`, y `timeline.ts` solo importa de `model.ts`.
- [ ] **Step 4:** Los mismos dos archivos de test → PASS. `corepack pnpm --filter @chacota/rifa typecheck` solo tiene errores en `src/server/activity.ts` y en `src/web/*`.
- [ ] **Step 5: Commit** `feat(rifa): la ronda se arma paso a paso`

---

### Task 2: El servidor saca un paso por cada apretón

**Files:**
- Modify: `modules/rifa/src/server/activity.ts`
- Test: `modules/rifa/test/activity.test.ts` (se reescribe el sorteo; se mantienen los tests de modo QR, `bag()`, snapshot, reinicio y resultados, adaptados)

**Interfaces:**
- Consumes: `drawStep`, `applyStep`, `isPlaying`, `poolOf` (Task 1); `stepDone`, `roundOver`, `newSteps`, `progressOf` (Task 1).
- Produces: el evento `{ type: 'rifa.step', round }` después de cada paso guardado. `snapshot`, `bag()` y `finalSnapshot` devuelven la `Round` nueva sin cambiar de forma.
- **Reglas de `advance`:**
  - **Sin abrir:** abre la rifa, como hoy.
  - **Paso actual todavía corriendo:** `round && !roundOver(round, now) && !stepDone(round, now)` → `return s`, sin error.
  - **Si no:** `const next = drawStep(await bagOf(live, s), s.state, now, randomInt)`. Si da `null` → `return s`.
  - **Si hay paso:** `live.transition(s, { state: applyStep(s.state, next) })` y publica `{ type: 'rifa.step', round: next }`.
  - **Modo QR:** si `newSteps(next, progressOf(s.state.round)).winner` existe, `live.addScore(s.id, winner.entryId, 1)`.
- **Descarte a mitad de ronda:** `setEntry(…, 'out')` devuelve `{ version }` sin cambiar nada cuando se dan las tres condiciones:
  - hay una ronda en curso (`isPlaying`);
  - todavía no salió su ganador;
  - `poolOf(entries, round)` sin esa entrada quedaría vacío.

  `reset` queda igual: bloqueado mientras `isPlaying`.

- [ ] **Step 1: Tests que fallan**

Ayudantes (reemplazan `rounds(id)`):

```ts
const activity = createRifaActivity({ randomInt: () => 0 }); // siempre el primero del pozo, escena retrete
const steps = (id: string) => events(id).filter((e) => e.type === 'rifa.step').map((e) => e.round as Round);
const latest = (id: string) => steps(id).at(-1)!;
/** Lleva el reloj al final del paso más nuevo: su revelación, o el fin de la ronda. */
const finishStep = (id: string) => { const r = latest(id); clock = roundEndsAt(r) ?? revealOf(r.out.at(-1)!); };
```

Tests:
- **`list mode: each press draws one step, until the bag runs out`** (Ana, Beto, Cata y Dani, X = 2, "vuelven"):
  - El primer apretón publica un evento con `out` de largo 1, `winner: null`, `out[0].startsAt === clock + LEAD_MS` y `state.won` vacío.
  - Después se repite `finishStep` + `advance` hasta que no publica más.
  - Al final hay 9 eventos `rifa.step`: rondas de 3, 3, 2 y 1 pasos.
  - Los ganadores, en orden, son `['Cata', 'Dani', 'Beto', 'Ana']`.
  - Un `advance` más no cambia la versión.
- **`a press while the step plays does nothing`:**
  - Un `advance`, otro en el mismo `clock` y otro en `revealOf(out[0]) − 1` dejan un solo evento y la misma versión.
  - En `revealOf(out[0])` sale el segundo paso.
- **`discard mode discards each overboard one at its step`:** con "descartar", después del primer paso `state.discarded` es `['L0']` y `bag()` lo muestra `'out'`.
- **`the winner is marked when drawn: won, in the winners list and a point in QR mode`:** es el test del punto de hoy, adaptado.
  - QR con X = 0, Ana y Beto: abrir y un `advance`.
  - `latest(id)` tiene `out: []` y `winner` no nulo; ese jugador tiene `score` 1.
  - La columna "Ganó en" y los `details` quedan como hoy.
- **`concurrent advances draw one step`:** igual que hoy, contando `steps(id)`.
- **`a discard that would leave the round without a winner is ignored`** (Ana, Beto y Cata, X = 1):
  - Un `advance` (sale L0) y `discard L1` → L1 pasa a `'out'`.
  - `discard L2` → misma versión, L2 sigue en `'bag'` y no hay un `rifa.bag` nuevo.
  - `finishStep` + `advance` → el ganador es L2.
- **`someone restored mid-round can come out later; this round's overboard ones cannot`** (4 nombres, X = 2, "descartar"):
  - `discard L1` y un `advance` (sale L0).
  - `restore L1` y `restore L0`.
  - `finishStep` + `advance` → `latest(id).out[1].entryId === 'L1'`.
- **`reset is blocked from the first step until the winner scene ends`:**
  - `reset` no cambia la versión durante la escena, ni durante la espera del Siguiente (`clock = revealOf`), ni durante la escena del ganador.
  - En `roundEndsAt` sí reinicia.
- **Se adaptan los tests de hoy:**
  - `qr mode: first advance opens…`: el que entra tarde aparece en `bag()`.
  - `bag() also says the rounds…`: después del primer paso, `round` es `latest(id)`, `rounds` 1 y `winners` `[]`.
  - `snapshot resumes mid-round…`: QR con X = 0 y además, en modo lista, el snapshot durante la espera tiene la ronda con `winner: null`.
  - `after a reset a phone gets no round…`: se juegan todos los pasos con `finishStep`.

- [ ] **Step 2:** `corepack pnpm --filter @chacota/rifa exec vitest run test/activity.test.ts` → FAIL. DynamoDB Local tiene que estar arriba (`pnpm dev:services`).
- [ ] **Step 3:** Implementar `advance` y el control de `setEntry`.
- [ ] **Step 4:** `corepack pnpm --filter @chacota/rifa exec vitest run test/activity.test.ts test/bag.test.ts test/timeline.test.ts` → PASS. El typecheck solo tiene errores en `src/web/*`.
- [ ] **Step 5: Commit** `feat(rifa): advance saca un paso por vez`

---

### Task 3: Lo que muestran el presentador y el celular

**Files:**
- Modify: `modules/rifa/src/web/host-state.ts`, `modules/rifa/src/web/phone-state.ts`
- Test: `modules/rifa/test/host-state.test.ts`, `modules/rifa/test/phone-state.test.ts` (fixture nuevo: el `full` y el `holding` de la Task 1, con L0 a L5 en la bolsa)

**Interfaces:**
- Consumes: `stepAt`, `stepDone`, `roundOver`, `revealOf`, `isAhead`, `newSteps`, `progressOf`, `stepCount` y `winOf` (Task 1).
- Produces (`host-state.ts`):
  ```ts
  export type AdvanceLabel = 'open' | 'draw' | 'outPlaying' | 'next' | 'champion' | 'winnerPlaying';
  export interface AdvanceState { label: AdvanceLabel; disabled: boolean; n?: number; total?: number }
  export function advanceState(s: { opened: boolean; round: Round | null; inBag: number; pool: number }, now: number): AdvanceState
  export function applyHostEvent(d: HostData, e: RifaEvent): HostData
  export function applyEntriesEvent(entries: BagEntry[], e: RifaEvent): BagEntry[]
  export function applyBagReply(d: HostData, reply: Pick<BagReply, 'entries' | 'rounds' | 'round' | 'winners'>, missed: RifaEvent[]): HostData
  export function visibleEntries(entries: BagEntry[], round: Round | null, now: number): BagEntry[]
  export function visibleWinners(winners: WinnersItem[], round: Round | null, now: number): WinnersItem[]
  ```
  `HostData`, `applyBagEvent` y `chipScale` no cambian.
- **Reglas de `advanceState`:**
  - Sin abrir → `open`.
  - Sin ronda, o con la ronda terminada → `draw`, apagado si `inBag === 0`.
  - Con ganador sorteado → `winnerPlaying`, apagado.
  - Si no, mira el último al agua:
    - Antes de su `revealOf` → `outPlaying`, apagado, con `n = out.length` y `total = k`.
    - Después: si `out.length < k` y `pool ≥ 2` → `next`, con `n = out.length + 1` y `total = k`. Si no → `champion`. Los dos habilitados.
- **Reglas de los eventos y la bolsa:**
  - `applyHostEvent` con `rifa.step`:
    - Si `!isAhead(e.round, progressOf(d.round))` → devuelve `d` tal cual (`toBe`).
    - Si está adelante, marca los `newSteps` en la bolsa: un al agua con "descartar" pasa a `'out'` y el ganador a `'won'`.
    - Si hay ganador nuevo, suma `winOf(n, winner)` a los ganadores. Después `rounds = e.round.n` y `round = e.round`.
  - `applyEntriesEvent` con `rifa.step` marca solo el paso más nuevo del evento: `newSteps(round, { n: round.n, steps: stepCount(round) - 1 })`.
  - `applyBagReply`: si `reply.round` está adelante del de la pantalla → toma la respuesta entera. Si no → reproduce `missed` sobre `reply.entries`, como hoy.
  - `visibleEntries`:
    - Esconde el `'out'` de cada al agua con "descartar" hasta su `revealOf`.
    - Esconde el `'won'` del ganador hasta su `startsAt` (decisión 2).
    - Lo cambiado a mano se ve enseguida, como hoy.
  - `visibleWinners`: esconde la victoria de la ronda hasta `winner.startsAt`. Sin ganador, no esconde nada.
- Produces (`phone-state.ts`):
  ```ts
  export interface PhoneData { status: EntryStatus; round: Round | null; wins: number[]; seen: Progress } // seen reemplaza a lastRound
  export function phoneView(playerId: string, status: EntryStatus, round: Round | null, now: number): PhoneView
  export function revealedWins(wins: number[], round: Round | null, now: number): number[]
  export function initialPhoneData(s: Partial<PlayerSnapshot>): PhoneData
  export function applyPhoneEvent(d: PhoneData, playerId: string, e: RifaEvent): PhoneData
  ```
- **Reglas del celular:**
  - `phoneView` usa `roundOver` en lugar de `endsAt`. Mientras la ronda está en curso:
    - el al agua se inunda desde su `revealOf` y sigue inundado mientras se espera el Siguiente y durante el ganador;
    - el ganador ve `won` desde `winner.startsAt`;
    - los demás ven `scene`, también durante la espera del Siguiente.

    Después de la ronda, igual que hoy.
  - `applyPhoneEvent` con `rifa.step` adelante de `seen`:
    - marca solo lo de este jugador en `newSteps`: si ganó, `status = 'won'` y `wins += n`; si fue al agua con "descartar", `status = 'out'`;
    - después `round = e.round` y `seen = progressOf(e.round)`.

    Con `reset`, `round = null` y `seen` queda igual.
  - `revealedWins`: esconde `round.n` mientras haya ganador y `now < winner.startsAt`.

- [ ] **Step 1: Tests que fallan.** Se mantienen los nombres de hoy que siguen valiendo. Estos son nuevos o cambian:

```ts
// host-state.test.ts
it('advanceState walks open, draw, the overboard steps, the champion and back', () => {
  expect(advanceState({ opened: false, round: null, inBag: 6, pool: 6 }, 0)).toEqual({ label: 'open', disabled: false });
  expect(advanceState({ opened: true, round: null, inBag: 0, pool: 0 }, 0)).toEqual({ label: 'draw', disabled: true });
  expect(advanceState({ opened: true, round: holding, inBag: 6, pool: 5 }, 1_000)).toEqual({ label: 'outPlaying', disabled: true, n: 1, total: 2 });
  expect(advanceState({ opened: true, round: { ...full, winner: null }, inBag: 6, pool: 4 }, 19_000)).toEqual({ label: 'outPlaying', disabled: true, n: 2, total: 2 });
  expect(advanceState({ opened: true, round: full, inBag: 6, pool: 4 }, 39_000)).toEqual({ label: 'winnerPlaying', disabled: true });
  expect(advanceState({ opened: true, round: full, inBag: 5, pool: 5 }, 46_000)).toEqual({ label: 'draw', disabled: false });
});
it('advanceState offers the next step once the scene ended', () => {
  expect(advanceState({ opened: true, round: holding, inBag: 6, pool: 2 }, 9_500)).toEqual({ label: 'next', disabled: false, n: 2, total: 2 });
  expect(advanceState({ opened: true, round: holding, inBag: 6, pool: 1 }, 9_500)).toEqual({ label: 'champion', disabled: false });
  expect(advanceState({ opened: true, round: { ...holding, k: 1 }, inBag: 6, pool: 5 }, 69_500)).toEqual({ label: 'champion', disabled: false });
});
it('a step marks what the server marked at its pick', () => { /* discard: evento holding → L1 'out', winners []; evento full → L3 'out', L0 'won', winners [winOf(1, w)], rounds 1. return: solo L0 'won' */ });
it('a step the screen already has is not applied twice', () => { /* applyHostEvent(d, mismo evento) y un evento de una ronda anterior → toBe(d) */ });
it('a screen that missed a step marks it too', () => { /* vacío + evento full con discard → L1 y L3 'out', L0 'won' */ });
it('a hand restore after a step is not undone by the next step', () => {
  /* discard: evento holding (L1 'out') → rifa.bag { L1: 'bag' } → evento { ...full, winner: null } → L1 sigue 'bag', L3 'out' */
});
it('applyEntriesEvent marks only the newest step of the event', () => { /* discard, entries con L1 vuelto a 'bag' a mano: evento { ...full, winner: null } → L1 sigue 'bag', L3 'out'; después evento full → solo cambia L0 a 'won' */ });
it('a bag reply further along is taken as it is; one behind keeps the screen and replays what it missed', () => { /* mismo n con más pasos → toma reply; reply sin ronda + missed [evento holding] → round holding y L1 marcado */ });
it('visibleEntries hides each overboard one until its reveal and the winner until its start', () => { /* discard: 9 499 → L1 'bag'; 9 500 → L1 'out'; 39 999 → L0 'bag'; 40 000 → L0 'won'; cambio a mano se ve enseguida */ });
it('visibleWinners adds the winner from its start and has nothing to hide before it is drawn', () => { /* holding → winners tal cual; full a 39 999 sin la de la ronda 1, a 40 000 con ella */ });

// phone-state.test.ts
it('one who goes overboard floods from their reveal, while the presenter holds and through the winner', () => {
  expect(phoneView('L1', 'out', holding, 9_499)).toEqual({ kind: 'scene' });
  expect(phoneView('L1', 'out', holding, 69_500)).toEqual({ kind: 'flood', onOverboard: 'discard' });
  expect(phoneView('L1', 'out', full, 40_010)).toEqual({ kind: 'flood', onOverboard: 'discard' });
});
it('a spectator watches the scene while the presenter holds', () => {
  expect(phoneView('L2', 'bag', holding, 69_500)).toEqual({ kind: 'scene' });
});
it('a step it has seen is not applied again; a reset keeps what it saw', () => { /* seen { n: 1, steps: 3 } ignora full y holding; reset → round null, seen igual */ });
it('the winner\'s mark and win come with the winner step', () => { /* holding → status igual; full → status 'won', wins [1] */ });
it('revealedWins hides the round\'s win until the winner starts', () => { /* full a 39 999 → [], a 40 000 → [1]; holding → wins tal cual */ });
```

- [ ] **Step 2:** `corepack pnpm --filter @chacota/rifa exec vitest run test/host-state.test.ts test/phone-state.test.ts` → FAIL.
- [ ] **Step 3:** Implementar `host-state.ts` y `phone-state.ts`.
- [ ] **Step 4:** Los dos tests → PASS. El typecheck solo tiene errores en `src/web/host.tsx`, `src/web/play.tsx` y `src/web/scene-player.tsx`.
- [ ] **Step 5: Commit** `feat(rifa): pantallas que siguen la ronda paso a paso`

---

### Task 4: El chapuzón en el escenario

**Files:**
- Create: `modules/rifa/src/web/scenes/splash-name.ts`, `modules/rifa/src/web/scenes/chapuzon.tsx`
- Modify: `modules/rifa/src/web/scenes/styles.ts`:
  - agrega el CSS del chapuzón a `SCENE_STYLES`;
  - borra `rifa-cap` (keyframes y clase).
- Modify: `modules/rifa/src/web/scenes/stage.tsx`: borra `AlAgua`.
- Modify: `retrete.tsx`, `globazo.tsx`, `lagarto.tsx`, `micro72.tsx` y `reduced.tsx`, en `modules/rifa/src/web/scenes/`: sacan `<AlAgua />`. En `reduced.tsx` se va el `<g className="rifa-a rifa-r-after">` que lo envolvía.
- Modify: `modules/rifa/src/web/scene-player.tsx`
- Modify: `modules/rifa/messages/es.json`, `modules/rifa/messages/en.json`:
  - borra `scenes.alAgua`;
  - agrega `scenes.chapuzon.stamp` ("¡AL AGUA!" / "OVERBOARD!");
  - agrega `scenes.chapuzon.count` ("💧 Al agua · {n} de {total}" / "💧 Overboard · {n} of {total}");
  - agrega `scenes.labels.chapuzon` ("{name} cae al agua y queda flotando" / "{name} falls into the water and floats").
- Test: `modules/rifa/test/splash-name.test.ts`

**Interfaces:**
- Produces:
  ```ts
  // splash-name.ts
  export const SPLASH_ONE_LINE = 16;
  /** Una línea hasta 16 caracteres; más largo, dos líneas cortadas en el espacio más cercano a la mitad (sin espacios, una). */
  export function splashLayout(name: string): { lines: string[]; fontCqw: number }
  // chapuzon.tsx
  export function ChapuzonScene({ name, n, total }: { name: string; n: number; total: number })
  ```
- **Reglas de `splashLayout`:**
  - Los caracteres se cuentan con `Array.from`, como `chars` en `tag.ts`.
  - El corte va en el espacio cuyo índice está más cerca de la mitad; en un empate, el primero.
  - `fontCqw = Math.min(lines.length > 1 ? 12 : 15, 88 / (longest * 0.56))`, igual que `layout()` del boceto.
- **`ChapuzonScene`** porta la variante B (`.rf-b`) del boceto:
  - **Clases:** `rf-` pasa a `rifa-ch-`.
  - **Contenedor:** `<div class="rifa-ch" role="img" aria-label={t('labels.chapuzon', { name })}>`, con `aspect-ratio: 4/3` y `container-type: inline-size`. El fondo es el de `.rf-st`.
  - **Por dentro:** agua de atrás, nombre (`sq` › `bob` › `txt`, una línea por `<span>` con `display: block`), agua de adelante, 2 ondas, 12 gotas (mismos `--dx`/`--dy` que el boceto), sello y pie.
  - **Letra:** la fuente es `var(--font-display, var(--font-bricolage, sans-serif))`.
  - **Colores:** tajibo `#d63a72` y blanco `#fbf8ff`, en literal.
  - **Tiempos:** los del boceto: caída 0,5 s, aplastado a 0,5 s, gotas a 0,48 s, ondas a 0,5 y 0,72 s, sello a 0,7 s, pie a 0,9 s y balanceo infinito desde 1,2 s. Cada `animation-delay` es `calc(<demora> + var(--rifa-t0, 0ms))`, así una pantalla que llega tarde lo ve ya flotando.
  - **Movimiento reducido:** con `@media (prefers-reduced-motion: reduce)`, `.rifa-ch *` va con `animation: none` y las gotas y las ondas se ocultan. Queda quieto, hundido, con sello y pie.
- **`ScenePlayer`:**
  - `StepView` dibuja `splash` como `<div style={vars({ '--rifa-t0': \`${-t0}ms\` })}><ChapuzonScene name={out.name} n={index + 1} total={round.k} /></div>`.
  - La key de cada paso pasa a ser `` `${round.n}:${kind}:${index}` ``.
  - El temporizador de re-render usa `nextBoundary` de `timeline.ts`, que también cuenta las revelaciones, y se borra `boundaries()`.

- [ ] **Step 1: Test que falla**

```ts
it('splashLayout keeps short names on one line at most 15 cqw', () => {
  expect(splashLayout('Ana')).toEqual({ lines: ['Ana'], fontCqw: 15 });
  const mf = splashLayout('María Fernanda');
  expect(mf.lines).toEqual(['María Fernanda']);
  expect(mf.fontCqw).toBeCloseTo(11.22, 2);
});
it('splashLayout splits long names at the space closest to the middle', () => {
  const long = splashLayout('María de los Ángeles Gutiérrez');
  expect(long.lines).toEqual(['María de los', 'Ángeles Gutiérrez']);
  expect(long.fontCqw).toBeCloseTo(9.24, 2);
  const solid = splashLayout('x'.repeat(40));
  expect(solid.lines).toHaveLength(1);
  expect(solid.fontCqw).toBeCloseTo(3.93, 2);
});
```

- [ ] **Step 2:** `corepack pnpm --filter @chacota/rifa exec vitest run test/splash-name.test.ts` → FAIL.
- [ ] **Step 3:** Implementar `splash-name.ts`, `chapuzon.tsx`, los estilos y `ScenePlayer`, sacar `AlAgua` y actualizar los mensajes.
- [ ] **Step 4:** `corepack pnpm --filter @chacota/rifa test` → PASS. El typecheck solo tiene errores en `src/web/host.tsx` y `src/web/play.tsx`. `grep -rn 'AlAgua\|rifa-cap\|"alAgua"' modules/rifa` no encuentra nada.
- [ ] **Step 5: Commit** `feat(rifa): el chapuzón reemplaza al banner de cada escena`

---

### Task 5: La pantalla del presentador y el celular, paso a paso

**Files:**
- Create: `modules/rifa/src/web/overboard-strip.tsx`
- Modify: `modules/rifa/src/web/host.tsx`, `modules/rifa/src/web/play.tsx`
- Modify: `modules/rifa/messages/es.json`, `modules/rifa/messages/en.json`:
  - `host.advance` tiene las seis claves de la tabla de Global Constraints, y `drawing` se va;
  - agrega `host.overboardStrip` ("Al agua en esta ronda" / "Overboard this round").

**Interfaces:**
- Consumes: `advanceState`, `visibleEntries`, `visibleWinners`, `applyHostEvent`, `applyBagReply` (Task 3); `phoneView`, `applyPhoneEvent`, `revealedWins` (Task 3); `poolOf`, `isPlaying` (Task 1); `stepAt`, `roundOver`, `revealedOut` (Task 1); `ScenePlayer` (Task 4).
- Produces: `export function OverboardStrip({ steps }: { steps: OutStep[] })`. Sin pasos no dibuja nada. Con pasos, dibuja el título `host.overboardStrip` y un cartelito "💧 {name}" por paso, en orden. El 💧 lleva `aria-hidden`.
- **Cambios en `host.tsx`:**
  - Escucha `rifa.step` en lugar de `rifa.round`, también para `latestRound`.
  - `const current = data.round && !roundOver(data.round, now) ? data.round : null;` y `pool = poolOf(data.entries, current).length`.
  - `advance = advanceState({ opened, round: data.round, inBag, pool }, now)`.
  - El texto es `t(\`advance.${advance.label}\`, { n: advance.n ?? 0, total: advance.total ?? 0 })`.
  - `playing = isPlaying(data, now)`.
  - `useCaption` trata `splash` igual que `out`: caption "Al agua · {n} de {total}" con `total = round.k` y el mismo anuncio.
  - `<OverboardStrip steps={revealedOut(stageRound, now)} />` va debajo del escenario, dentro de su columna. Se vacía sola con la ronda siguiente.
- **Cambios en `play.tsx`:**
  - Escucha `rifa.step`.
  - `useAnnouncement` trata `splash` igual que `out`, y usa `round.winner!.name` solo cuando el paso es `winner`.

- [ ] **Step 1:** `corepack pnpm --filter @chacota/rifa typecheck` → FAIL en `host.tsx` y `play.tsx`. Este es el test que falla: no hay lógica nueva, solo cableado.
- [ ] **Step 2:** Implementar `host.tsx`, `play.tsx`, `overboard-strip.tsx` y los mensajes.
- [ ] **Step 3:** `corepack pnpm typecheck && corepack pnpm --filter @chacota/rifa test` → PASS. `cd apps/web && npx eslint src` → sin errores.
- [ ] **Step 4:** Probarlo en la app local (`pnpm dev:all`, o los servicios que ya estén corriendo).
  - Armar una rifa en modo lista con 4 nombres y X = 2.
  - Ver la secuencia de textos del botón: "Sortear ronda" → "Al agua 1 de 2…" → "Siguiente · al agua 2 de 2" → "Al agua 2 de 2…" → "¡Ver al campeón! 👑" → "Revelando al campeón…" → "Sortear ronda".
  - Ver el chapuzón en cada espera, la tira "Al agua en esta ronda" y que, al recargar durante la espera, el nombre aparece ya flotando.
  - Guardar una captura en el scratchpad.
- [ ] **Step 5: Commit** `feat(rifa): botón Siguiente y tira de al agua en la pantalla grande`

---

### Task 6: Sonidos en la pantalla del presentador

**Files:**
- Create: `modules/rifa/src/web/sounds.ts`, `modules/rifa/src/web/sound-setting.ts`, `modules/rifa/src/web/use-round-sounds.ts`
- Modify: `modules/rifa/src/web/controls.tsx`, `modules/rifa/src/web/host.tsx`
- Modify: `modules/rifa/messages/es.json`, `modules/rifa/messages/en.json`: `host.sound.on` ("Sonido" / "Sound") y `host.sound.off` ("Sin sonido" / "Muted").
- Move: `apps/web/public/loose-game.mp3` → `apps/web/public/rifa/al-agua.mp3` y `apps/web/public/win-game.mp3` → `apps/web/public/rifa/ganador.mp3`. Hoy están sin seguimiento en git, así que van con `mkdir -p` + `mv`.
- Modify: `docs/actividades.md`, sección 4.
- Test: `modules/rifa/test/sounds.test.ts`

**Interfaces:**
- Consumes: `revealOf` (Task 1), `CROWN_MS` (Task 1).
- Produces:
  ```ts
  // sounds.ts (puro)
  export type Sound = 'alAgua' | 'ganador';
  export const SOUND_FILES: Record<Sound, string> = { alAgua: '/rifa/al-agua.mp3', ganador: '/rifa/ganador.mp3' };
  export const LATE_MS = 500;
  export interface Cue { key: string; sound: Sound; at: number }
  export function soundCues(round: Round): Cue[] // `${n}:out:${i}` en revealOf(out[i]); `${n}:win` en winner.startsAt + CROWN_MS
  export function dueCues(round: Round | null, now: number, played: ReadonlySet<string>): { key: string; sound: Sound; inMs: number }[]
  // sound-setting.ts
  export function soundOn(): boolean            // localStorage 'chacota.rifa.sound' !== 'off'; true si el storage tira
  export function setSoundOn(on: boolean): void // escribe 'on'/'off' en try/catch y avisa a los suscriptos de esta pestaña
  export function useSoundOn(): boolean         // useSyncExternalStore(suscribe a 'storage' + los locales, soundOn, () => true)
  // use-round-sounds.ts
  export function useRoundSounds(round: Round | null, clock: Clock, enabled: boolean): void
  ```
- **Reglas:**
  - **`dueCues`:** devuelve los cues que no están en `played` y cuyo `at ≥ now − LATE_MS`, con `inMs = max(0, at − now)`.
  - **Al montar `useRoundSounds`:** crea un `new Audio(src)` por sonido, con `preload = 'auto'`.
  - **En cada render con `enabled`:** programa un `setTimeout` por cue de `dueCues(round, clock.now(), played)`, y la limpieza los cancela.
  - **Cuando un cue dispara:** lo agrega a `played` y, solo si `soundOn()`, hace `audio.currentTime = 0; void audio.play().catch(() => undefined)`. Si el navegador no deja sonar, no se muestra ningún error.
  - **`Controls`** recibe `sound: boolean` y `onSoundChange(on: boolean): void`. Dibuja un `<button type="button" role="switch" aria-checked={sound}>` con un emoji `aria-hidden` ("🔊" u "🔇") y el texto `t(sound ? 'sound.on' : 'sound.off')`, con la misma clase que "↺ Reiniciar".
  - **`host.tsx`:**
    - `const sound = useSoundOn();`;
    - `useRoundSounds(data.round, clock, ready)`;
    - `<Controls sound={sound} onSoundChange={setSoundOn} … />`.

    `play.tsx` no suena.
- **`docs/actividades.md`, sección 4:** suma un punto **Sonidos**:
  - los archivos van en `apps/web/public/<id>/` y se piden por `/<id>/…`;
  - suenan solo en `Host`, con un interruptor recordado en `localStorage`;
  - suenan solo en vivo, por la regla de autoplay del navegador;
  - el ejemplo es la rifa (`modules/rifa/src/web/sounds.ts`).

- [ ] **Step 1: Test que falla**

```ts
// mismo a, b, w y full de la Task 1
it('soundCues: each overboard one at its reveal, the winner when the crown lands', () => {
  expect(soundCues(full)).toEqual([
    { key: '1:out:0', sound: 'alAgua', at: 9_500 },
    { key: '1:out:1', sound: 'alAgua', at: 29_000 },
    { key: '1:win', sound: 'ganador', at: 41_800 },
  ]);
});
it('dueCues schedules what is ahead and what is barely late', () => {
  expect(dueCues(full, 9_000, new Set()).map((c) => c.inMs)).toEqual([500, 20_000, 32_800]);
  expect(dueCues(full, 9_999, new Set())[0]).toEqual({ key: '1:out:0', sound: 'alAgua', inMs: 0 });
});
it('dueCues skips what is more than LATE_MS late and what already played', () => {
  expect(dueCues(full, 10_001, new Set()).map((c) => c.key)).toEqual(['1:out:1', '1:win']);
  expect(dueCues(full, 9_000, new Set(['1:out:0'])).map((c) => c.key)).toEqual(['1:out:1', '1:win']);
  expect(dueCues(null, 0, new Set())).toEqual([]);
});
```

- [ ] **Step 2:** `corepack pnpm --filter @chacota/rifa exec vitest run test/sounds.test.ts` → FAIL.
- [ ] **Step 3:** Implementar todo lo anterior y mover los audios.
- [ ] **Step 4:** Comprobar:
  - `corepack pnpm --filter @chacota/rifa test && corepack pnpm typecheck` → PASS.
  - Con la web local levantada, `curl -sI http://localhost:<puerto>/rifa/al-agua.mp3` y `…/rifa/ganador.mp3` → `200` y `audio/mpeg`. `proxy.ts` deja pasar las rutas con punto.
- [ ] **Step 5: Commit** `feat(rifa): sonidos de al agua y de ganador en la pantalla grande`.
  - **Audios:** el maintainer todavía no confirmó que se puedan redistribuir (el repo es Apache-2.0 y público).
    - Si lo confirmó, se suman al commit `apps/web/public/rifa/al-agua.mp3` y `apps/web/public/rifa/ganador.mp3`.
    - Si no, se commitea todo lo demás, los audios quedan movidos pero sin commitear, y se avisa en el reporte. En ese caso, el chequeo de audios del e2e de la Task 7 falla en CI hasta que se suban.
  - `apps/web/public/pnpm-workspace.mp3` no se toca ni se commitea.

---

### Task 7: Recorrido e2e, especificación original y verificación final

**Files:**
- Modify: `e2e/src/rifa.ts`
- Modify: `docs/superpowers/specs/2026-11-24-rifa-design.md`

**Interfaces:**
- Consumes: los textos del botón (Global Constraints), `scenes.chapuzon.stamp`, `host.overboardStrip` y `host.sound.*`.
- **`e2e/src/rifa.ts`:**
  - `drawRound(host)` pasa a ser `playRound(host)`:
    1. Espera "Sortear ronda" habilitado y lo aprieta.
    2. Repite hasta volver a "Sortear ronda": espera a que haya un botón habilitado cuyo texto sea `/^Siguiente · al agua \d+ de \d+$/`, "¡Ver al campeón! 👑" o "Sortear ronda". Si no es "Sortear ronda", lo aprieta.

    Cada espera usa `ROUND_MS`.
  - En la ronda del modo lista (3 nombres, X = 1), antes de apretar "¡Ver al campeón! 👑":
    - se ven el sello `¡AL AGUA!` y el texto "Al agua en esta ronda";
    - se toma la captura `list-2-splash`.
  - Una vez en el modo lista:
    - `host.evaluate` hace `fetch` de `/rifa/al-agua.mp3` y `/rifa/ganador.mp3`, y los dos tienen que dar `ok`;
    - el interruptor `getByRole('switch')` pasa de `aria-checked="true"` a `"false"` al tocarlo y vuelve a `"true"`.
  - En el modo QR, `outcomes` arranca antes de `playRound`, como hoy. Con X = 1 y dos celulares sale un al agua y después el campeón.
- **`2026-11-24-rifa-design.md`:**
  - Debajo del encabezado va una línea: "Cambiada por [2026-12-20-rifa-siguiente-design.md](2026-12-20-rifa-siguiente-design.md): la ronda se revela paso a paso con Siguiente, el chapuzón reemplaza al banner y la pantalla grande suena."
  - Se corrigen las frases que hoy dicen otra cosa:
    - el enfoque elegido "Un solo aviso por ronda" y el sorteo en `advance`, que hoy dicen `rifa.round` y la secuencia completa;
    - los textos del botón ("Sorteando…");
    - la respuesta de `bag()` frente a `rifa.round`;
    - el admin, que reproduce cada ronda desde `rifa.round`;
    - las escenas, que "terminan con ¡Al agua!".

    Las encontrás con `grep -n "rifa.round\|Sorteando\|¡Al agua!" docs/superpowers/specs/2026-11-24-rifa-design.md`.

- [ ] **Step 1:** Reescribir `e2e/src/rifa.ts` como se describe y correrlo contra la app local. Tiene que fallar si falta algún texto (por ejemplo, el sello). Así se comprueba que no pasa de casualidad.
- [ ] **Step 2:** Actualizar la especificación original.
- [ ] **Step 3: Verificación completa**, con los servicios locales arriba:
  - `corepack pnpm test`: pasan todos los paquetes, también Tiluchi y Embolsau.
  - `corepack pnpm typecheck`.
  - `cd apps/web && npx eslint src`.
  - `E2E_BASE_URL=http://localhost:<puerto> corepack pnpm e2e`: pasan los tres recorridos, Tiluchi, Embolsau y Rifa. Si la web corre en otro puerto que 3000, `ALLOWED_ORIGINS` del juego tiene que coincidir.

  Todo verde. Las capturas quedan en `e2e/out/`.
- [ ] **Step 4: Commit** `test(e2e): la rifa se recorre paso a paso con Siguiente` (incluye la especificación original).
