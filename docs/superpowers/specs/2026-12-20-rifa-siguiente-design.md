# Rifa solidaria: el presentador marca el ritmo y el nombre se zambulle

Fecha: 2026-12-20 · Estado: borrador para aprobar · Cambia: [2026-11-24-rifa-design.md](2026-11-24-rifa-design.md)

## Qué y por qué

Hoy una ronda se reproduce sola, de una toma: el servidor la sortea entera y las pantallas encadenan las escenas de los que van al agua y la del ganador, con tiempos fijos. El maintainer probó la rifa y pidió dos cambios:

- **Ritmo a mano:** que los nombres no salgan todos de una toma. El presentador aprieta **Siguiente** para pasar de un jugador al agua al otro y, al final, al campeón, así el público puede apreciar a cada uno.
- **Nombre más vistoso:** que el nombre del que se va al agua se vea más y quede claro que se fue al agua. Hoy solo aparece en el cartelito del duende y desaparece cuando termina la escena.

Para el nombre se compararon dos bocetos, "rótulo empapado" y "chapuzón", y el maintainer eligió el **chapuzón**.

## Objetivos

- Cada paso de una ronda (cada al agua y el campeón) arranca cuando el presentador aprieta el botón principal.
- Al terminar cada escena de al agua, el nombre se zambulle en grande y queda en pantalla hasta que el presentador aprieta Siguiente.
- Igual en el modo lista y en el modo QR, en la pantalla grande y en los celulares.
- La pantalla del presentador suena cuando alguien se va al agua y cuando alguien gana, con los audios que agregó el maintainer.

## No objetivos

- Cambiar las cuatro escenas del duende, la escena del ganador, la bolsa, los controles o la pantalla final.
- Un botón para saltarse una escena a la mitad.
- Que la ronda avance sola si el presentador no aprieta.

## Anti-objetivos

- Que se pueda saber quién gana antes de su paso, ni mirando la red ni tocando los cartelitos de la bolsa.
- Que un doble toque del clicker se saltee una escena o un nombre.
- Que el nombre al agua deje de leerse desde el fondo de la sala.

## Enfoques considerados

1. **Sortear la ronda entera al empezar y revelarla paso a paso.** Reusa el sorteo de hoy, pero el ganador queda decidido y viaja a los celulares minutos antes de mostrarse. Además, la bolsa tendría que esconderlo todo ese tiempo, y su cartelito no se puede tocar, lo que lo delata. Descartado.
2. **Sacar cada nombre de la bolsa en el momento en que se aprieta (elegido).** Las chances son las mismas: es un sorteo sin reposición, hecho de a un paso. No hay nada que esconder, y un cambio a mano en medio de la ronda cuenta solo. Cambia cómo el servidor guarda la ronda y qué evento publica.

La especificación original había descartado "un aviso por paso" porque dependía de que la pestaña del admin marcara el ritmo. Ahora ese ritmo es justamente lo que se pide, y lo marca el botón principal, que pasa por `advance` en el servidor: no hace falta una pestaña que vaya pidiendo pasos con un temporizador.

## Lo que se decidió

### El botón principal

El botón principal es el de la plataforma, así que la barra espaciadora, la flecha y el clicker hacen lo mismo. La actividad le pone el texto (`setAdvanceLabel`) y lo apaga (`setAdvanceDisabled`):

| Momento | Texto del botón | Habilitado |
|---|---|---|
| Sin ronda en curso | Sortear ronda | sí, si queda alguien en la bolsa |
| Corre la escena de un al agua | Al agua 1 de 2… | no |
| El nombre al agua quedó en pantalla y faltan más | Siguiente · al agua 2 de 2 | sí |
| El último nombre al agua quedó en pantalla | ¡Ver al campeón! 👑 | sí |
| Corre la escena del ganador | Revelando al campeón… | no |
| El ganador quedó en pantalla | Sortear ronda | sí |

- **"Sortear ronda" arranca el primer paso en el acto.** Si X = 0, o si en la bolsa queda una sola persona, va directo al ganador.
- **El botón se apaga mientras corre una escena:** así un doble toque no se la saltea.
- **Textos en inglés:** van en `messages/en.json`, con el mismo sentido.

### Sorteo (servidor)

