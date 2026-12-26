# Table 4: Alice in Wonderland (nl: Alice in Wonderland) - design brief for the builder

Owner direction (Mark, 26 Dec 2026): tables from public-domain literary classics, our own interpretation, based on the
original 1865 text (see docs/reference/classics.md for sources and what to keep clear of). This is table 4 of the set; it
must play differently from Lantern, Tide and Atlas, with its own geometry and lower third, ranks and missions from the
story, a jackpot and the local top-5 (both modes, like the other tables).

## Look
The first DAYLIGHT table: cream paper, rose red, hedge green, soft gold, ink-dark linework (fine hatching like 1860s
book engravings drawn in canvas, cheaply: pre-rendered into the static layer). Art: web/img/cover-alice.webp and
web/img/field-alice.webp (made by the coordinator). The silver ball must stay readable on the light field: give the ball a
slightly darker rim/shadow on this table only, and keep the field mid-light, not white. Card-guard targets drawn as
small upright playing cards (red/black suits drawn as simple shapes, NO numbers or letters), roses as round inserts
(white when unlit, red when painted). Nothing from film adaptations (no light-blue dress, no doorknob, no striped cat).

## Signature: grow and shrink (the caterpillar's mushroom)
"One side will make you grow taller, and the other side will make you grow shorter."
- A mushroom with TWO ramp entrances (two separate ramps that share a mushroom-cap crest drawn in the middle-upper
  field): the LEFT side ramp shrinks the ball, the RIGHT side ramp grows it.
- Shrunk ball: radius 10 (normal 14) for 20 s of real play (calm: until the next drain or 30 s; no visible timer in calm,
  only a gentle insert that fades). Lighter feel: bumpers and slings kick ~15% more.
- Grown ball: radius 17 for 20 s. Heavier feel: bumpers kick ~15% less, every hit scores x2.
- The radius changes smoothly over ~0.4 s; growing only proceeds while the ball has room (never pushes the ball into or
  through a wall); reset to 14 on drain, on ball lock and when multiball starts.
- THE LITTLE DOOR: a narrow gap (~24 u) between two posts in the upper playfield leading into "the garden", a short
  lane with a rollover and a big bonus. Only a shrunk ball (20 u) fits through; a normal (28 u) or grown ball bounces off
  the posts. This is the reward for shrinking. Visible as a small arched door insert.
- Physics: per-ball radius (b.r) in physics.js, used everywhere the constant R is used today (collision, substeps:
  max movement per substep stays <= 1/3 of THAT ball's radius, flipper contact, scoops, sensors, rendering). Every
  channel on this table (inlanes, outlanes, top lanes, orbits, ramp entrances, shooter lane) must pass a radius-17 ball
  with >= 2 u spare (except the little door, which is the one place only r=10 passes).

## Rabbit-hole multiball
- THE RABBIT HOLE: a sinkhole in the upper-left field (under an overhanging hedge). The ball drops in, travels "down
  the hole" (a short visible subway glow) and is returned by a kick-out (angled, with re-capture cooldown, never straight
  back into the hole).
- The WHITE RABBIT target: a stand-up target that hops between 3 positions around the hole every ~6 s of real play
  ("Oh dear! I shall be late!"); hitting the rabbit lights the hole for a lock.
- 3 locks start "Down the Rabbit Hole" multiball: 3 balls, a ~10 s multiball ball saver, the JACKPOT ("The Tarts")
  is lit on both mushroom ramps; each collected jackpot raises the next (+50%); the rabbit hole then holds the SUPER
  JACKPOT after 2 jackpots.

## Other features
- CARD GUARDS: a bank of 5 drop targets (playing-card gardeners) on the right. Each card down paints one of 5 rose
  inserts red ("painting the roses red"). Bank complete: lights the earned outlane save (one use per light, like the
  other tables' earned saves) and raises the croquet value; bank resets.
- CAUCUS-RACE ORBIT: one full loop round the top (enter one side, exit the other).
- THE CHESHIRE GRIN: a small "grin" insert/target near the top that fades in for ~4 s every ~15 s of real play;
  hitting it while visible gives a bonus and spots one mission step. Under prefers-reduced-motion it appears/disappears
  without a fade animation.
- HATTER'S SCOOP (mode start): a saucer on the left-centre (NOT at the table centre, the other tables have centre
  scoops) that starts the lit mission.
- Skill shot: like the other tables (lit top lane that moves, fixed gauge bands).
- Its own lower third: e.g. curved "hedge" inlanes, round rose-bush slings, a slightly different flipper gap from the
  other three, and wider outlanes (they must pass a grown ball) balanced so the classic outlane share is 40-55%.

## Ranks (story order, 5 ranks + finale; nl + en strings, short titles, one-line instruction goals)
1. Down the Rabbit Hole: hit the White Rabbit, then put the ball in the rabbit hole (2 steps).
2. Drink Me: shrink at the mushroom's left side, then fit through the little door (combo: door within 20 s of shrinking).
3. The Caucus-Race: 2 orbits within 12 s ("everybody has won").
4. The Mad Tea-Party: "Move down!" - one lit shot among 4 (two ramps, the orbit, the scoop) shifts one seat round the
   table each time it is hit; collect 4.
5. The Queen's Croquet: drop all 5 card guards, then 2 orbits through the "arches" (the cards stand up as hoops).
Finale "The Trial" ("You're nothing but a pack of cards!"): 30-45 s celebration mode (same rules as the other tables'
finale after round 4a), 2-ball, jackpots on both mushroom ramps, a gentle drift of cards across the playfield art
(calm, no flashing), ends with a calm "You woke up on the riverbank" summary.

Story line (shown at table start and on the pause card, nl + en): something like "Follow the White Rabbit down the hole,
change your size at the mushroom, and keep your head at the Queen's croquet."

## Sound identity
Its own synth palette: music-box / celesta voices, a soft pocket-watch tick on the rabbit, a little rising glissando on
shrink and a falling one on grow, a teacup clink on tea-party shots. Quiet, nothing shrill.

## Tests (node --test, real physics)
- The ramps (both mushroom sides), the orbit, the rabbit hole, the scoop and the little door can be reached from a
  cradle (>= 3 distinct 20 ms windows per ramp id, like the other tables).
- The little door passes an r=10 ball and blocks r=14 and r=17 (scripted shots).
- No tunnelling at max speed for r=10 and r=17; a grown ball never gets stuck (bot play: no ball still for > 3 s away
  from a flipper/scoop/plunger, over >= 20 seeds).
- Multiball starts after 3 locks; jackpot and super jackpot score; finale reachable in calm bot play.
- Classic outlane share 40-55%, ball-life median >= 40 s, earned save armed <= 30% (>= 40 seeds).
- Missions advance in story order; strings exist in nl and en.
