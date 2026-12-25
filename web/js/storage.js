// Local-only storage helpers (settings and best score per table per mode).
// Nothing else stored, nothing sent. Safe when localStorage is unavailable.

import { detectLanguage, LANGS } from './i18n.js';

const KEY_SETTINGS = 'pinball_ww_settings_v1';
const KEY_BEST = 'pinball_ww_best_v1';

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

export function loadSettings() {
  const saved = readJson(KEY_SETTINGS, {});
  const lang = LANGS.includes(saved.lang) ? saved.lang : detectLanguage();
  const mode = saved.mode === 'classic' ? 'classic' : 'calm';
  const sound = typeof saved.sound === 'boolean' ? saved.sound : true;
  return { lang, mode, sound };
}

export function saveSettings(settings) {
  writeJson(KEY_SETTINGS, {
    lang: LANGS.includes(settings.lang) ? settings.lang : 'en',
    mode: settings.mode === 'classic' ? 'classic' : 'calm',
    sound: !!settings.sound,
  });
}

export function loadBestScores() {
  return readJson(KEY_BEST, {});
}

export function getBestScore(tableId, mode) {
  const all = loadBestScores();
  const tbl = all[tableId];
  if (!tbl || typeof tbl !== 'object') return 0;
  const val = Number(tbl[mode]);
  return Number.isFinite(val) && val > 0 ? Math.floor(val) : 0;
}

/** Save score if it beats the stored best for (tableId, mode). Returns { best, isNew }. */
export function recordBestScore(tableId, mode, score) {
  const clean = Math.max(0, Math.floor(score || 0));
  const all = loadBestScores();
  const prev = getBestScore(tableId, mode);
  if (clean > prev) {
    if (!all[tableId] || typeof all[tableId] !== 'object') all[tableId] = {};
    all[tableId][mode] = clean;
    writeJson(KEY_BEST, all);
    return { best: clean, isNew: true };
  }
  return { best: prev, isNew: false };
}
