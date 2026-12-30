# Table 1: Lantern Festival (nl: Lantaarnfeest) - design (round 11)

Owner direction (Mark, 29 Dec 2026): the three original tables were "about 40% done (need the alternating
background, story, NPC, etc)". Round 11 brings Lantern Festival to the level of the classics with the classics'
own systems: stage backgrounds tied to the ranks, storytelling characters on the apron, a top side worth aiming at,
and a second board. The characters and the story are our own; no film, book or brand is referenced. All ages, calm.

## Story and characters
One night a year a small river town lights its paper lanterns. **Lina**, a young lantern maker (about twelve, braids,
a paint-smudged apron), and old **Bram** the ferryman (white beard, wool cap, kind) carry the lanterns from the reeds,
over the old bridge, through the lock, to the Grand River Parade. A grey **heron** watches from the reeds. It never
speaks; its "lines" are dry narration ("The heron pretends not to be impressed.").

Story text: `story.lantern` (en + nl). Cameo lines: `cameo.lantern.*` (one block at the end of each language in
web/js/i18n.js).

## Look
Night on the river: deep river blue, warm amber paper light, cedar wood rails (unchanged from earlier rounds).
Art for this round lives in web/img/lantern/ (provenance: docs/reference/art-provenance.md, coordinator).

### Stages (alternating backgrounds)
`getLanternBackgroundStage(missions)` in web/js/tables/lantern.js; `STAGE_TABLE_CONFIG.lantern` in web/js/render.js.

| Story moment | Stage image |
|---|---|
| Rank 1 River Reeds | bg-lantern-1-reeds.webp (jetty with unlit lanterns) |
| Rank 2 Bridge Crossing | bg-lantern-2-bridge.webp (stone bridge across the top) |
| Rank 3 Lantern Sweep | bg-lantern-3-willows.webp |
| Rank 4 Light the Lock | bg-lantern-4-lock.webp (lock gates, stone quays) |
| Rank 5 Lantern Gathering | bg-lantern-5-harbour.webp (harbour full of floating lanterns) |
| Finale Grand River Parade | bg-lantern-6-parade.webp (full moon, lanterns along both banks) |

The stage changes when the next rank starts (the stage stays during "shoot the saucer to start"). Cross-fade
0.85 s through the shared stage-bg cache (baked once, blitted on steady frames), lazy loading of only the current and
the next stage, at most `STAGE_IMG_MAX_DECODED` decoded. A night glaze (even veil, calm darker centre, edge
vignette) is pre-rendered once so the ball and the rails read on every stage; it also keeps the painted lanterns on
the banks (stage 5) reading as scenery, not as lit inserts. `field-lantern-2.webp` remains only the fallback while a
stage loads or after a load error. Reduced motion: instant cuts.

### On-board characters (visual only, never collidable)
`LANTERN_SPRITE_SPOTS` in web/js/tables/lantern-draw.js; a test keeps every spot clear of every target, saucer,
bumper, the Bridge Ramp mouth and the top lanes.
- **Bram's ferry** drifts slowly along the very top of the river above the lantern line; each time a lantern is hung
  a small lantern rides along on the boat for a few seconds.
- **The heron** stands on one leg in the reeds just below the river targets (gentle breathing).
- **Lina** stands just above the Lantern Saucer, holding up a lantern that glows brighter with every locked lantern.
Reduced motion: no drifting, no bobbing, no breathing.

## Cameos (apron, one at a time, shared queue)
| Moment | Who | Line (en) |
|---|---|---|
| Game start | Lina | One night a year the river glows. Help me carry the lanterns! |
| Rank 2 start | Bram | Over the old bridge we go — lanterns first, then my knees. |
| Rank 3 start | Lina | The willow wind spins the lanterns round. Sweep them up! |
| Rank 4 start | Bram | The lock is shut. Light the lamps and the gates will open. |
| Rank 5 start | Lina | The harbour is full of light! Gather every last lantern. |
| Festival Multiball | Bram | Three lanterns aboard — push off, the festival is afloat! |
| Lantern line full | Lina | Three on the line! Cross the bridge to my workshop. |
| Workshop enter | Lina | My workshop! Fold, paint, light the candle, hang them up! |
| Workshop complete | Lina + Bram + heron | A new string of lanterns! Bram is already rowing them out. |
| Workshop timer | Bram | Time's up — the river is waiting. The rest can dry overnight. |
| Workshop drain | heron | A lantern rolls under the workbench. The heron says nothing. |
| Finale start | Bram | The Grand River Parade! Every lantern on the water now. |
| Parade won | Lina + Bram + heron | The whole river is shining. Same night next year, Bram? |
| Parade without jackpot | Bram | Not every lantern made it. The river will wait for next year. |
| River bank complete (occasional) | heron | The heron pretends not to be impressed. |
| Bridge Ramp (occasional) | heron | The heron steps aside to let the lanterns pass. Barely. |
| Second lantern locked (occasional) | heron | The heron counts the lanterns. It loses count at two. |

