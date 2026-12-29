# Design brief: pinball-ww (working name), browser prototype

A calm, beautiful, ad-free pinball for all ages, by Westerweel Works. Pay once later in the stores; this prototype is a
plain browser app. The gap we aim at: almost every pinball app is a fast arcade with ads. Ours has no ads, no
subscription, no trackers, a few very good tables, a great ball feel, and both a calm and a classic mode.

**Concepts, not copies.** Never copy or name any existing pinball game, table, artwork, character or brand. All table
names, themes, layouts and art below are our own.

## Hard requirements

- Plain JavaScript (ES modules) + one `<canvas>` for the table, HTML/CSS for menus. No frameworks, no build step, no
  dependencies, nothing loaded from another origin (the CSP in `web/_headers` forbids it), no analytics, no network
  calls at all, no ads.
- PWA-ready: `web/manifest.webmanifest`, `web/sw.js` (cache-first, versioned cache name, offline after first visit),
  an SVG icon `web/icon.svg`.
- Portrait first (phone 390x844 and tablet 768x1024), also usable in landscape/desktop (table centred, letterboxed).
- 60 fps on a mid-range phone: pre-render the static table into an offscreen canvas once per size, draw only moving and
  lit parts per frame; cap devicePixelRatio at 2; no `shadowBlur`/filters per frame; no allocation-heavy work per frame.
- Physics at a fixed step (e.g. 240 Hz with substeps so the ball never moves more than ~1/3 of its radius per substep),
  decoupled from the frame rate; never tunnels through a flipper or wall at the highest speed.
- Touch + keyboard (see Controls). Sound on/off. Dutch and English (auto from `navigator.language`, switch in settings).
- Saved locally only (`localStorage`): settings, best score per table per mode. Nothing else stored, nothing sent.
- Respect `prefers-reduced-motion` (no screen shake, softer flashes).
- No text baked into images. All text is HTML or canvas text from the strings file.

## Ball feel (the most important part)

The ball must feel heavy, round and honest. A player who knows real pinball should be able to:

- **Cradle / catch**: hold a flipper up and the ball rolls down onto it and comes to rest in the crook near the
  base. On a raised, still flipper the ball bounces very little (low restitution, some friction).
- **Dead-flipper / live catch**: a ball dropped onto a lowered flipper loses most of its speed.
- **Post pass**: tap the flipper briefly while the ball is cradled to bounce it to the other flipper.
- **Aim**: where the ball sits on the flipper decides the shot angle (near the base = steep shot up the far side, near
  the tip = across). Shots to every ramp/loop entrance must be reachable from a cradle on at least one flipper.
- Flippers swing fast (full stroke in ~1/40 s), with the flipper's surface velocity at the contact point added to the
  bounce (so the tip hits harder than the base). End-of-stroke: no "sticky" ball.
- Slingshots kick, pop bumpers kick with a fixed impulse, walls bounce softly (restitution ~0.5), rubber posts a bit more.
- Gravity along the table; the ball rolls with a hint of spin drawn (highlight stays, a subtle rolling texture or
  shading moves).

You may read and reuse the physics in `ref/rules.js` (our own MIT code from the Bazibo Flipperkast, same maker):
`substeps`, `closestOnSeg`, `resolve`, `collide`, `flipperLine` show a working fixed-step circle-vs-segment approach
with the flipper's surface velocity. Do not copy its children's-game rules, ages, stars or art; this is a new game.

## Modes

- **Calm** (default): endless balls. A ball that drains comes back after a soft pause ("ball returns" animation) and
  the score keeps going. Slightly gentler table slope (~85% gravity). No tilt. Outlanes have a ball saver that is
  always on. Score is shown, softly. No game over.
- **Classic**: 3 balls, score, extra ball earnable once per game, a short ball saver (8 s) after each launch, best score
  per table saved locally, a clear end card (score, best, play again / menu). A gentle nudge (keyboard Space, or a
  two-finger tap on touch) with a tilt warning after too many nudges in a short time.

## Controls

- Touch: a finger on the left half holds the left flipper up, on the right half the right one, as long as it stays
  down; two fingers = both. While the ball sits in the shooter lane, pulling down on the right half (or holding) pulls
  the plunger; releasing launches it (a quick tap still launches with a medium strength that reaches the field).
  The whole screen is the touch zone. `pointercancel` only lets go. `touch-action: none` on the play area.
- Keyboard: left flipper = `Z`, `Left Shift`, `ArrowLeft`; right flipper = `Slash`, `Right Shift`, `ArrowRight`;
  plunger = `Enter` or `ArrowDown` (hold to pull, release to launch); nudge = `Space`;
  pause = `Escape` or `P`; sound toggle = `S`.
- A pause button on screen (top corner) and pause on `visibilitychange` hidden.

## The three tables

Each table has its own theme, palette and **one signature mechanic** that makes it play differently. Every table has:
two flippers, two slingshots, inlanes and outlanes, 2-3 pop bumpers, at least one **ramp** (the ball visibly travels on
a raised path drawn above the playfield, entrance and exit, and its own collision layer), at least one **loop/orbit**
(the ball enters on one side, travels round the top and comes out the other side), and **targets** (stand-up and/or
drop targets that reset). A shooter lane with plunger on the right, and a skill shot (a lit top rollover lane that
moves; hitting it from the plunger gives a bonus).

