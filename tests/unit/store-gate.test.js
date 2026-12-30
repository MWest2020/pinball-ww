// Store-prep: the free part, the full version, the offline code and the parental gate.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

import { FREE_TABLES, KEY_UNLOCK, createUnlock, gateActive, isFreeTable } from '../../web/js/unlock.js';
import { verifyCode, extractCode, UNLOCK_PUBLIC_KEY } from '../../web/js/unlock-code.js';
import { IOS_STORE_PURCHASE, PRODUCT_ID, isNativeApp, storePurchaseAllowed } from '../../web/js/billing-native.js';
import { makeQuestion, checkAnswer, MAX_TRIES } from '../../web/js/parental-gate.js';
import { handleModalKey } from '../../web/js/input.js';
import { TABLE_IDS } from '../../web/js/tables/index.js';

// The paid classics (round 11: Around the World in 80 Days joined the free part).
const CLASSICS = ['alice', 'moby'];
const { subtle } = globalThis.crypto;

const b64url = (bytes) => Buffer.from(bytes).toString('base64url');

/** A key pair of the test's own and a code signer in the issuer's format (format v1). */
async function makeIssuer() {
  const pair = await subtle.generateKey({ name: 'Ed25519' }, true, ['sign', 'verify']);
  const publicKey = b64url(new Uint8Array(await subtle.exportKey('raw', pair.publicKey)));
  async function mint({ version = 1, product = 1, id = null } = {}) {
    const payload = new Uint8Array(16);
    payload[0] = version;
    payload[1] = product;
    new DataView(payload.buffer).setUint32(2, 20815); // issued day
    payload.set(id || crypto.getRandomValues(new Uint8Array(10)), 6);
    const ctx = new TextEncoder().encode('bazibo-unlock-v1');
    const data = new Uint8Array(ctx.length + 16);
    data.set(ctx);
    data.set(payload, ctx.length);
    const sig = new Uint8Array(await subtle.sign({ name: 'Ed25519' }, pair.privateKey, data));
    return `BZB1.${b64url(payload)}.${b64url(sig)}`;
  }
  return { publicKey, mint };
}

function memoryStorage() {
  const m = new Map();
  return {
    getItem: (k) => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => m.set(k, String(v)),
    removeItem: (k) => m.delete(k),
    map: m,
  };
}

/** A stand-in store adapter with scripted answers. */
function fakeBilling({ startAnswer = { ok: true, owned: false }, buyAnswer = { ok: true, owned: true } } = {}) {
  const listeners = [];
  return {
    startAnswer,
    buyAnswer,
    start() {
      return Promise.resolve(this.startAnswer);
    },
    buy() {
      return Promise.resolve(this.buyAnswer);
    },
    restore() {
      return Promise.resolve(this.startAnswer);
    },
    price: () => '€ 1,00',
    onOwnedChange: (fn) => listeners.push(fn),
    emit: (owned) => listeners.forEach((fn) => fn(owned)),
  };
}

test('the free part is one constant: the three original tables and 80 Days free, Alice and Moby-Dick paid', () => {
  assert.deepEqual([...FREE_TABLES], ['lantern', 'tide', 'atlas', 'eighty']);
  assert.ok(Object.isFrozen(FREE_TABLES));
  for (const id of FREE_TABLES) assert.ok(TABLE_IDS.includes(id), `${id} is a real table`);
  assert.deepEqual(
    TABLE_IDS.filter((id) => !isFreeTable(id)),
    CLASSICS,
  );
});

test('gate off (the web preview without ?gate): every table is open and nothing is stored', async () => {
  const storage = memoryStorage();
  const u = createUnlock({ active: false, storage });
  await u.start();
  for (const id of TABLE_IDS) assert.equal(u.isLocked(id), false, `${id} open on the web`);
  assert.equal(u.isOwned(), true);
  assert.equal(u.ownedBy(), 'free');
  assert.equal(storage.map.size, 0);
});

test('gate on, nothing bought: the free tables play, the classics are locked', async () => {
  const u = createUnlock({ active: true, storage: memoryStorage() });
  await u.start();
  for (const id of FREE_TABLES) assert.equal(u.isLocked(id), false, `${id} free`);
  for (const id of CLASSICS) assert.equal(u.isLocked(id), true, `${id} locked`);
  assert.equal(u.isOwned(), false);
  assert.equal(u.ownedBy(), null);
});

test('a valid code opens the classics and stays open after a restart', async () => {
  const issuer = await makeIssuer();
  const verify = (input) => verifyCode(input, { publicKey: issuer.publicKey });
  const storage = memoryStorage();
  const code = await issuer.mint();

  const u = createUnlock({ active: true, storage, verify });
  let changes = 0;
  u.subscribe(() => changes++);
  const res = await u.redeem(code);
  assert.equal(res.ok, true);
  assert.equal(res.code, code);
  assert.match(res.id, /^[0-9a-f]{20}$/);
  assert.equal(changes, 1);
  for (const id of CLASSICS) assert.equal(u.isLocked(id), false);
  assert.equal(u.ownedBy(), 'code');

  // restart: a new unlock on the same storage, which checks the kept code offline again
  const again = createUnlock({ active: true, storage, verify });
  assert.equal(again.isOwned(), true, 'open at once, before the check');
  await again.start();
  assert.equal(again.isOwned(), true, 'still open after the start check');
  for (const id of CLASSICS) assert.equal(again.isLocked(id), false);
  assert.deepEqual(JSON.parse(storage.getItem(KEY_UNLOCK)), { code });
});

