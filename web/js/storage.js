// Local-only storage helpers (settings and local top-5 score tables per table per mode).
// Nothing else stored, nothing sent. Safe when localStorage is unavailable.

import { detectLanguage, LANGS } from './i18n.js';

const KEY_SETTINGS = 'pinball_ww_settings_v1';
const KEY_BEST = 'pinball_ww_best_v1';
const KEY_SCORES = 'pinball_ww_scores_v2';
const KEY_INITIALS = 'pinball_ww_initials_v1';

export const TOP_SCORE_LIMIT = 5;
export const INITIALS_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';

/** Return true iff `val` is exactly 3 uppercase ASCII letters A-Z. */
export function isValidInitials(val) {
  return typeof val === 'string' && /^[A-Z]{3}$/.test(val);
}

/** Normalize raw initials input into 3 uppercase A-Z letters (or fallback). */
export function normalizeInitials(raw, fallback = 'AAA') {
  const cleanFallback = isValidInitials(fallback) ? fallback : 'AAA';
  if (typeof raw !== 'string') return cleanFallback;
  const letters = raw.toUpperCase().replace(/[^A-Z]/g, '');
  if (!letters.length) return cleanFallback;
  return (letters + cleanFallback).slice(0, 3);
}

/** Pure check: does `score` qualify for the top-N leaderboard? */
export function qualifiesForTopScore(list, score, limit = TOP_SCORE_LIMIT) {
  const clean = Math.max(0, Math.floor(Number(score) || 0));
  if (clean <= 0) return false;
  const arr = Array.isArray(list) ? list : [];
  if (arr.length < limit) return true;
  const sorted = arr
    .map((e) => Math.max(0, Math.floor(Number(e && e.score) || 0)))
    .sort((a, b) => b - a);
  return clean > sorted[limit - 1];
}

/**
 * Pure insert/sort/trim for a local top-N score list.
 * Optional `sessionId` replaces an existing entry with the same sessionId (used by Calm mode).
 * Returns { list, rank } where rank is 0-based index or -1 if not inserted.
 */
export function insertTopScore(list, entry, limit = TOP_SCORE_LIMIT) {
  const cleanScore = Math.max(0, Math.floor(Number(entry && entry.score) || 0));
  const rawInitials = entry && typeof entry.initials === 'string' ? entry.initials : '';
  const initials =
    rawInitials === '---' ? '---' : normalizeInitials(rawInitials, 'AAA');
  const sessionId = entry && entry.sessionId ? String(entry.sessionId) : null;

  const base = [];
  if (Array.isArray(list)) {
    for (let i = 0; i < list.length; i++) {
      const item = list[i];
      if (!item || typeof item !== 'object') continue;
      const sc = Math.max(0, Math.floor(Number(item.score) || 0));
      if (sc <= 0) continue;
      if (sessionId && item.sessionId && String(item.sessionId) === sessionId) continue;
      const init =
        item.initials === '---' ? '---' : normalizeInitials(item.initials, 'AAA');
      base.push({
        initials: init,
        score: sc,
        ...(item.sessionId ? { sessionId: String(item.sessionId) } : {}),
      });
    }
  }

  let candidate = null;
  if (cleanScore > 0) {
    candidate = {
      initials,
      score: cleanScore,
      ...(sessionId ? { sessionId } : {}),
    };
    base.push(candidate);
  }

  // Sort descending by score; earlier entries win exact ties
  base.sort((a, b) => b.score - a.score);
  const trimmed = base.slice(0, limit);
  const rank = candidate ? trimmed.indexOf(candidate) : -1;

  return { list: trimmed, rank };
}

function readJson(key, fallback) {
  try {
    if (typeof localStorage === 'undefined') return fallback;
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : fallback;
  } catch {
    return fallback;
  }
}

function writeJson(key, value) {
  try {
    if (typeof localStorage === 'undefined') return;
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore quota / privacy mode errors
  }
}

function savedOr(saved, key, defaults, fallback) {
  if (typeof saved[key] === 'boolean') return saved[key];
  if (typeof defaults[key] === 'boolean') return defaults[key];
  return fallback;
}

/**
 * Load settings. Missing keys (older saves) fall back to `defaults`, then to:
 * sound on, vibration off, music on (main.js passes music: false under reduced motion),
 * effects on, mechanical only off.
 */
