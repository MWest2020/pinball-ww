# Table 5: Moby-Dick (nl: Moby Dick) - design brief for the builder

Owner direction (Mark, 26 Dec 2026): tables from public-domain literary classics, our own interpretation, based on the
original 1851 text (see docs/reference/classics.md). Mark asked for a "whale hunt mission chain". All-ages: this is the
story of a voyage and a chase that the whale wins; no blood, no wounded whale, no harpoon striking anything, no
try-works. The whale is grand, ancient and free; the tone is awe at the sea.

## Look
Dawn on the open Atlantic: slate-green and storm-grey sea, sail-canvas cream, tar black, whalebone ivory, a little
rust red and old brass. Playfield art: web/img/field-moby.webp; menu card: web/img/cover-moby.webp. Rails drawn as
rope and whalebone; inserts as brass portholes and compass points. Nothing from films (no actor likeness, no film
poster composition) and no imitation of any later illustrated edition.

## Signature: the white whale (a moving target)
- THE WHALE: a long pale shape (its back and hump) that travels slowly left and right along a curved "sea lane" in
  the upper-middle playfield. It SURFACES for ~6 s (a wide target the ball can hit: the hump, drawn as a raised white
  back with a spout) and then SOUNDS (dives) for ~6 s (only a wake on the art; the ball passes over where it was).
  Physics: while surfaced it is a kinematic capsule moving at <= 60 u/s; its velocity is added at contact (like the
  flipper surface velocity); it never traps the ball against a wall (keep >= 2 ball widths clearance along its whole
  path). Real-play time only (pauses with the game).
- Hitting the surfaced whale = a "sighting hit" (it does not get hurt: it rolls and spouts and swims on).

## Other features
- MASTHEAD RAMP (the lookout): a tall ramp up the right side to the "crow's nest" at the top; each completion is a
  "sighting" ("There she blows!") and advances the doubloon lights.
- THE DOUBLOON: a gold coin insert nailed to the mainmast in the centre; 3 sightings light the doubloon target; hitting
  it while lit is the JACKPOT; the jackpot grows with every whale hit.
- GAM ORBIT: a loop round the top; each orbit is a "gam" (a meeting at sea) with one of the ships named in the book
  (the Town-Ho, the Jeroboam, the Virgin, the Rose-bud, the Samuel Enderby, the Bachelor, the Rachel, the Delight) shown
  as a small flag insert; collecting all lights an extra ball (classic) or a bonus (calm).
- LOWER THE BOATS: a saucer on the left ("lower away!") that locks balls; 3 locks start a 3-ball "whaleboats"
  multiball with jackpots on the masthead ramp and the surfaced whale.
- ST ELMO'S FIRE (the corposants): the 3 pop bumpers glow a calm pale-blue flame when lit (no flashing).
- Its own lower third (different flipper gap/angle, rope-and-whalebone inlanes, a centre post between the flippers
  that rises only during the finale ball saver), a skill shot, an earned outlane save from completing the gam flags.

## Ranks (story order, nl + en strings)
1. Call Me Ishmael: sign on at the inn: hit the 3 "Spouter-Inn" stand-up targets.
2. The Quarter-Deck: the captain nails the doubloon to the mast: 2 masthead ramps.
3. The Gam: 2 orbits within 12 s (meet another ship).
4. The Candles: light all 3 corposant bumpers within 20 s (classic) / any time (calm).
5. The Chase: hit the surfaced whale 3 times (it surfaces in a new place each time).
Finale "The Chase - Third Day": 30-45 s mode (shared finale rules), 2-ball, jackpots on the surfaced whale and the
doubloon; ends calmly: "The white whale sounds and is gone; the great shroud of the sea rolls on" (shorter in the
strings, nl + en).

## Sound identity
Low wooden creaks, rope and sail, a deep soft whale call when it surfaces (synth, quiet), a ship's bell for the
doubloon, a sea-shanty-like rising 3-note motif for sightings. Nothing shrill.

## Tests (node --test, real physics)
- Masthead ramp, gam orbit, saucer and doubloon reachable from a cradle (>= 3 distinct 20 ms windows per ramp id).
- The whale: moves only in real play time, never traps the ball (no ball still for > 3 s away from flipper/scoop/
  plunger over >= 20 seeds), its contact adds its velocity, sighting hits only count while surfaced.
- Multiball after 3 locks, jackpot grows with whale hits; finale reachable in calm bot play.
- Classic outlane share 40-55%, ball-life median >= 40 s, earned save armed <= 30% (>= 40 seeds, whole games, no cap
  shorter than 1500 s of play per game); calm score per bot-minute within +-20% of the other tables.
- Missions in story order; strings in nl and en.