test('invalid codes keep the classics locked: garbage, a changed signature, a foreign key, wrong product, revoked', async () => {
  const issuer = await makeIssuer();
  const other = await makeIssuer();
  const verify = (input) => verifyCode(input, { publicKey: issuer.publicKey });
  const u = createUnlock({ active: true, storage: memoryStorage(), verify });

  const good = await issuer.mint();
  const flipped = good.replace(/^(BZB1\..{30})(.)/, (_, a, b) => a + (b === 'A' ? 'B' : 'A'));
  const cases = [
    ['', 'format'],
    ['hello', 'format'],
    ['BZB1.abc.def', 'format'],
    [good + 'A', 'format'],
    [flipped, 'signature'],
    [await other.mint(), 'signature'],
    [await issuer.mint({ product: 2 }), 'format'],
    [await issuer.mint({ version: 2 }), 'format'],
    ['x'.repeat(401), 'format'],
  ];
  for (const [input, reason] of cases) {
    const res = await u.redeem(input);
    assert.equal(res.ok, false, `refused: ${input.slice(0, 20)}`);
    assert.equal(res.reason, reason, `reason for ${input.slice(0, 20)}`);
  }
  for (const id of CLASSICS) assert.equal(u.isLocked(id), true);

  const id = new Uint8Array(10).fill(7);
  const revokedCode = await issuer.mint({ id });
  const revoked = await verifyCode(revokedCode, { publicKey: issuer.publicKey, revoked: ['07'.repeat(10)] });
  assert.deepEqual(revoked, { ok: false, reason: 'revoked' });
});

test('the real issuer key refuses a well-formed code that it did not sign', async () => {
  const issuer = await makeIssuer();
  const foreign = await issuer.mint();
  assert.equal(UNLOCK_PUBLIC_KEY, 'Dpnm6nFTwx1A-kFUf7IMoz4SVUF-O_biI-edjvzpP_4', 'the same key as Bazibo, Cortibo and Attago');
  assert.deepEqual(await verifyCode(foreign), { ok: false, reason: 'signature' });
});

test('a code pasted from a mail (wrapped, or as the #unlock= link) is found', async () => {
  const issuer = await makeIssuer();
  const code = await issuer.mint();
  assert.equal(extractCode(`  ${code.slice(0, 50)}\n${code.slice(50)} `), code);
  assert.equal(extractCode(`https://bazibo.nl/#unlock=${code}`), code);
  const res = await verifyCode(`${code.slice(0, 40)} \n ${code.slice(40)}`, { publicKey: issuer.publicKey });
  assert.equal(res.ok, true);
});

test('a forged code in storage is dropped at the start; an old WebView keeps a code it cannot check', async () => {
  const issuer = await makeIssuer();
  const verify = (input) => verifyCode(input, { publicKey: issuer.publicKey });
  const storage = memoryStorage();
  storage.setItem(KEY_UNLOCK, JSON.stringify({ code: 'BZB1.forged' }));
  const u = createUnlock({ active: true, storage, verify });
  await u.start();
  assert.equal(u.isOwned(), false);
  assert.equal(storage.getItem(KEY_UNLOCK), null);

  const code = await issuer.mint();
  storage.setItem(KEY_UNLOCK, JSON.stringify({ code }));
  const old = createUnlock({ active: true, storage, verify: async () => ({ ok: false, reason: 'unsupported' }) });
  await old.start();
  assert.equal(old.isOwned(), true);
});

test('the store purchase opens the classics, persists, and a refund closes them again', async () => {
  const storage = memoryStorage();
  const billing = fakeBilling();
  const u = createUnlock({ active: true, billing, storage });
  await u.start();
  assert.equal(u.isLocked('alice'), true);
  assert.equal(u.price(), '€ 1,00');

  const res = await u.buy();
  assert.deepEqual(res, { ok: true, owned: true });
  assert.equal(u.isLocked('alice'), false);
  assert.equal(u.ownedBy(), 'store');

  // restart offline: the store does not answer, the last clear answer holds
  const offline = fakeBilling({ startAnswer: { ok: false, reason: 'no-store' } });
  const again = createUnlock({ active: true, billing: offline, storage });
  await again.start();
  assert.equal(again.isLocked('moby'), false);

  // the store says "not owned" (a refund): locked again, also after the next restart
  const refunded = fakeBilling({ startAnswer: { ok: true, owned: false } });
  const third = createUnlock({ active: true, billing: refunded, storage });
  await third.start();
  assert.equal(third.isLocked('moby'), true);
  assert.equal(createUnlock({ active: true, storage }).isLocked('moby'), true);
});

