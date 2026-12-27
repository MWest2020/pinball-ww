# Table 6: Around the World in 80 Days (nl: De reis om de wereld in 80 dagen) - design brief for the builder

Owner direction (Mark, 26 Dec 2026): tables from public-domain literary classics, our own interpretation of the original
text (Jules Verne, 1872/1873; see docs/reference/classics.md). Mark asked for "a city-hopping mission map with a timer
mode in Classic only". Keep clear of film versions: NO hot-air balloon (it is not in the book), no film cast likeness.

## Look
A Victorian travel atlas: warm parchment and sepia map, Reform-Club green and brass, steamship red and black, a deep
ocean blue for the sea routes, railway-ticket cream. Playfield art web/img/field-eighty.webp, menu card
web/img/cover-eighty.webp. Rails as brass railway track; inserts as round city stamps and a pocket-watch / calendar
dial. Distinct from Atlas (indigo night sky) and Alice (daylight garden): this is a warm, busy-but-tidy map table.

## Signature: the journey map
- A route of 9 CITY STOPS from the book drawn as a ring of stamp inserts round the playfield: London, Suez, Bombay,
  Calcutta, Hong Kong, Yokohama, San Francisco, New York, back to London. The current destination is lit.
- Each stop is reached by a specific SHOT (the "leg"), and the leg's means of travel from the book shows on the
  insert: train (Mont Cenis, Bombay-Calcutta), steamer (Mongolia, Rangoon, Carnatic, Henrietta), the elephant Kiouni
  (the Indian jungle detour), the land-yacht sledge across Nebraska. Completing a leg stamps the city and lights the
  next one (a different shot each time, so the player travels round the table).
- THE CALENDAR: a dial insert showing days used (out of 80). In CLASSIC ONLY the journey is a timer mode: each leg
  has a visible countdown; when it runs out you lose "days" (the dial advances) but you never lose the journey; reach
  London with days to spare for a bonus. In CALM there is no timer and no days lost (the dial only shows progress).
- THE DATE LINE TWIST (from the book's ending): crossing the "date line" lane (a specific orbit) gains a day back;
  arriving in London "a day early" is the finale trigger.

## Other features
- RAILWAY RAMP: a long ramp drawn as a railway on a trestle bridge (the Bombay-Calcutta line), the main leg shot.
- STEAMER ORBIT: a loop round the top (sea routes); counts as the steamer legs.
- KIOUNI SCOOP: a saucer on the right (the elephant ride) that starts the lit leg / mode; ejects at an angle.
- PASSEPARTOUT'S DETOURS: 3 drop targets (the circus at Yokohama, the shaky bridge at Medicine Bow that the train
  rushes across, the fog off Shanghai) that award a detour bonus and light the earned outlane save when completed.
- FIX'S WARRANT: a stand-up target that wanders between 3 positions (Detective Fix following); hitting him "delays the
  detective" for a bonus (calm, never violent).
- 3 pop bumpers as ship's paddle wheels / steam vents; skill shot like the other tables.
- MULTIBALL "Full Steam": lock 3 balls in the Kiouni scoop/steamer hold; during multiball the railway ramp and the
  steamer orbit score jackpots; the Henrietta burning her own woodwork for fuel is a calm, warm glow (not a fire hazard
  scene).
- Its own lower third (different from all five other tables).

## Ranks (story order, nl + en)
1. The Wager: at the Reform Club, hit the 3 card-table targets (the whist wager).
2. Suez to Bombay: 2 steamer orbits.
3. The Elephant: ride Kiouni (scoop) then the railway ramp within the leg.
4. The Pacific: Yokohama to San Francisco, 2 steamer orbits and the date-line lane.
5. Across America: the land-yacht sledge: 3 railway ramps (combo, alternating flippers welcome).
Finale "A Day to Spare": 30-45 s shared finale mode, 2-ball, jackpots on the railway ramp and the date-line lane, the
map's route lights up stamp by stamp, ends with "Phileas Fogg won the wager - and found far more on the way" (short,
nl + en).

## Sound identity
Steam whistle (soft), railway clack on the ramp, a ship's horn for steamer orbits, a ticking calendar, an elephant
trumpet that is quiet and friendly, a brass-band 3-note fanfare for each stamped city. Nothing shrill.

## Tests
- Railway ramp, steamer orbit, date-line lane, Kiouni scoop reachable from a cradle (>= 3 distinct 20 ms windows per
  ramp id; bots read geo.flippers).
- Journey: each leg lights a different shot; classic leg timer runs only in real play time and only in Classic; calm
  has no timers and loses no days; date line gives a day back; finale reachable in calm bot play.
- Multiball after 3 locks, jackpots.
- Balance on whole classic games (cap >= 1500 s): outlane share 40-55%, ball-life median >= 40 s, save armed <= 30%,
  classic median ranks completed >= 3; calm score per bot-minute within +-20% of the other tables.
- Strings in nl and en; no balloon anywhere in strings or art.