Occasional lines are rate-limited: at most one per 25 s of real play and only when no other cameo is showing or
queued. Rank and finale cameos are detected in `stepLanternTable` from the mission state, so game.js has no Lantern
round-11 code.

## Top side: the lantern line
The three lanterns at the top of the playfield hang on a rope: the **lantern line**.
- Every **orbit** (either side) and every **completed set of top lanes** hangs one paper lantern (+150).
- **3 hung** lights "TO THE WORKSHOP": a plaque under the line, a lit insert with arrow at the **Bridge Ramp**
  mouth and small arrows at both orbit entrances. The next Bridge Ramp shot (which still scores and still counts
  for its rank) or the next orbit opens Lina's Workshop. (The orbit entry was the one retune after the first
  multibot run: the 'late' bot reached the lit workshop but rarely made the Bridge Ramp.)
- During Festival Multiball or the parade, the workshop is deferred and opens at the next ramp or saucer shot in
  single-ball play (generic mini-board deferral); it is cleared at ball end.
- After a visit the line rests for 40 s of real play (about one visit's length), and each later visit needs 2 more
  lanterns (3, 5, 7, 9 max), like the classics' climbs; the three line lanterns then show the fraction and a small
  "4/5" counter sits beside the right post. (Second retune, asked by the coordinator: with 3 lanterns every visit and
  a 15 s rest the workshop took about a third of play time, which pushed tables.test #10 and #14 out of range.)
- Lock progress for Festival Multiball moved fully to the three pips above the centre medallion and the saucer arrow.

## Second board: Lina's Workshop
Generic mini-board (`LANTERN_TABLE.miniBoards.workshop`), drawn by `MINI_BOARD_RENDERERS['lantern:workshop']`;
background mini-lantern-workshop.webp. The exact main lower flippers, no outlanes, 38 s, any **3 of 4** tasks:
- **Fold the paper**: 3 paper drop targets on the left bench; 2 fold it (the 3rd clears the bank for a bonus).
- **Paint the panes**: 2 steeply angled paint-pot stand-ups either side of the candle lane; both must be painted.
- **Light the candle**: the saucer under the roof beam (ejects alternately left and right).
- **Hang the lanterns**: 3 hits on the two lantern-frame bumpers on the right bench.
The layout follows the proven flow of Moby's deck (mirrored). The inlane funnel ends exactly where the Lantern
inlanes end (pivot x 147 - 9): a funnel copied from the Moby deck ended 18 u outside the Lantern pivot and parked
the ball over the right pivot, where flips could not free it (pinned by a test).
Complete: +1800, a lock lantern for Festival Multiball, and one step on the current rank (rank 1 target, rank 2
bridge, rank 3 orbit, rank 4 lane); rank 5 stays a pure Lantern Saucer rank. Exits: 'complete', 'timer' or 'drain'
(a drain never costs a ball). **Late flips (round 12):** a ball lost within 2 s of a flipper press is fished out by Bram and
sent back in from the top ("Bram fishes you out"), twice per visit; without a press a drain still ends the visit. Return: down the reed-side (left) inlane onto the left flipper with a 2.5 s ball save (a right-inlane return fed
the right flipper on every visit and pulled the classic outlane share below 40%); held
flippers carry over without a spurious flip.

## Rules kept
Lower third untouched (flippers, slings, inlanes, outlanes, posts, centre post, apron, gravity, kicks, ball saver).
The main-board geometry is byte-identical to round 10 (a test pins its fingerprint). Every shot, rank, Festival
Multiball and the Grand River Parade are unchanged. Other tables unchanged.

## Tests
tests/unit/late-flip-r12.test.js: the late-flip catch. tests/unit/balance-lantern.test.js: whole-game Classic balance.
tests/unit/lantern-r11.test.js: workshop declaration, freeze/restore, HUD en + nl, held-flipper exit, return save;
ball conservation on every exit; multiball block, deferral and ball-end clearing; nudge/tilt decay; lantern line to
workshop to 3 of 4 with rank tie-in; workshop VMAX, flipper and grid-drop trap checks; main-board geometry
fingerprint; story cameos and rate limits; stage mapping, cached stage path, zero per-frame gradients, reduced motion;
sprite spots clear of shots; i18n; art on disk and precached; other tables deterministic.
