// The free part and the full version (pure, no DOM). Modelled on Bazibo's web/js/unlock.js and
// Attago's src/access/access.ts (same maker): one `owned` flag, made true only by the store's own
// purchase (billing-native.js) or a code whose signature checks out offline (unlock-code.js). Never
// faked. Kept on the device only (localStorage), nothing sent.
//
// The gate is only active in the native Android app (and the iOS app once IOS_STORE_PURCHASE is on),
// or on the website behind the test flag `?gate`. The web preview without the flag stays fully playable.

import { verifyCode } from './unlock-code.js';
import { nativePlatform, storePurchaseAllowed } from './billing-native.js';

/**
 * THE config constant for the free/paid split: the tables anyone can play without the full version.
 * Round 11 (Mark, 29 Dec 2026: "maybe make at least one literary machine free"): the three original tables
 * plus one classic, Around the World in 80 Days (the best-rated table in the round-8 reviews and the
 * strongest first impression: London, the wager, the travel posters), are free; Alice and Moby-Dick open
 * with the one-time purchase or a code. Change only this list.
 */
export const FREE_TABLES = Object.freeze(['lantern', 'tide', 'atlas', 'eighty']);

/** localStorage key of the unlock (separate from settings and scores). */
export const KEY_UNLOCK = 'pinball_ww_unlock_v1';

/**
 * Is the gate active here? The Android app always; the iOS app only while it can sell through the
 * App Store (an app with locks and no way to buy would be refused in review); the website only with
 * `?gate` in the address (a test flag for the private preview), never otherwise.
 */
export function gateActive(win = globalThis.window) {
  const p = nativePlatform(win);
  if (p !== 'web') return storePurchaseAllowed(win);
  try {
    return new URLSearchParams(win?.location?.search || '').has('gate');
  } catch {
    return false;
  }
}

/** Is this table part of the free part? */
export function isFreeTable(tableId, free = FREE_TABLES) {
  return free.includes(tableId);
}

function safeStorage(storage) {
  return {
    read() {
      try {
        const raw = storage?.getItem(KEY_UNLOCK);
        const v = raw ? JSON.parse(raw) : null;
        return v && typeof v === 'object' ? v : {};
      } catch {
        return {};
      }
    },
    write(v) {
      try {
        if (!v.bought && !v.code) storage?.removeItem(KEY_UNLOCK);
        else storage?.setItem(KEY_UNLOCK, JSON.stringify(v));
      } catch {
        // storage blocked: this session still works
      }
    },
  };
}

/**
 * createUnlock({ active, billing, storage, verify, free }) -> {
 *   active, isOwned(), isLocked(tableId), ownedBy(), price(), subscribe(fn),
 *   start(), buy(), restore(), redeem(input)
 * }
 * `billing` is the store adapter or null (the website, a test). `storage` is localStorage-like.
 */
export function createUnlock({ active = false, billing = null, storage = null, verify = verifyCode, free = FREE_TABLES } = {}) {
  const store = safeStorage(storage);
  const listeners = new Set();
  const saved = store.read();
  // the store's last clear answer, so a buyer can also play offline
  let bought = saved.bought === true;
  let code = typeof saved.code === 'string' && saved.code ? saved.code : null;

  const persist = () => store.write({ ...(bought ? { bought: true } : {}), ...(code ? { code } : {}) });
  const notify = () => listeners.forEach((fn) => fn());
  const isOwned = () => !active || bought || !!code;

  const setBought = (owned) => {
    if (bought === owned) return;
    bought = owned;
    persist();
    notify();
  };
  billing?.onOwnedChange?.(setBought);

  /** Only a clear answer from the store changes what is open; no answer keeps the last one. */
  const ask = async (question) => {
    if (!billing) return { ok: false, reason: 'no-store' };
    try {
      const result = await question(billing);
      if (result && result.ok) setBought(!!result.owned);
      return result;
    } catch {
      return { ok: false, reason: 'failed' };
    }
  };

  return {
    active,
    isOwned,
    isLocked: (tableId) => !isOwned() && !isFreeTable(tableId, free),
    /** 'free' (gate off) | 'store' | 'code' | null */
    ownedBy: () => (!active ? 'free' : bought ? 'store' : code ? 'code' : null),
    price: () => (billing ? billing.price() : ''),
    subscribe(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    async start() {
      if (!active) return;
      if (code) {
        const result = await verify(code);
        // a WebView that cannot check it (any more) keeps it; a forged or revoked code goes
        if (!result.ok && result.reason !== 'unsupported') {
          code = null;
          persist();
          notify();
        }
      }
      await ask((b) => b.start());
    },
    buy: () => ask((b) => b.buy()),
    restore: () => ask((b) => b.restore()),
    async redeem(input) {
      const result = await verify(input);
      if (result.ok) {
        code = result.code;
        persist();
        notify();
      }
      return result;
    },
  };
}