export function loadSettings(defaults = {}) {
  const saved = readJson(KEY_SETTINGS, {});
  const d = defaults && typeof defaults === 'object' ? defaults : {};
  const lang = LANGS.includes(saved.lang) ? saved.lang : detectLanguage();
  const mode = saved.mode === 'classic' ? 'classic' : 'calm';
  const sound = typeof saved.sound === 'boolean' ? saved.sound : true;
  const vibration = savedOr(saved, 'vibration', d, false);
  const music = savedOr(saved, 'music', d, true);
  const effects = savedOr(saved, 'effects', d, true);
  const mechOnly = savedOr(saved, 'mechOnly', d, false);
  return { lang, mode, sound, vibration, music, effects, mechOnly };
}

export function saveSettings(settings) {
  writeJson(KEY_SETTINGS, {
    lang: LANGS.includes(settings.lang) ? settings.lang : 'en',
    mode: settings.mode === 'classic' ? 'classic' : 'calm',
    sound: !!settings.sound,
    vibration: !!settings.vibration,
    music: settings.music !== false,
    effects: settings.effects !== false,
    mechOnly: !!settings.mechOnly,
  });
}

export function loadLastInitials() {
  try {
    if (typeof localStorage === 'undefined') return 'AAA';
    const raw = localStorage.getItem(KEY_INITIALS);
    return normalizeInitials(raw, 'AAA');
  } catch {
    return 'AAA';
  }
}

export function saveLastInitials(initials) {
  try {
    if (typeof localStorage === 'undefined') return;
    localStorage.setItem(KEY_INITIALS, normalizeInitials(initials, 'AAA'));
  } catch {
    // Ignore quota / privacy mode errors
  }
}

export function loadBestScores() {
  return readJson(KEY_BEST, {});
}

function loadAllScoreTables() {
  return readJson(KEY_SCORES, {});
}

/** Return top-5 array of { initials, score } for (tableId, mode), migrating legacy single best if needed. */
export function getTopScores(tableId, mode) {
  const all = loadAllScoreTables();
  const tbl = all[tableId];
  if (tbl && Array.isArray(tbl[mode])) {
    return insertTopScore(tbl[mode], { score: 0 }, TOP_SCORE_LIMIT).list;
  }
  // Migrate legacy single best score cleanly
  const legacyAll = loadBestScores();
  const legacyVal = Number(legacyAll[tableId] && legacyAll[tableId][mode]);
  if (Number.isFinite(legacyVal) && legacyVal > 0) {
    return [{ initials: mode === 'calm' ? '---' : 'AAA', score: Math.floor(legacyVal) }];
  }
  return [];
}

export function getBestEntry(tableId, mode) {
  const list = getTopScores(tableId, mode);
  return list.length ? list[0] : null;
}

export function getBestScore(tableId, mode) {
  const top = getBestEntry(tableId, mode);
  return top ? top.score : 0;
}

/** Insert a score into the local top-5 list for (tableId, mode). Returns { list, rank, best, isNew }. */
export function recordTopScore(tableId, mode, score, initials = 'AAA', sessionId = null) {
  const clean = Math.max(0, Math.floor(score || 0));
  const prevBest = getBestScore(tableId, mode);
  const current = getTopScores(tableId, mode);
  const { list, rank } = insertTopScore(
    current,
    { initials, score: clean, sessionId },
    TOP_SCORE_LIMIT,
  );

  const all = loadAllScoreTables();
  if (!all[tableId] || typeof all[tableId] !== 'object') all[tableId] = {};
  all[tableId][mode] = list;
  writeJson(KEY_SCORES, all);

  const best = list.length ? list[0].score : 0;
  if (best > prevBest) {
    const legacy = loadBestScores();
    if (!legacy[tableId] || typeof legacy[tableId] !== 'object') legacy[tableId] = {};
    legacy[tableId][mode] = best;
    writeJson(KEY_BEST, legacy);
  }
  if (mode === 'classic' && isValidInitials(initials)) {
    saveLastInitials(initials);
  }

  return { list, rank, best, isNew: clean > prevBest && clean > 0 };
}

/** Backwards-compatible wrapper for recording a best score. */
export function recordBestScore(tableId, mode, score, initials = null, sessionId = null) {
  const init = initials ?? (mode === 'calm' ? '---' : loadLastInitials());
  const res = recordTopScore(tableId, mode, score, init, sessionId);
  return { best: res.best, isNew: res.isNew, list: res.list, rank: res.rank };
}
