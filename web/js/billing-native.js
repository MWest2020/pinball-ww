// The one-time purchase through the store, in the native app only. Modelled on Attago's
// src/access/playBilling.ts and Bazibo's web/js/billing-native.js (same maker): a thin wrapper round
// the open-source cordova-plugin-purchase (MIT), whose JavaScript the Capacitor app injects. There is
// no receipt server: the store's own purchase record on the device is the truth, and nothing here
// makes a network request of its own (Google Play Billing talks to Google Play from native code).

/** The one-time product in Play Console (Monetise > Products > One-time products), as Cortibo and Attago. */
export const PRODUCT_ID = 'full_unlock';

/**
 * The App Store purchase in the iOS app. Off: the iOS app gets no billing adapter and the gate stays
 * off there (unlock.js gateActive), so an iOS build never shows locked tables without a way to buy.
 * Before it goes on, port Bazibo's StoreKit 1 handling (web/js/apple-receipt.js and the `kept` cache
 * in its billing-native.js): without a receipt server StoreKit 1 does not report an old purchase at
 * the next start (docs/reference/store-prep.md).
 */
export const IOS_STORE_PURCHASE = false;

/** Is this the Capacitor app (Android or iOS), not the website? */
export function isNativeApp(win = globalThis.window) {
  return !!win?.Capacitor?.isNativePlatform?.();
}

/** 'android' | 'ios' | 'web' */
export function nativePlatform(win = globalThis.window) {
  if (!isNativeApp(win)) return 'web';
  const p = win.Capacitor?.getPlatform?.();
  return p === 'android' || p === 'ios' ? p : 'web';
}

/** May this app sell the full version through its store? Android: Google Play. iOS: only with IOS_STORE_PURCHASE. */
export function storePurchaseAllowed(win = globalThis.window, iosOn = IOS_STORE_PURCHASE) {
  const p = nativePlatform(win);
  return p === 'android' || (p === 'ios' && iosOn === true);
}

const NO_STORE = Object.freeze({ ok: false, reason: 'no-store' });
const wait = (ms) => new Promise((done) => setTimeout(done, ms));

/**
 * The store adapter: { start(), buy(), restore(), price(), onOwnedChange(fn) }.
 * Results: { ok: true, owned, pending? } or { ok: false, reason: 'no-store' | 'cancelled' | 'failed' }.
 */
export function createNativeBilling(
  win = globalThis.window,
  { pluginWaitMs = 8000, startWaitMs = 15000, orderWaitMs = 8000 } = {},
) {
  const listeners = [];
  let plugin = null;
  let registered = false;
  let ready = false;
  let starting = null;

  const platformId = () =>
    nativePlatform(win) === 'ios' ? plugin.Platform.APPLE_APPSTORE : plugin.Platform.GOOGLE_PLAY;
  const product = () => (plugin ? plugin.store.get(PRODUCT_ID, platformId()) : undefined);
  const owned = () => !!plugin?.store.owned({ id: PRODUCT_ID, platform: platformId() });
  // only once the store has answered, so a half-loaded store never locks someone who paid
  const emit = () => {
    if (ready) listeners.forEach((fn) => fn(owned()));
  };

  async function findPlugin() {
    for (let waited = 0; waited <= pluginWaitMs; waited += 100) {
      plugin = win.CdvPurchase || null;
      if (plugin?.store) return true;
      await wait(100);
    }
    return false;
  }

  async function connect() {
    if (!plugin?.store && !(await findPlugin())) return NO_STORE;
    const { store, ProductType, LogLevel } = plugin;
    try {
      if (registered) {
        await store.update(); // the plugin sets up only once
      } else {
        registered = true;
        store.verbosity = LogLevel.WARNING;
        store.register([{ id: PRODUCT_ID, type: ProductType.NON_CONSUMABLE, platform: platformId() }]);
        store
          .when()
          // finish() acknowledges the purchase; without it Google refunds it after three days
          .approved((transaction) => transaction.finish())
          .finished(emit)
          .receiptUpdated(emit);
        await store.initialize([platformId()]);
      }
    } catch {
      return NO_STORE;
    }
    // offline, no store, or an app the store does not know (a sideloaded test APK): ask again at the next buy
    if (!product() && !owned()) return NO_STORE;
    ready = true;
    emit();
    return { ok: true, owned: owned() };
  }

  function start() {
    if (!starting) {
      starting = connect().then((result) => {
        if (!result.ok) starting = null;
        return result;
      });
    }
    return Promise.race([starting, wait(startWaitMs).then(() => NO_STORE)]);
  }

  return {
    start,
    async buy() {
      const started = await start();
      if (!started.ok) return started;
      if (owned()) return { ok: true, owned: true };
      const offer = product()?.getOffer();
      if (!offer) return NO_STORE;
      const error = await plugin.store.order(offer);
      if (error) {
        const cancelled = error.code === plugin.ErrorCode.PAYMENT_CANCELLED;
        return { ok: false, reason: cancelled ? 'cancelled' : 'failed' };
      }
      // the purchase itself arrives a moment after the order; a slow payment stays pending
      for (let waited = 0; waited < orderWaitMs && !owned(); waited += 100) await wait(100);
      return { ok: true, owned: owned(), pending: !owned() };
    },
    async restore() {
      const started = await start();
      if (!started.ok) return started;
      if (await plugin.store.restorePurchases()) return { ok: false, reason: 'failed' };
      return { ok: true, owned: owned() };
    },
    /** The store's own price text, or '' when unknown. Never a price of ours. */
    price: () => product()?.pricing?.price ?? '',
    onOwnedChange(fn) {
      listeners.push(fn);
    },
  };
}