**Lo que hace `advance`:**
- Si la rifa no está abierta, la abre, como hoy.
- Si hay una ronda en curso y su paso actual todavía no terminó, no hace nada. No es un error.
- Si hay una ronda en curso y su paso actual terminó, saca el paso siguiente: un al agua, si todavía no salieron los `k` de la ronda y en el pozo quedan al menos dos; si no, el ganador.
- Si no hay ronda en curso, empieza una nueva con `k = min(X, en la bolsa − 1)`, como hoy, y saca su primer paso.

**Cómo se elige cada paso:**
- El pozo de cada paso son los que están en la bolsa en ese momento, menos los que ya se fueron al agua en esta ronda.
- Se elige con `crypto.randomInt`, igual que hoy, y para cada al agua se elige una escena al azar.
- El generador sigue siendo inyectable para los tests.

**Al guardar un paso:**
- Recibe `startsAt = live.now() + LEAD_MS` (hoy 1500 ms) y se guarda con `live.transition`, protegida por versión.
- Se publica un evento `rifa.step` con el número de ronda, lo que la pantalla necesita para el texto del botón (`k`, la elección descartar/vuelven) y **solo ese paso**.
- El ganador se marca en el momento en que sale: pasa a ganado, entra en la lista de ganadores y suma el punto en el modo QR. Hoy eso pasa al sortear la ronda entera.
- Un al agua, con "descartar", queda descartado en el momento en que sale. Las pantallas lo siguen mostrando en la bolsa hasta que termina su escena, como hoy.

**Cuándo empieza y termina una ronda:**
- La ronda termina cuando termina la escena del ganador (`startsAt + WINNER_MS`).
- Desde que empieza una ronda hasta que termina, el reinicio sigue bloqueado.

**Cambios a mano en medio de una ronda:**
- Se pueden hacer. Quien vuelve a la bolsa puede salir en un paso siguiente; quien queda descartado, no.
- El servidor ignora un descarte que dejaría la ronda sin nadie para ganar *(decisión mía)*.

**Lo que ya no hace falta:** esconder al ganador antes de su paso, en la bolsa, en la lista de ganadores y en el celular. Se mantiene solo esconder el estado del al agua mientras corre su escena.

**Lo que se mantiene igual:**
- La ronda que se guarda (`RifaState.round`) tiene los pasos que salieron hasta ahora y el ganador cuando sale.
- El `snapshot` del presentador, el del celular y `bag()` la devuelven así. Una pantalla que se abre a mitad de ronda la retoma donde va.

### El chapuzón (pantalla grande)

Validado con bocetos en esta conversación (`.superpowers/brainstorm/97571-1797745249/content/chapuzon-vs-empapado.html`, local).

**Qué pasa cuando termina la escena de un al agua:**
1. El escenario muestra agua en el tercio de abajo, con olas que se mueven.
2. El nombre cae desde arriba en unos 0,5 s, acelerando como en una caída. Al tocar el agua se aplasta y rebota.
3. Sale una salpicadura de gotas y se abren dos ondas en el agua.
4. A los 0,7 s cae el sello rosado (tajibo) «¡AL AGUA!», torcido.
5. Abajo aparece "💧 Al agua · 1 de 2".

Después el nombre queda flotando, balanceándose suave, con la parte de abajo de las letras bajo el agua translúcida. Así sigue hasta que el presentador aprieta.

**Cómo se ve el nombre:**
- Blanco con brillo celeste, en la fuente display.
- Los nombres de hasta 16 caracteres van en una línea, lo más grandes posible, hasta unos 15/100 del ancho del escenario por letra.
- Los más largos van en dos líneas, cortadas en el espacio más cercano a la mitad, y solo se hunde la de abajo.

**Otras decisiones:**
- **Banner de las escenas:** el chapuzón reemplaza al banner "¡Al agua!" con el que hoy termina cada escena, porque quedaría repetido *(decisión mía)*.
- **Movimiento reducido:** con `prefers-reduced-motion`, el chapuzón aparece quieto, ya hundido, con el sello y sin caída ni salpicadura.
- **Al abrir o recargar:** una pantalla que se abre o se recarga mientras el nombre está en pantalla lo muestra ya flotando, sin repetir la caída.
- **En los celulares:** el chapuzón también se ve en los celulares que miran la ronda, en la versión compacta del escenario.

### Pantalla del admin

- **Tira nueva debajo del escenario, "Al agua en esta ronda":** muestra cartelitos 💧 con los nombres que fueron saliendo, en orden. Se vacía al sortear la ronda siguiente *(decisión mía)*.
- **Texto sobre el escenario y lector de pantalla:** quedan como hoy ("Al agua · 1 de 2", "Ronda 3 · ganador") y se anuncian igual en cada paso.