test('a cancelled or failed purchase opens nothing; the store event updates the state', async () => {
  const billing = fakeBilling({ buyAnswer: { ok: false, reason: 'cancelled' } });
  const u = createUnlock({ active: true, billing, storage: memoryStorage() });
  await u.start();
  assert.deepEqual(await u.buy(), { ok: false, reason: 'cancelled' });
  assert.equal(u.isLocked('alice'), true);
  assert.equal(u.isLocked('eighty'), false, '80 Days is free');
  billing.emit(true);
  assert.equal(u.isLocked('alice'), false);
});

test('gateActive: the Android app yes, the iOS app only with its store on, the web only with ?gate', () => {
  const app = (platform) => ({
    Capacitor: { isNativePlatform: () => true, getPlatform: () => platform },
    location: { search: '' },
  });
  const web = (search) => ({ location: { search } });
  assert.equal(gateActive(app('android')), true);
  assert.equal(gateActive(app('ios')), IOS_STORE_PURCHASE);
  assert.equal(IOS_STORE_PURCHASE, false, 'iOS store purchase not wired yet (store-prep.md)');
  assert.equal(gateActive(web('')), false);
  assert.equal(gateActive(web('?test')), false);
  assert.equal(gateActive(web('?gate')), true);
  assert.equal(gateActive(undefined), false);
  assert.equal(isNativeApp(web('')), false);
  assert.equal(storePurchaseAllowed(app('android')), true);
  assert.equal(storePurchaseAllowed(web('?gate')), false);
  assert.equal(PRODUCT_ID, 'full_unlock');
});

test('parental gate: a written-out sum with a typed two- or three-digit answer', () => {
  for (let i = 0; i < 50; i++) {
    const r = i / 50;
    const q = makeQuestion(() => r, i % 2 ? 'nl' : 'en');
    assert.ok(q.answer >= 18 && q.answer <= 108);
    assert.doesNotMatch(q.text, /\d/, 'no digits in the question');
    assert.equal(checkAnswer(q, String(q.answer)), true);
    assert.equal(checkAnswer(q, ` ${q.answer} `), true);
    assert.equal(checkAnswer(q, String(q.answer + 1)), false);
    assert.equal(checkAnswer(q, ''), false);
  }
  assert.match(makeQuestion(() => 0, 'nl').text, /^Hoeveel is zes keer drie\?$/);
  assert.match(makeQuestion(() => 0, 'en').text, /^What is six times three\?$/);
  assert.equal(MAX_TRIES, 3);
});

test('Escape closes the full-version card and the gate; P (typed in the code field) does not', () => {
  assert.deepEqual(handleModalKey('unlock', 'Escape'), { close: true });
  assert.deepEqual(handleModalKey('gate', 'Escape'), { close: true });
  assert.deepEqual(handleModalKey('unlock', 'KeyP'), { close: false });
  assert.deepEqual(handleModalKey('gate', 'KeyP'), { close: false });
});

test('no network and no tracking in the unlock code; noindex and a strict CSP stay', () => {
  const read = (rel) => fs.readFileSync(new URL(`../../web/${rel}`, import.meta.url), 'utf8');
  for (const f of ['js/unlock.js', 'js/unlock-code.js', 'js/billing-native.js', 'js/parental-gate.js']) {
    const src = read(f);
    assert.doesNotMatch(src, /\bfetch\(|XMLHttpRequest|sendBeacon|WebSocket|analytics|gtag|firebase/i, `${f} sends nothing`);
  }
  const html = read('index.html');
  assert.match(html, /<meta name="robots" content="noindex, nofollow"/);
  assert.match(html, /http-equiv="Content-Security-Policy"[^>]*connect-src 'self';/);
  assert.match(read('_headers'), /X-Robots-Tag: noindex, nofollow/);
  assert.match(read('robots.txt'), /Disallow: \//);
  const sw = read('sw.js');
  for (const f of ['unlock.js', 'unlock-code.js', 'billing-native.js', 'parental-gate.js']) {
    assert.ok(sw.includes(`./js/${f}`), `${f} precached`);
  }
  const ids = [...html.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]);
  assert.equal(new Set(ids).size, ids.length, 'every id in index.html once');
});

test('the Capacitor wrapper: app id work.westerweel.pinball, the name Once Upon a Pinball, web/ shipped as it is', () => {
  const cfg = JSON.parse(fs.readFileSync(new URL('../../capacitor.config.json', import.meta.url), 'utf8'));
  assert.equal(cfg.appId, 'work.westerweel.pinball');
  assert.equal(cfg.appName, 'Once Upon a Pinball');
  assert.equal(cfg.webDir, 'web');
  assert.equal(cfg.android.webContentsDebuggingEnabled, false);
  const pkg = JSON.parse(fs.readFileSync(new URL('../../package.json', import.meta.url), 'utf8'));
  const deps = Object.keys(pkg.dependencies || {}).sort();
  assert.deepEqual(deps, ['@capacitor/android', '@capacitor/app', '@capacitor/core', '@capacitor/ios', 'cordova-plugin-purchase']);
});
