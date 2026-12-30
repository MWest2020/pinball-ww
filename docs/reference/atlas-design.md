# Table 3: Star Atlas (nl: Sterrenatlas) - design brief (round 11)

Owner direction (Mark, 29 Dec 2026): the three original tables are "about 40% done" and need what the classics got:
alternating backgrounds, a story, NPCs, a top side worth aiming for and a second board. Star Atlas keeps its own
signature (the Telescope that aims and fires, the five-line constellation chart, the brass spinner orbit) and its
tuned lower third; everything new is either visual or lives on the second board. Our own characters and story; no
real constellation names, no zodiac, nothing from any film, book or brand. Calm, all ages.

## Story
One long night in an old observatory on a hill. Professor Elin and her apprentice Joris chart the stars from dusk
to the dawn of the Grand Solstice; Nox, a little owl, keeps watch from the dome and hoots at the right moments.
The five ranks are the night's work (goals unchanged from missions.js):
1. Brass Calibration (dusk): 3 spinner or orbit shots.
2. Align the Lenses (the instrument table): 3 lens or brass targets.
3. Twin Lenses (first stars): both the Orrery Ramp and the Comet Ramp.
4. Telescope Sighting (the Milky Way): aim and fire the Telescope twice.
5. Star Chart (a comet): 3 orbits.
Finale Grand Solstice (dawn): both ramps for jackpots (shared finale rules).

## Characters
- Professor Elin: elderly, silver bun, brass spectacles, a star-embroidered shawl; kind and dry-witted. Portrait
  `img/atlas/char-elin.webp`; on the playfield `sprite-atlas-elin.webp` stands on a small brass ledge beside the
  Telescope scoop, right of it and above the right sling (352, 580, 84 u tall), with a slow sway.
- Joris: about fourteen, eager, a pencil behind his ear, always one question ahead. Portrait `char-joris.webp`. His scarf
  is one plain colour, undyed wool; no stripes and no house or school colours (round 12).
- Nox: a little owl. Portrait `char-nox.webp`; `sprite-atlas-owl.webp` perches beside the dome on the top side
  (176, 98), tilts toward the ball and hops a little while he speaks.
All on-board sprites are non-collidable, drawn under the ball and clear of every target, scoop, bumper, top lane,
spinner and ramp mouth (tested). Under reduced motion they stand still.

## Cameos (apron, shared queue, one at a time, ~3 s, en + nl)
Game start (Elin), each rank start 2..5 (Joris, Joris, Elin, Joris + Elin), rank complete / Telescope ready (Joris),
finale start (Elin), finale won (Nox, Elin, Joris) or ended without a jackpot (Elin), dome open (Nox), Orrery enter
(Elin), Orrery complete (all three), Orrery timer (Joris), Orrery drain (Nox). Occasional lines, at most one per
25 s of real play: Star Jackpot (Elin), Telescope Jackpot (Joris), comet gate save (Nox). Story cameos are detected
in the table step from mission phase / rank / cycle changes, so game.js has no Atlas cases for them.

## Stages
Six watercolour backgrounds (756 x 1344), one per rank + finale, cross-faded through the shared stage-background
cache (lazy, at most `STAGE_IMG_MAX_DECODED` decoded, SW-precached, instant cut under reduced motion):
1 dusk (`bg-atlas-1-dusk`), 2 the instrument table (`-2-instruments`), 3 first stars (`-3-firststars`), 4 the Milky
Way (`-4-milkyway`), 5 the comet (`-5-comet`), 6 the Grand Solstice dawn (`-6-solstice`). `field-atlas-2.webp`
stays only as the fallback while a stage loads or if it fails. A pre-rendered centre glaze and vignette keeps the
steel ball readable; the two light paintings (instruments 0.40, solstice 0.16) get an extra night wash. The comet
stage's painting carries the comet, so no second comet flies over it. On the dusk stage the painting shows the
observatory dome itself, so only the shutter slit and drum are drawn on it.

## Top side: "Open the dome"
A brass dome shutter sits above the top lanes. Each newly lit top lane and each orbit (the long spinner orbit)
winds it one step (every step after the first scores 600, and so does every wind while the dome is open or
resting); 3 winds open it for 1500 ("Dome open!", Nox), the plaque reads ENTER THE ORRERY and the Orrery Ramp
mouth gets a lit ring and arrows. Shooting the Orrery Ramp then carries the ball up into the Great Orrery (the ramp
shot still scores and still counts for the active rank). Soft up-chevrons under the lanes show where to aim while
the dome is closed. After a visit the shutter closes, rests for 90 s of real play, and every later opening needs 11
winds (keeps the second board special and the classic ball life in its band). During the finale the entry
is deferred and taken on the next scoop or ramp in single-ball play; it is cleared at ball end.

## Second board: "The Great Orrery"
Inside the brass orrery, seen from above (`mini-atlas-orrery.webp`). Generic mini-board mechanism, the exact Atlas
lower flippers, no outlanes, 36 s, complete any 3 of 4 tasks:
- Set the planets: 3 planet drop targets on the right gear arm (2 set the task; a full bank resets for a bonus).
- Wind the clockwork: 3 winds from the two cog bumpers or upward passes through the clockwork spinner.
- Light the brass sun: the saucer on the painted sun, top centre (ejects left/right alternately).
- Catch the comet: the angled stand-up right of centre.
The fed ball cannot drop into the sun saucer for its first 1.5 s and the saucer ejects steeply, so no task is
given away on entry. Completion: 6000 points, the Star Jackpot grows by 300, all three characters speak, and the visit counts one step of
the active rank (orbit for ranks 1 and 5, a lens target for 2, the missing ramp for 3, a Telescope fire for 4).
A ball lost within 2 s of a flipper press is called back by Nox and drops in from the top again, twice per visit
(round 12, "Nox calls you back").
Exit by timer or drain never costs a ball: the ball comes back down the Orrery Ramp into the left inlane with a
2.5 s ball save; the main board is frozen and restored exactly while away.

## Rules kept
No new collidable parts on the main board (geometry fingerprint tested against the pre-round-11 build), lower third
unchanged, all shots, ranks and the finale reachable, the other five tables byte-identical in behaviour.

## Tests
tests/unit/late-flip-r12.test.js: the late-flip catch. tests/unit/balance-atlas.test.js: whole-game Classic balance.
tests/unit/atlas-r11.test.js: stage mapping + cache path + fallback + precache; cameo moments, rate limit, strings;
sprite placement and reduced motion; dome winding, entry, rank tie-in, cool-down, cue; Orrery freeze/restore,
held-flipper exit, ball conservation, deferral, nudge/tilt; Orrery VMAX + grid-drop physics; renderer mini path,
draw wiring, enterMini hook, other tables unchanged.
