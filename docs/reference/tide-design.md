# Table 2: Tide Garden (nl: Getijdentuin) - design (round 11)

Owner direction (Mark, 29 Dec 2026): the three original machines are "about 40% done"; they need the alternating
background, the story, the NPCs and a top side worth aiming at, like the classics. Tide Garden is an ORIGINAL table:
our own characters and story, calm, for all ages, no references to any film, book or brand.

## Story and characters
- **Tamar**, an old green sea turtle: wise, unhurried, a little dry. She guides Pim.
- **Pim**, a young seahorse: curious, a little impatient, says "whee" and then apologises.
- **Okto**, a shy and clever octopus: keeps a pearl grotto and opens it only for those who knock nicely.

Tamar takes Pim from the sunny shallow reef along the shifting currents and through the kelp forest to the night of the
**Spring Tide Bloom**, when the whole coral garden glows under the full moon. On the way they knock at Okto's clam.

## Look and stages
Soft naturalist watercolour: teal, sea-glass green, coral pink, kelp, pebbles and anemones. Six stage paintings
(web/img/tide/bg-tide-*.webp, 756x1344) follow the story and cross-fade through the shared stage-background path
(lazy-loaded, at most `STAGE_IMG_MAX_DECODED` decoded, SW-precached). `field-tide-2.webp` is only the fallback while a
stage loads or if it fails.

| Story                  | Stage image                 |
|------------------------|-----------------------------|
| Rank 1 Shallow Reef    | bg-tide-1-shallows (sunny sand) |
| Rank 2 Shifting Current| bg-tide-2-current (sand flats)  |
| Rank 3 Kelp Spiral     | bg-tide-3-kelp (kelp forest)    |
| Rank 4 Rising Swell    | bg-tide-4-swell (rocky arch)    |
| Rank 5 High Tide Call  | bg-tide-5-moonlit (high tide at night) |
| Finale Spring Tide Bloom | bg-tide-6-bloom (the glowing garden) |

The paintings are much lighter than the old dark-teal field, so each carries a calm teal glaze (pre-rendered once,
darker in the centre where the ball plays): strength 0.62 / 0.56 / 0.44 / 0.38 / 0.24 / 0.30 for stages 1-6, 0.50 on
the grotto. Reduced motion: instant cuts.

## Signature (unchanged)
The Current: top lanes (two lit with lane change) or every second orbit flip a visible horizontal flow field in the
upper playfield, shown by small reef fish swimming with it (round 11a). Orbits, the Tide Pool and the coral bank raise
the Tide; at High Tide the Kelp Spiral collects the growing Tide Jackpot. The lower third is untouched.

## Top side: knock on Okto's clam
- **Okto's clam** is a round target (r 13) high in the open upper-right pocket, right of the Kelp Spiral and inside
  the right orbit: (404, 192). It sits above the main upper-right flow (the first position, (392, 226) r 15, cost rank
  progress in the bot runs), clear of the kelp-arch posts and the right-orbit ball path; no launch strength touches it.
- **Knocks light the grotto:** 4 for the first visit, then 2 more per visit (max 8); no knocks count for 60 s of play
  after a visit. A direct hit on the clam knocks twice and grows the Tide Jackpot by 100; a Current flip knocks once
  ("the current knocks too"), so the top lanes feed it. The knock pips sit under the clam with a pulsing insert ring and
  an arrow; once lit, the clam glows warm, Okto peeks out and the Tide Pool shows "ENTER THE GROTTO" with a ring and an
  arrow. (Fix pass after the independent check: the grotto had taken 15-33% of play time.)