1. **Lantern Festival** (nl: *Lantaarnfeest*): a river at night, paper lanterns, warm amber and deep blue. This is the
   **multiball table**. Signature: *lantern lock*. A saucer/scoop holds the ball briefly; three visits (each lighting a
   lantern on the backboard) start **Festival multiball** with 3 balls; during multiball the ramp scores a growing
   jackpot; after ~10 s of multiball a short ball saver. Drop-target bank of 3 lights the lock faster.
2. **Tide Garden** (nl: *Getijdentuin*): an underwater kelp-and-coral garden, teal, sea-glass green and coral pink.
   Signature: *the current*. Completing the three top rollover lanes (with lane change on the flippers) flips a gentle
   **current**: a visible flow field (drifting particles) in the upper playfield that pushes the ball softly left or
   right, changing which shots are easy. A "tide" meter rises with orbit shots; at high tide the ramp lights for a
   bonus. Calmest table: rounded shapes, softer bumpers.
3. **Star Atlas** (nl: *Sterrenatlas*): an old observatory, indigo night, brass and parchment. Signature: *the
   telescope*. A scoop catches the ball and holds it while an aiming arrow sweeps slowly across the upper field; the
   player presses either flipper to fire the ball in the arrow's direction (aim your own shot). Each completed orbit
   draws a line of a **constellation** (5 lines = constellation complete, big bonus, a new constellation starts).
   Fastest table: longer orbit, a spinner on the orbit entrance.

Scoring stays readable: modest round numbers, a short floating label for big events (from the strings file).

## Look

One consistent style across all screens: soft painterly illustration, gentle gradients, warm light, rounded shapes,
calm and premium, never neon-arcade. Each table: a backglass/cover illustration (menu card) and a subtle playfield
background texture under the vector-drawn parts (walls, rails, ramps, targets, bumpers, flippers drawn crisply in
canvas). Art may be generated images (no text in them) or vector art; it must not hurt readability of the ball.
Images go in `web/img/`, each under ~350 KB (WebP or JPEG), sized for 2x phone screens.

Menu: title screen (working title, from the strings file), table select with the three cover cards, mode switch
(Calm / Classic), settings (sound, language), how to play (a short card with the controls). In game: score, ball
number (classic), a small pause button. Pause card: resume, restart, menu.

## Sound

Synthesised with Web Audio (no audio files): flipper click, bumper thump, sling snap, target tick, ramp whoosh, a soft
chime per lit lantern/constellation line, a gentle multiball fanfare. Mixed quietly, nothing shrill. Starts muted until
the first user gesture (browser rule); sound setting saved.

Round 11 (owner's request, 29 Dec: "more sound options: background, sfx or just mechanical noises"). Settings has,
under the master Sound switch, which still overrides everything:
- **Music**: calm generative ambient per table, about 18-22 dB under a chime (measured offline). It plays only while a game is in play.
- **Effects**: chimes, fanfares, jackpots, story moments and the table-voiced melodic layer on hits.
- **Mechanical only**: the machine sounds only, made from filtered noise and short thumps, including a rolling rumble
  that follows the ball speed. While it is on, Music and Effects show as off and disabled. Turning it off brings
  back their previous values.

The defaults are Music on, Effects on and Mechanical only off. Under `prefers-reduced-motion` Music defaults to off,
because a steady rhythmic pulse can bother the same players. They can still turn it on; it is then pad-only, with no
rhythmic melody. No visual ever reacts to the audio. On iPhone the audio session is `ambient`, so the silent switch
mutes the app and other apps' audio is never interrupted. Audio is suspended while the tab or app is in the
background.

## Code layout (suggested)

```
web/index.html, web/app.css, web/manifest.webmanifest, web/sw.js, web/icon.svg, web/img/...
web/js/main.js        boot, screens, loop
web/js/physics.js     pure: ball, segments, circles, flippers, step(state, input, dt) — no DOM
web/js/tables/*.js    one file per table: geometry + rules (pure data and functions)
web/js/game.js        pure: modes, balls, score, events
web/js/render.js      canvas drawing (static layer + moving layer)
web/js/input.js       pointer + keyboard
web/js/audio.js       Web Audio synth
web/js/i18n.js        nl + en strings
web/js/storage.js     localStorage helpers
tests/unit/*.test.js  node --test, no dependencies
```

Test hook: with `?test` in the URL, expose `window.__pinball = { state(), stats() }` where `stats()` returns frame
times (requestAnimationFrame timestamps) for measuring fps.

## Tests (node --test, pure modules only)

- The ball never passes through a flipper or wall at the maximum launch/flip speed (many random trials).
- Cradle: a ball dropped onto a raised still flipper comes to rest within 2 s.
- Each table: its ramp, its loop and its signature mechanic can be triggered (scripted ball placement and velocity).
- Modes: calm never ends after many drains; classic ends after 3 balls (plus an earned extra ball).
- Strings: every key exists in both nl and en.
