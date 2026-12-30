// Offline-first cache-first service worker with versioned cache name.
const CACHE_NAME = 'pinball-ww-v27-art';

const CORE_ASSETS = [
  './',
  './index.html',
  './app.css',
  './manifest.webmanifest',
  './icon.svg',
  './js/main.js',
  './js/physics.js',
  './js/missions.js',
  './js/game.js',
  './js/render.js',
  './js/input.js',
  './js/audio.js',
  './js/haptics.js',
  './js/i18n.js',
  './js/storage.js',
  './js/unlock.js',
  './js/unlock-code.js',
  './js/billing-native.js',
  './js/parental-gate.js',
  './js/tables/common.js',
  './js/tables/lantern.js',
  './js/tables/lantern-draw.js',
  './js/tables/tide.js',
  './js/tables/tide-draw.js',
  './js/tables/atlas.js',
  './js/tables/atlas-draw.js',
  './js/tables/alice.js',
  './js/tables/alice-draw.js',
  './js/tables/moby.js',
  './js/tables/moby-draw.js',
  './js/tables/eighty.js',
  './js/tables/eighty-draw.js',
  './js/tables/index.js',
];

const OPTIONAL_ART = [
  './img/cover-lantern.webp',
  './img/cover-tide.webp',
  './img/cover-atlas.webp',
  './img/cover-alice.webp',
  './img/cover-moby.webp',
  './img/cover-eighty.webp',
  './img/field-lantern-2.webp',
  './img/field-tide-2.webp',
  './img/field-atlas-2.webp',
  './img/field-alice.webp',
  './img/field-moby.webp',
  './img/field-eighty.webp',
  './img/eighty/bg-eighty-1-london.webp',
  './img/eighty/bg-eighty-2-suez.webp',
  './img/eighty/bg-eighty-3-india.webp',
  './img/eighty/bg-eighty-4-hongkong.webp',
  './img/eighty/bg-eighty-5-pacific.webp',
  './img/eighty/bg-eighty-6-america.webp',
  './img/eighty/char-fogg.webp',
  './img/eighty/char-passepartout.webp',
  './img/eighty/char-fix.webp',
  './img/eighty/char-aouda.webp',
  './img/alice/bg-alice-1-rabbithole.webp',
  './img/alice/bg-alice-2-hall.webp',
  './img/alice/bg-alice-3-pool.webp',
  './img/alice/bg-alice-4-teaparty.webp',
  './img/alice/bg-alice-5-croquet.webp',
  './img/alice/bg-alice-6-trial.webp',
  './img/alice/char-alice.webp',
  './img/alice/char-cheshire.webp',
  './img/alice/char-caterpillar.webp',
  './img/alice/char-rabbit.webp',
  './img/alice/char-queen.webp',
  './img/moby/bg-moby-1-nantucket.webp',
  './img/moby/bg-moby-2-quarterdeck.webp',
  './img/moby/bg-moby-3-gam.webp',
  './img/moby/bg-moby-4-typhoon.webp',
  './img/moby/bg-moby-5-chase.webp',
  './img/moby/bg-moby-6-calm.webp',
  './img/moby/char-ahab.webp',
  './img/moby/char-ishmael.webp',
  './img/moby/char-queequeg.webp',
  './img/alice/sprite-rabbit-watch.webp',
  './img/alice/sprite-rabbit-hop.webp',
  './img/alice/sprite-caterpillar.webp',
  './img/alice/sprite-cheshire.webp',
  './img/alice/sprite-grin.webp',
  './img/alice/sprite-card-guard.webp',
  './img/alice/sprite-bottle.webp',
  './img/alice/sprite-cake.webp',
  './img/alice/mini-alice-hall.webp',
  './img/alice/sprite-alice-key.webp',
  './img/alice/sprite-alice-door.webp',
  './img/moby/sprite-whale-surface.webp',
  './img/moby/sprite-whale-roll.webp',
  './img/moby/sprite-whale-flukes.webp',
  './img/moby/sprite-whale-breach.webp',
  './img/moby/sprite-pequod.webp',
  './img/moby/sprite-whaleboat.webp',
  './img/moby/sprite-doubloon.webp',
  './img/moby/sprite-spout.webp',
  './img/moby/mini-moby-deck.webp',
  './img/moby/sprite-moby-wheel.webp',
  './img/moby/sprite-moby-starbuck.webp',
  './img/eighty/sprite-fogg.webp',
  './img/eighty/sprite-passepartout.webp',
  './img/eighty/sprite-fix.webp',
  './img/eighty/sprite-aouda.webp',
  './img/eighty/sprite-train.webp',
  './img/eighty/sprite-steamer.webp',
  './img/eighty/sprite-elephant.webp',
  './img/eighty/sprite-sledge.webp',
  './img/eighty/sprite-reform-club.webp',
  './img/eighty/mini-eighty-carriage.webp',
  './img/eighty/sprite-eighty-conductor.webp',
  './img/eighty/sprite-eighty-train-side.webp',
  './img/atlas/bg-atlas-1-dusk.webp',
  './img/atlas/bg-atlas-2-instruments.webp',
  './img/atlas/bg-atlas-3-firststars.webp',
  './img/atlas/bg-atlas-4-milkyway.webp',
  './img/atlas/bg-atlas-5-comet.webp',
  './img/atlas/bg-atlas-6-solstice.webp',
  './img/atlas/char-elin.webp',
  './img/atlas/char-joris.webp',
  './img/atlas/char-nox.webp',
  './img/atlas/sprite-atlas-owl.webp',
  './img/atlas/sprite-atlas-comet.webp',
  './img/atlas/sprite-atlas-planet.webp',
  './img/atlas/sprite-atlas-elin.webp',
  './img/atlas/mini-atlas-orrery.webp',
  './img/tide/bg-tide-1-shallows.webp',
  './img/tide/bg-tide-2-current.webp',
  './img/tide/bg-tide-3-kelp.webp',
  './img/tide/bg-tide-4-swell.webp',
  './img/tide/bg-tide-5-moonlit.webp',
  './img/tide/bg-tide-6-bloom.webp',
  './img/tide/char-tamar.webp',
  './img/tide/char-pim.webp',
  './img/tide/char-okto.webp',
  './img/tide/sprite-tide-turtle.webp',
  './img/tide/sprite-tide-clam.webp',
  './img/tide/sprite-tide-seahorse.webp',
  './img/tide/sprite-tide-octopus.webp',
  './img/tide/mini-tide-grotto.webp',
  './img/lantern/bg-lantern-1-reeds.webp',
  './img/lantern/bg-lantern-2-bridge.webp',
  './img/lantern/bg-lantern-3-willows.webp',
  './img/lantern/bg-lantern-4-lock.webp',
  './img/lantern/bg-lantern-5-harbour.webp',
  './img/lantern/bg-lantern-6-parade.webp',
  './img/lantern/char-lina.webp',
  './img/lantern/char-bram.webp',
  './img/lantern/char-heron.webp',
  './img/lantern/sprite-lantern-ferry.webp',
  './img/lantern/sprite-lantern-heron.webp',
  './img/lantern/sprite-lantern-paper.webp',
  './img/lantern/sprite-lantern-lina.webp',
  './img/lantern/mini-lantern-workshop.webp',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then(async (cache) => {
      await cache.addAll(CORE_ASSETS);
      // Pre-cache optional art best-effort so install succeeds even if images are absent
      await Promise.all(
        OPTIONAL_ART.map((url) =>
          fetch(url)
            .then((res) => (res.ok ? cache.put(url, res) : null))
            .catch(() => null),
        ),
      );
      self.skipWaiting();
    }),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  event.respondWith(
    caches.match(req).then((cached) => {
      if (cached) return cached;
      return fetch(req).then((res) => {
        if (res && res.ok) {
          const copy = res.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(req, copy));
        }
        return res;
      });
    }),
  );
});
