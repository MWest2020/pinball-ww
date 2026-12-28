// The full-version code, checked offline (pure, no DOM, no network).
//
// One code for all of Westerweel Works' apps (Mark, 16 Dec 2026; MWest2020/bazibo
// docs/reference/one-code-all-apps.md). The code is Bazibo's, format v1, minted by the issuer in
// MWest2020/internetnl-cli and checked here exactly as Bazibo (web/js/unlock-code.js), Cortibo and
// Attago (src/access/unlockCode.ts, ported from there; same maker, EUPL-1.2/MIT) do:
//
//   code    = "BZB1." + b64url(payload) + "." + b64url(sig)      base64url, no padding, 114 characters
//   payload = 16 bytes: [0] version 1, [1] product 1 (full version),
//             [2..5] issued day (uint32 big-endian), [6..15] the code id (random)
//   sig     = Ed25519 over "bazibo-unlock-v1" || payload        64 bytes
//
// Nothing is sent and a code is never logged. The device count of the issuer is not used yet: the
// issuer must first know this app (docs/reference/store-prep.md), and until then the app reaches
// nothing outside itself (connect-src 'self').

const CODE_RE = /^BZB1\.([A-Za-z0-9_-]{22})\.([A-Za-z0-9_-]{86})$/;
const CONTEXT = 'bazibo-unlock-v1';
/** The most text looked at (a code wrapped in a mail, or the mail's link). */
const MAX_INPUT = 400;

/** The issuer's public key (raw 32 bytes, base64url): the same as Bazibo's UNLOCK_PUBLIC_KEY. */
export const UNLOCK_PUBLIC_KEY = 'Dpnm6nFTwx1A-kFUf7IMoz4SVUF-O_biI-edjvzpP_4';

/** Code ids (payload bytes 6-15 as 20 hex characters) that no longer open anything: keep level with Bazibo's web/js/revoked.js. */
export const REVOKED = Object.freeze([]);

const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';

/** Strict base64url: null when the unused bits are not zero, so a code has exactly one spelling. */
export function decodeB64url(text, size) {
  const out = new Uint8Array(size);
  let acc = 0;
  let bits = 0;
  let at = 0;
  for (const ch of text) {
    const v = B64.indexOf(ch);
    if (v < 0) return null;
    acc = (acc << 6) | v;
    bits += 6;
    if (bits >= 8) {
      bits -= 8;
      if (at < size) out[at++] = (acc >> bits) & 0xff;
      else return null;
      acc &= (1 << bits) - 1;
    }
  }
  return at === size && acc === 0 ? out : null;
}

/** The code in what was pasted: the bare code (a mail may have wrapped it) or a link with #unlock= / ?unlock=. */
export function extractCode(input) {
  if (typeof input !== 'string' || input.length > MAX_INPUT) return '';
  const text = input.replace(/[\s\u200B-\u200D\u2060\uFEFF]+/g, '');
  const m = /[#?&]unlock=([A-Za-z0-9._-]+)/.exec(text);
  return m ? m[1] : text;
}

/**
 * Check a code offline. Resolves to { ok: true, code, id } or { ok: false, reason } with reason
 * 'format' | 'signature' | 'revoked' | 'unsupported' (no Ed25519 in this WebView: an old one).
 * `publicKey`, `revoked` and `subtle` are parameters so the tests sign with keys of their own.
 */
export async function verifyCode(
  input,
  { publicKey = UNLOCK_PUBLIC_KEY, revoked = REVOKED, subtle = globalThis.crypto?.subtle } = {},
) {
  const code = extractCode(input);
  const match = CODE_RE.exec(code);
  const payload = match && decodeB64url(match[1], 16);
  const sig = match && decodeB64url(match[2], 64);
  if (!payload || !sig || payload[0] !== 1 || payload[1] !== 1) return { ok: false, reason: 'format' };

  const raw = decodeB64url(publicKey, 32);
  let key;
  try {
    if (!subtle || !raw) throw new Error('no subtle');
    key = await subtle.importKey('raw', raw, { name: 'Ed25519' }, false, ['verify']);
  } catch {
    return { ok: false, reason: 'unsupported' };
  }
  const context = new TextEncoder().encode(CONTEXT);
  const data = new Uint8Array(context.length + payload.length);
  data.set(context);
  data.set(payload, context.length);
  let good = false;
  try {
    good = await subtle.verify({ name: 'Ed25519' }, key, sig, data);
  } catch {
    good = false;
  }
  if (!good) return { ok: false, reason: 'signature' };

  const id = Array.from(payload.subarray(6), (b) => b.toString(16).padStart(2, '0')).join('');
  return revoked.includes(id) ? { ok: false, reason: 'revoked' } : { ok: true, code, id };
}
