# Art provenance

All raster art in `web/img/` is generated for this project. No artwork is copied from other works.

## How it is made
- **Generator.** Google's image model (Imagen / "Nano Banana"), run through the Antigravity CLI (`agy`) on Mark's Google AI Ultra account. The coordinator agent writes the prompts.
- **Curation.** The coordinator looks at every result. Images are regenerated when they contain any of the following:
  - text, letters or numbers
  - film or animation likenesses
  - violence (Moby-Dick)
  - a balloon (80 Days)
  - a busy centre that would hide the ball
- **Post-processing** (Pillow, by the coordinator):
  - resize to 756x1344 for playfields
  - a mild contrast or sepia tone where needed for readability
  - oval alpha masks for character portraits
  - sprites (round 9): generated on a flat #00FF00 background, keyed to alpha with despill, trimmed, max side 320 px (`tools/sprite_key.py`)
  - WebP export at quality 76-85

  The source PNGs are kept outside the repo in `~/.local/state/experiments/pinball-ww/*/art-src`, `r8/art-*` and `r11/art-*`.
- **Sources for the classics tables.** The original public-domain texts only. The general period style, such as Victorian lithographs, 1860s storybook engravings and 19th-century marine oils, is a reference for mood only, never a copy of a specific work. See `classics.md` for the public-domain status and what to keep clear of.

## Per table
| Files | Table | Art direction | Made |
|---|---|---|---|
| cover-*.webp, field-*.webp (Lantern, Tide, Atlas) | original tables | soft painterly gouache | rounds 1-2 |
| cover-alice.webp, field-alice.webp | Alice in Wonderland | gouache + ink, daylight; field repainted in round 7 (croquet lawn, rose hedges) | rounds 4, 7 |
| cover-moby.webp, field-moby.webp | Moby-Dick | gouache sea; field repainted at dawn in round 6 | rounds 4-6 |
| cover-eighty.webp, field-eighty.webp | Around the World in 80 Days | travel gouache; map field with the eastward route (round 7) | rounds 5, 7 |
| eighty/bg-eighty-1..6-*.webp, eighty/char-{fogg,passepartout,fix,aouda}.webp | 80 Days | Victorian travel poster / lithograph: one background per journey stage, oval character portraits | round 8 |
| alice/bg-alice-1..6-*.webp, alice/char-*.webp | Alice | storybook ink with watercolour washes: one background per story stage, character portraits | round 8 |
| moby/bg-moby-1..6-*.webp, moby/char-*.webp | Moby-Dick | whaling-era marine oil painting: one background per stage, character portraits | round 8 |
| alice/sprite-{rabbit-watch,rabbit-hop,caterpillar,cheshire,grin,card-guard,bottle,cake}.webp | Alice | on-board sprites, 1860s storybook pen-and-ink with watercolour, matched to the round-8 portraits | round 9 |
| moby/sprite-{whale-surface,whale-roll,whale-flukes,whale-breach,pequod,whaleboat,doubloon,spout}.webp | Moby-Dick | on-board sprites, 19th-century whaling engraving with oil colour; one consistent whale; no harpoons | round 9 |
| eighty/sprite-{fogg,passepartout,fix,aouda,train,steamer,elephant,sledge,reform-club}.webp | 80 Days | on-board sprites, Victorian chromolithograph, matched to the round-8 portraits; no balloon | round 9 |
| eighty/mini-eighty-carriage.webp, eighty/sprite-eighty-{train-side,conductor}.webp | 80 Days | second board "Inside the carriage" (Victorian railway carriage seen from above), side-view train for the top rails, a conductor; Victorian chromolithograph | round 10 |
| moby/mini-moby-deck.webp, moby/sprite-moby-{wheel,starbuck}.webp | Moby-Dick | second board "On the Pequod's deck" (deck from above, cold try-works), the ship's wheel, Starbuck; whaling engraving with oil colour; no harpoons | round 10 |
| alice/mini-alice-hall.webp, alice/sprite-alice-{key,door}.webp | Alice | second board "The Hall of Doors" (the hall at the bottom of the rabbit-hole), the tiny golden key, the little door; storybook pen-and-ink with watercolour | round 10 |
| lantern/bg-lantern-1..6-*.webp, lantern/char-{lina,bram,heron}.webp, lantern/sprite-lantern-{ferry,heron,paper,lina}.webp, lantern/mini-lantern-workshop.webp | Lantern Festival | our own story and characters (Lina the young lantern maker, Bram the ferryman, a grey heron); six river stages from dusk reeds to the Grand River Parade, oval portraits, on-board sprites, the second board "Lina's Workshop"; soft storybook gouache and watercolour matched to field-lantern-2 | round 11 |
| tide/bg-tide-1..6-*.webp, tide/char-{tamar,pim,okto}.webp, tide/sprite-tide-{turtle,clam,seahorse,octopus}.webp, tide/mini-tide-grotto.webp | Tide Garden | our own story and characters (Tamar the sea turtle, Pim the seahorse, Okto the octopus); six reef stages from the sunny shallows to the night Spring Tide Bloom, portraits, sprites, the second board "Okto's Pearl Grotto"; naturalist watercolour matched to field-tide-2. Stages 5-6 and the seahorse and octopus sprites were regenerated in a second pass (the first stages 5-6 came out as daylight) | round 11 |
| atlas/bg-atlas-1..6-*.webp, atlas/char-{elin,joris,nox}.webp, atlas/sprite-atlas-{owl,comet,planet,elin}.webp, atlas/mini-atlas-orrery.webp | Star Atlas | our own story and characters (Professor Elin, her apprentice Joris, Nox the little owl); six night stages from dusk on the hill to the Grand Solstice dawn, portraits, sprites, the second board "The Great Orrery"; indigo watercolour and antique brass matched to field-atlas-2; no real constellations or zodiac | round 11 |
| moby/sprite-spout.webp (replaced) | Moby-Dick | the narrow white vertical jet replaced by a soft, misty, forward-leaning blow (round-11 sprite audit after the Tide fish read badly) | round 11 |
| atlas/char-joris.webp (replaced) | Star Atlas | the same portrait with a plain undyed-wool scarf instead of a blue-and-mustard striped one, so it cannot be read as a school uniform | round 12 |

Video (trailers) is made by Mark in Flow from a written prompt pack. No video is generated by agents.

## Sound
- **Everything is synthesised in code.** Every sound effect, every mechanical sound and the background music is made at run time in `web/js/audio.js` with the Web Audio API: oscillators, filtered noise from a buffer of random numbers made once at start-up, envelopes, a short echo and a gentle compressor.
- **No samples and no third-party audio.** The repo has no audio files, nothing is recorded or downloaded, and no sound library or sample pack is used.
- **Music (round 11).** Generative ambient per table: slow pad chords plus a sparse melody. The notes come from each table's own `chimeNotes` scale in `TABLE_VOICES`. A seeded random walk picks the melody notes, so no tune is copied.
- **Mechanical sounds (round 11).** Flipper solenoid, pop bumper, slingshot, rubber and wall hits, drop targets, saucer kick, spinner, plunger, drain and the rolling ball are modelled from filtered noise bursts, short pitch-dropping body thumps and narrow-band metallic resonances. No recordings of real machines are used.
- **Licence.** The sounds are code in this repo, under the repo's EUPL-1.2.