### Sonidos (solo la pantalla del presentador)

El maintainer agregó dos audios: `loose-game.mp3`, de 2,3 s, para cuando alguien se va al agua, y `win-game.mp3`, de 0,7 s, para cuando alguien gana. Los reproduce solo la pantalla del presentador (`Host`); los celulares no suenan. Suenan igual en el modo lista y en el modo QR, porque en los dos la pantalla del presentador es la misma.

**Cuándo suena cada uno:**
- **Al agua:** suena cuando empieza cada chapuzón, en el momento en que el nombre empieza a caer, así la salpicadura cae dentro del sonido. Suena una vez por cada al agua.
- **Ganador:** suena cuando la corona cae sobre el nombre, a 1,8 s de empezar la escena del ganador (el 30 % de `WINNER_MS`) *(decisión mía: es el golpe de la escena; si se prefiere, puede sonar antes, cuando se prende el neón)*.

**Solo en vivo:**
- Una pantalla que se abre o se recarga después de ese momento no lo reproduce.
- Si el momento pasó hace menos de medio segundo (por ejemplo, la pantalla tardó en dibujar), suena igual.

**Interruptor de sonido:**
- Va en los controles de la rifa: "🔊 Sonido" / "🔇 Sin sonido". Arranca prendido y se recuerda en ese navegador (`localStorage`, envuelto en `try/catch`).
- Hace falta porque, si el presentador usa el celular como control y la laptop en el proyector, las dos pestañas sonarían a la vez. Se apaga una y listo *(decisión mía)*.

**Archivos:**
- Pasan a `apps/web/public/rifa/al-agua.mp3` y `apps/web/public/rifa/ganador.mp3`. Así queda claro de qué actividad son y no se mezclan con los de otra *(decisión mía)*.
- La actividad los pide por su ruta (`/rifa/…`).

**Sin bloqueos del navegador:**
- **Permiso para sonar:** el navegador solo deja sonar a una pestaña después de que alguien la tocó (un clic o una tecla). En la pestaña donde se aprieta "Sortear ronda" eso ya pasó. Una segunda pestaña necesita un toque. Si el navegador no deja sonar, no se muestra ningún error.
- **Carga anticipada:** los audios se cargan al abrir la pantalla, para que el primero no llegue tarde.
- **Volumen y movimiento reducido:** el volumen es el de los archivos. `prefers-reduced-motion` no apaga el sonido; solo lo apaga el interruptor.

### Celular (modo QR)

Hace lo mismo que hoy, ahora paso a paso:
- Quien se va al agua se inunda cuando termina su escena.
- El ganador ve la corona desde que empieza su paso.
- Los demás miran el escenario compacto, con el chapuzón incluido, mientras esperan el Siguiente.

## Lo que queda para el builder

- La forma exacta de `Round` y de `rifa.step`, y cómo `stepAt`, `revealOf`, `nextBoundary`, `useRoundTicker`, `host-state` y `phone-state` pasan de "secuencia fija" a "pasos que van llegando".
- **Cómo se dibuja el chapuzón:** en SVG dentro del escenario o en HTML encima, siempre que respete el balanceo, el movimiento reducido y lo de mostrarlo ya flotando.
- **Sonidos:** cómo se decide qué sonido toca en cada momento. Conviene que sea una función pura con tests, por ejemplo "los momentos de sonido de una ronda", y que un hook de la pantalla los programe con el reloj, como `useRoundTicker`.
- **Documentar el patrón de sonidos** en `docs/actividades.md` (sección de pantallas): archivos en `apps/web/public/<id>/`, solo en el presentador y con interruptor.
- **Cuánto espera cada paso antes de arrancar:** si `LEAD_MS` de 1500 ms se siente lento después de apretar Siguiente, se puede acortar.
- **Actualizar lo que ya existe:** tests (`bag`, `timeline`, `activity`, `host-state`, `phone-state`), el recorrido e2e (`e2e/src/rifa.ts`, que hoy aprieta una sola vez por ronda; tiene que recorrer los pasos con Siguiente en sus dos partidas, la del modo lista y la del modo QR), la especificación original (sorteo, pantalla del admin, celular, escenas) y `docs/actividades.md` si cambia algo del contrato. No debería cambiar.