- **Enter at the Tide Pool** (the table's easy right-flipper shot). During the finale the generic mechanism defers the
  entry to the next ramp or scoop after the finale; a drain clears the deferral but keeps the grotto lit.
- A ball that comes to rest on the clam's crown (gravity against the current) is rolled off after 0.12 s. The grid
  drops also found an older rest spot (on main too): the kelp-arch end post (324, 236) next to the right lane guide
  while the current flows left; a ball resting there is rolled off to the right after 0.15 s.
- **Rank tie-in:** completing the grotto spots one step of the active rank (a lane, a Current flip, the Kelp Spiral,
  the missing orbit side, a coral target). Every rank stays completable the normal way.

## Second board: Okto's Pearl Grotto
Generic mini-board (`TIDE_TABLE.miniBoards.grotto`), Tide's exact lower flippers, no outlanes, own background
(mini-tide-grotto.webp). Goal: **any 2 of 4 tasks on the first visit, 3 of 4 on later visits, in 38 s**; award
3000 + Tide Jackpot +300. During the first 10 s of a visit Okto catches a draining ball and sends it back in from the
top ("Okto catches you"). After that he does so once more per visit, for a ball lost within 2 s of a flipper press
(round 12, the shared `stepLateCatch`). Grotto scoring is
about 2.5x the first build so a visit does not cost score per minute (calm bot: 267 pts/s inside, main board ~400).
- **Collect the pearls:** the pearl clam saucer at the top centre between two rock posts (one capture).
- **Wake the anemones:** two sleepy anemone bumpers on the right rock shelf, 3 hits.
- **Guide the shoal:** three fish drop targets flush along the left rock wall (drawn with the round-11a fish sprite,
  swimming into the board);
  2 drops complete the task, all 3 clear the bank for a bonus.
- **Find Pim's lost shell:** one steep angled stand-up target left of centre.
- Exit 'complete' (3 of 4), 'timer' or 'drain'; the ball returns down the left inlane like the Kelp Spiral's own
  return, (92, 724) at 300 u/s down, covered by the 2.5 s return ball save. Main board and missions are frozen inside.

## Cameos (apron, one at a time, never over the ball)
| Moment | Speaker: line (en) |
|---|---|
| Game start | Tamar: Stay close, Pim. We start in the sunny shallows. |
| Rank 2 | Pim: The current changed its mind again! Which way now? |
| Rank 3 | Tamar: Into the kelp, slowly. The spiral knows the way. |
| Rank 4 | Pim: The water is lifting us up! Wheee... sorry, Tamar. |
| Rank 5 | Tamar: Listen, Pim. Do you hear it? The high tide is calling. |
| High Tide (mode start) | Tamar: High tide! Now the Kelp Spiral will carry us. |
| Grotto lit | Okto: Oh, it's you! Come round by the Tide Pool. |
| Grotto enter | Okto: You knocked so nicely. Mind the anemones, they're napping. |
| Grotto complete (all three) | Okto: You found everything! Take a pearl for the road. |
| Grotto timer / drain | Okto: Off you go now... / Pim: Whoops! The grotto sent me back out. |
| Finale start | Tamar: Here it comes, Pim. The Spring Tide Bloom. |
| Finale won (all three) | Tamar: Look, Pim. The whole garden is glowing. |
| Finale without a jackpot | Tamar: The bloom will come again with the next tide. |
| Occasional (max 1 per 14 s, only when nothing else shows) | clam knock (Okto), Current flip (Pim), Tide Jackpot (Tamar); High Tide, grotto lit and grotto enter after their first time |

Story moments are detected in the table step from the mission state (no table code in game.js).

## On-board characters (non-collidable, under the ball)
- **Tamar** glides slowly along the top edge (y 116, above the lane guides, under the launch arc), turning smoothly.
- **Pim** rides the current next to the clam, facing the way the current flows.
- **Okto** peeks beside the clam when the grotto is lit, and sits by the pearl clam in the grotto.
- Until their sprites land (a later art PR) Pim and Okto are drawn as small oval portraits.
Reduced motion: no glide, bob or sway.

## Tests
tests/unit/late-flip-r12.test.js: the late-flip catch. tests/unit/balance-tide.test.js: whole-game Classic balance.
tests/unit/tide-r11.test.js: stage mapping and renderer path (cache, cap, fallback, reduced motion), every cameo
moment and the chatter limit, the knock-to-grotto loop with rank tie-ins, grotto freeze/restore, held-flipper exit,
2.5 s save, ball conservation on all exits, finale deferral, nudge decay, grotto VMAX and grid-drop physics, clam VMAX
and grid drops (both current directions), launches unaffected, draw layer without gradients or shadowBlur, i18n, SW.
