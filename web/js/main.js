// Application boot, screens, HUD, rAF loop, storage, service worker, and ?test hook.

import { TABLE_LIST } from './tables/index.js';
import { formatEightyLegHud } from './tables/eighty.js';
import {
  createGame,
  stepGame,
  triggerNudge,
  getGameSnapshot,
  findFinaleSummaryForToast,
  formatMiniBoardHud,
} from './game.js';
import { getMissionDef, getMissionHudInfo, formatMissionBadge } from './missions.js';
import { createRenderer } from './render.js';
import { createInput, handleInitialsKey } from './input.js';
import { createAudio } from './audio.js';
import { createHaptics, defaultHapticsEnabled } from './haptics.js';
import { t, formatScore, formatFinaleSummary } from './i18n.js';
import {
  loadSettings,
  saveSettings,
  getBestScore,
  getBestEntry,
  getTopScores,
  recordTopScore,
  qualifiesForTopScore,
  loadLastInitials,
  INITIALS_ALPHABET,
  isValidInitials,
} from './storage.js';

const $ = (id) => document.getElementById(id);

const els = {
  menuScreen: $('menu-screen'),
  gameScreen: $('game-screen'),
  appTitle: $('app-title'),
  appSubtitle: $('app-subtitle'),
  appCredit: $('app-credit'),
  modeLabel: $('mode-label'),
  modeCalmBtn: $('mode-calm'),
  modeClassicBtn: $('mode-classic'),
  modeDesc: $('mode-desc'),
  tableGrid: $('table-grid'),
  btnHelp: $('btn-help'),
  btnSettings: $('btn-settings'),

  playArea: $('play-area'),
  canvas: $('table-canvas'),
  storyToast: $('story-toast'),
  storyToastTitle: $('story-toast-title'),
  storyToastText: $('story-toast-text'),
  hudScoreLabel: $('hud-score-label'),
  hudScore: $('hud-score'),
  hudBall: $('hud-ball'),
  hudMissionTitle: $('hud-mission-title'),
  hudMissionGoal: $('hud-mission-goal'),
  hudMissionBadge: $('hud-mission-badge'),
  btnPause: $('btn-pause'),

  modalBackdrop: $('modal-backdrop'),
  pauseModal: $('pause-modal'),
  pauseTitle: $('pause-title'),
  pauseStory: $('pause-story'),
  btnResume: $('btn-resume'),
  btnRestart: $('btn-restart'),
  btnPauseSound: $('btn-pause-sound'),
  btnPauseHelp: $('btn-pause-help'),
  btnPauseMenu: $('btn-pause-menu'),

  gameoverModal: $('gameover-modal'),
  gameoverTitle: $('gameover-title'),
  gameoverScoreLabel: $('gameover-score-label'),
  gameoverScore: $('gameover-score'),
  gameoverBestLabel: $('gameover-best-label'),
  gameoverBest: $('gameover-best'),
  gameoverNewBest: $('gameover-new-best'),
  initialsBox: $('initials-box'),
  initialsLabel: $('initials-label'),
  initialsPicker: $('initials-picker'),
  btnSaveInitials: $('btn-save-initials'),
  gameoverTopTitle: $('gameover-top-title'),
  gameoverTopList: $('gameover-top-list'),
  btnPlayAgain: $('btn-play-again'),
  btnGameoverMenu: $('btn-gameover-menu'),

  settingsModal: $('settings-modal'),
  settingsTitle: $('settings-title'),
  settingsSoundLabel: $('settings-sound-label'),
  btnSoundOn: $('btn-sound-on'),
  btnSoundOff: $('btn-sound-off'),
  settingsVibrationRow: $('settings-vibration-row'),
  settingsVibrationLabel: $('settings-vibration-label'),
  btnVibrationOn: $('btn-vibration-on'),
  btnVibrationOff: $('btn-vibration-off'),
  settingsLangLabel: $('settings-lang-label'),
  btnLangEn: $('btn-lang-en'),
  btnLangNl: $('btn-lang-nl'),
  btnSettingsClose: $('btn-settings-close'),

  helpModal: $('help-modal'),
  helpTitle: $('help-title'),
  helpTouchTitle: $('help-touch-title'),
  helpTouchBody: $('help-touch-body'),
  helpKeysTitle: $('help-keys-title'),
  helpKeysBody: $('help-keys-body'),
  helpTipsTitle: $('help-tips-title'),
  helpTipsBody: $('help-tips-body'),
  helpTablesList: $('help-tables-list'),
  btnHelpClose: $('btn-help-close'),
};

const settings = loadSettings({ vibration: defaultHapticsEnabled() });
const audio = createAudio(settings.sound);
const haptics = createHaptics({ enabled: settings.vibration });
const renderer = createRenderer(els.canvas);

let screen = 'menu'; // 'menu' | 'game'
let activeModal = null; // null | 'pause' | 'gameover' | 'settings' | 'help'
let modalReturnTo = null; // e.g., 'pause' if help opened from pause
let paused = false;
let game = null;
let lastHudScore = -1;
let lastHudBallText = '';
let lastHudTitleText = '';
let lastHudGoalText = '';
let lastHudBadgeText = '';
let calmBestSaved = 0;
let calmSessionId = '';
let storyToastTimer = null;
let storyFadeTimer = null;

// Game-over initials picker state (Classic top-5 entry)
let pendingInitialsSave = false;
let initialsChars = ['A', 'A', 'A'];
let initialsSlot = 0;
let lastSavedRank = -1;

// Fixed-size ring buffer for ?test stats() (zero per-frame shift() churn)
const FRAME_CAP = 300;
const frameRing = new Float64Array(FRAME_CAP);
let frameRingWrite = 0;
let frameRingCount = 0;

// Respect prefers-reduced-motion
const motionQuery =
  typeof window !== 'undefined' && window.matchMedia
    ? window.matchMedia('(prefers-reduced-motion: reduce)')
    : null;
function syncReducedMotion() {
  const reduced = motionQuery ? motionQuery.matches : false;
  renderer.setReducedMotion(reduced);
  haptics.setReducedMotion(reduced);
  if (game) game.reducedMotion = reduced;
}
syncReducedMotion();
if (motionQuery && motionQuery.addEventListener) {
  motionQuery.addEventListener('change', syncReducedMotion);
}

const input = createInput(els.playArea, {
  isModalOpen: () => activeModal !== null,
  getActiveModal: () => activeModal,
  onDismissModal: () => closeModal(),
  isGameActive: () => screen === 'game' && !paused && !activeModal && game && game.phase !== 'gameover',
  isPlungerReady: () => !!(game && game.phase === 'ready'),
  onUserGesture: () => audio.unlock(),
  onNudge: (dx) => {
    if (game) triggerNudge(game, dx);
  },
  onCancelPlunger: () => {
    if (game && game.phase === 'ready') {
      game.pulling = false;
      game.pull = 0;
      game.pullTime = 0;
      game.pullExplicit = false;
    }
  },
  onPauseToggle: () => {
    if (activeModal) return;
    if (screen === 'game' && game && game.phase !== 'gameover') {
      openModal('pause');
    }
  },
  onAutoPause: () => {
    if (screen === 'game' && game && game.phase !== 'gameover' && !activeModal) {
      openModal('pause');
    }
  },
  onSoundToggle: () => {
    if (activeModal) return;
    settings.sound = !settings.sound;
    audio.setEnabled(settings.sound);
    saveSettings(settings);
    syncSettingsUI();
  },
});

function syncSettingsUI() {
  const lang = settings.lang;
  els.btnSoundOn.classList.toggle('is-active', settings.sound);
  els.btnSoundOff.classList.toggle('is-active', !settings.sound);
  if (els.settingsVibrationRow) {
    const supported = haptics.isSupported();
    els.settingsVibrationRow.classList.toggle('is-hidden', !supported);
    els.btnVibrationOn.classList.toggle('is-active', settings.vibration);
    els.btnVibrationOff.classList.toggle('is-active', !settings.vibration);
  }
  els.btnLangEn.classList.toggle('is-active', lang === 'en');
  els.btnLangNl.classList.toggle('is-active', lang === 'nl');
  els.btnPauseSound.textContent = `${t(lang, 'settings.sound')}: ${t(
    lang,
    settings.sound ? 'settings.soundOn' : 'settings.soundOff',
  )}`;
}

const tableCards = new Map();

function initTableCards() {
  if (tableCards.size > 0) return;
  const lang = settings.lang;
  els.tableGrid.innerHTML = '';

  for (const def of TABLE_LIST) {
    const card = document.createElement('button');
    card.type = 'button';
    card.className = `table-card table-card--${def.id}`;
    card.dataset.table = def.id;

    const art = document.createElement('div');
    art.className = 'table-card__art';

    const img = document.createElement('img');
    img.className = 'table-card__img';
    img.alt = t(lang, def.nameKey);
    img.loading = 'eager';
    img.decoding = 'async';
    img.addEventListener('load', () => img.classList.add('is-loaded'));
    img.addEventListener('error', () => img.classList.add('is-missing'));
    img.src = def.coverImg;
    if (img.complete && img.naturalWidth > 0) {
      img.classList.add('is-loaded');
    }
    art.appendChild(img);

    // Subtle decorative emblem visible in fallback state
    const emblem = document.createElement('div');
    emblem.className = `table-card__emblem table-card__emblem--${def.id}`;
    emblem.setAttribute('aria-hidden', 'true');
    art.appendChild(emblem);

    const body = document.createElement('div');
    body.className = 'table-card__body';

    const title = document.createElement('h2');
    title.className = 'table-card__title';

    const tag = document.createElement('p');
    tag.className = 'table-card__tagline';

    const scoresBox = document.createElement('div');
    scoresBox.className = 'table-card__scores';
    const scoresList = document.createElement('ol');
    scoresList.className = 'card-scores';
    scoresBox.appendChild(scoresList);

    const foot = document.createElement('div');
    foot.className = 'table-card__footer';

    const best = document.createElement('span');
    best.className = 'table-card__best';

    const play = document.createElement('span');
    play.className = 'table-card__cta';

    foot.append(best, play);
    body.append(title, tag, scoresBox, foot);
    card.append(art, body);

    card.addEventListener('click', () => {
      audio.unlock();
      startTable(def.id);
    });

    els.tableGrid.appendChild(card);
    tableCards.set(def.id, { def, img, title, tag, scoresList, best, play });
  }
}

function updateTableCards() {
  initTableCards();
  const lang = settings.lang;
  for (const { def, img, title, tag, scoresList, best, play } of tableCards.values()) {
    img.alt = t(lang, def.nameKey);
    if (img.complete && img.naturalWidth > 0) {
      img.classList.add('is-loaded');
    }
    title.textContent = t(lang, def.nameKey);
    tag.textContent = t(lang, def.taglineKey);

    const topList = getTopScores(def.id, settings.mode);
    scoresList.innerHTML = '';
    if (!topList.length) {
      const empty = document.createElement('li');
      empty.className = 'card-scores__empty';
      empty.textContent = t(lang, 'gameover.emptyScores');
      scoresList.appendChild(empty);
    } else {
      topList.forEach((entry, idx) => {
        const li = document.createElement('li');
        li.className = 'card-scores__row';
        const rk = document.createElement('span');
        rk.className = 'card-scores__rank';
        rk.textContent = `${idx + 1}.`;
        const init = document.createElement('span');
        init.className = 'card-scores__init';
        init.textContent = entry.initials;
        const sc = document.createElement('span');
        sc.className = 'card-scores__score';
        sc.textContent = formatScore(entry.score, lang);
        li.append(rk, init, sc);
        scoresList.appendChild(li);
      });
    }

    const bestEntry = getBestEntry(def.id, settings.mode);
    const bestText = bestEntry
      ? `${formatScore(bestEntry.score, lang)}${
          isValidInitials(bestEntry.initials) ? ` (${bestEntry.initials})` : ''
        }`
      : t(lang, 'menu.noBest');
    best.textContent = `${t(lang, 'menu.best')}: ${bestText}`;
    play.textContent = t(lang, 'menu.play');
  }
}

function applyTranslations() {
  const lang = settings.lang;
  document.documentElement.lang = lang;
  document.title = t(lang, 'app.title');

  els.appTitle.textContent = t(lang, 'app.title');
  els.appSubtitle.textContent = t(lang, 'app.subtitle');
  els.appCredit.textContent = t(lang, 'app.credit');

  els.modeLabel.textContent = t(lang, 'menu.mode');
  els.modeCalmBtn.textContent = t(lang, 'menu.mode.calm');
  els.modeClassicBtn.textContent = t(lang, 'menu.mode.classic');
  els.modeCalmBtn.classList.toggle('is-active', settings.mode === 'calm');
  els.modeClassicBtn.classList.toggle('is-active', settings.mode === 'classic');
  els.modeDesc.textContent = t(
    lang,
    settings.mode === 'calm' ? 'menu.mode.calmDesc' : 'menu.mode.classicDesc',
  );

  els.btnHelp.textContent = t(lang, 'menu.howToPlay');
  els.btnSettings.textContent = t(lang, 'menu.settings');

  els.hudScoreLabel.textContent = t(lang, 'hud.score');
  els.btnPause.setAttribute('aria-label', t(lang, 'hud.pause'));
  els.btnPause.textContent = t(lang, 'hud.pause');

  els.pauseTitle.textContent = t(lang, 'pause.title');
  els.btnResume.textContent = t(lang, 'pause.resume');
  els.btnRestart.textContent = t(lang, 'pause.restart');
  els.btnPauseHelp.textContent = t(lang, 'pause.howToPlay');
  els.btnPauseMenu.textContent = t(lang, 'pause.menu');

  els.gameoverTitle.textContent = t(lang, 'gameover.title');
  els.gameoverScoreLabel.textContent = t(lang, 'gameover.score');
  els.gameoverBestLabel.textContent = t(lang, 'gameover.best');
  els.gameoverNewBest.textContent = t(lang, 'gameover.newBest');
  els.initialsLabel.textContent = t(lang, 'gameover.enterInitials');
  els.btnSaveInitials.textContent = t(lang, 'gameover.saveInitials');
  els.gameoverTopTitle.textContent = t(lang, 'gameover.topScores');
  els.btnPlayAgain.textContent = t(lang, 'gameover.playAgain');
  els.btnGameoverMenu.textContent = t(lang, 'gameover.menu');

  els.settingsTitle.textContent = t(lang, 'settings.title');
  els.settingsSoundLabel.textContent = t(lang, 'settings.sound');
  els.btnSoundOn.textContent = t(lang, 'settings.soundOn');
  els.btnSoundOff.textContent = t(lang, 'settings.soundOff');
  els.settingsVibrationLabel.textContent = t(lang, 'settings.vibration');
  els.btnVibrationOn.textContent = t(lang, 'settings.soundOn');
  els.btnVibrationOff.textContent = t(lang, 'settings.soundOff');
  els.settingsLangLabel.textContent = t(lang, 'settings.language');
  els.btnLangEn.textContent = t(lang, 'settings.langEn');
  els.btnLangNl.textContent = t(lang, 'settings.langNl');
  els.btnSettingsClose.textContent = t(lang, 'settings.close');

  els.helpTitle.textContent = t(lang, 'help.title');
  els.helpTouchTitle.textContent = t(lang, 'help.touchTitle');
  els.helpTouchBody.textContent = t(lang, 'help.touchBody');
  els.helpKeysTitle.textContent = t(lang, 'help.keysTitle');
  els.helpKeysBody.textContent = t(lang, 'help.keysBody');
  els.helpTipsTitle.textContent = t(lang, 'help.tipsTitle');
  els.helpTipsBody.textContent = t(lang, 'help.tipsBody');
  els.btnHelpClose.textContent = t(lang, 'help.close');

  els.helpTablesList.innerHTML = '';
  for (const def of TABLE_LIST) {
    const li = document.createElement('li');
    const strong = document.createElement('strong');
    strong.textContent = `${t(lang, def.nameKey)}: `;
    li.append(strong, document.createTextNode(t(lang, def.mechanicKey)));
    els.helpTablesList.appendChild(li);
  }

  syncSettingsUI();
  updateTableCards();
  if (game) {
    const mDef = getMissionDef(game.tableId);
    els.pauseStory.textContent = t(lang, mDef.storyKey);
    els.storyToastTitle.textContent = t(lang, game.tableDef.nameKey);
    els.storyToastText.textContent = t(lang, mDef.storyKey);
  }
  lastHudScore = -1;
  lastHudBallText = '';
  lastHudTitleText = '';
  lastHudGoalText = '';
  lastHudBadgeText = '';
  updateHud();
}

function saveCalmBest() {
  if (game && game.mode === 'calm' && game.score > calmBestSaved) {
    calmBestSaved = game.score;
    recordTopScore(game.tableId, 'calm', game.score, '---', calmSessionId);
  }
}

function renderInitialsPicker() {
  const slots = els.initialsPicker.querySelectorAll('.initials-slot');
  slots.forEach((slotEl, idx) => {
    slotEl.classList.toggle('is-selected', idx === initialsSlot);
    const charBtn = slotEl.querySelector('.initials-char');
    if (charBtn) charBtn.textContent = initialsChars[idx];
  });
}

function stepInitialChar(slotIdx, delta) {
  const cur = INITIALS_ALPHABET.indexOf(initialsChars[slotIdx]);
  const next = ((cur < 0 ? 0 : cur) + delta + INITIALS_ALPHABET.length) % INITIALS_ALPHABET.length;
  initialsChars[slotIdx] = INITIALS_ALPHABET[next];
  initialsSlot = slotIdx;
  renderInitialsPicker();
}

function renderTopScoreList(tableId, mode, highlightRank = -1) {
  const lang = settings.lang;
  const list = getTopScores(tableId, mode);
  els.gameoverTopList.innerHTML = '';
  if (!list.length) {
    const empty = document.createElement('li');
    empty.className = 'leaderboard__empty';
    empty.textContent = t(lang, 'gameover.emptyScores');
    els.gameoverTopList.appendChild(empty);
    return;
  }
  list.forEach((entry, idx) => {
    const li = document.createElement('li');
    li.className = `leaderboard__row${idx === highlightRank ? ' is-current' : ''}`;
    const rk = document.createElement('span');
    rk.className = 'leaderboard__rank';
    rk.textContent = `${idx + 1}.`;
    const init = document.createElement('span');
    init.className = 'leaderboard__init';
    init.textContent = entry.initials;
    const sc = document.createElement('span');
    sc.className = 'leaderboard__score';
    sc.textContent = formatScore(entry.score, lang);
    li.append(rk, init, sc);
    els.gameoverTopList.appendChild(li);
  });
}

function commitClassicInitials() {
  if (!pendingInitialsSave || !game) return;
  pendingInitialsSave = false;
  const initials = initialsChars.join('');
  const res = recordTopScore(game.tableId, 'classic', game.score, initials);
  lastSavedRank = res.rank;
  els.initialsBox.classList.add('is-hidden');
  els.gameoverBest.textContent = formatScore(res.best, settings.lang);
  renderTopScoreList(game.tableId, 'classic', lastSavedRank);
}

function hideStoryToast() {
  if (storyToastTimer) {
    clearTimeout(storyToastTimer);
    storyToastTimer = null;
  }
  if (storyFadeTimer) {
    clearTimeout(storyFadeTimer);
    storyFadeTimer = null;
  }
  els.storyToast.classList.add('is-hidden');
  els.storyToast.classList.remove('is-fading');
}

function showStoryToast(tableDef) {
  hideStoryToast();
  const lang = settings.lang;
  const mDef = getMissionDef(tableDef.id);
  els.storyToastTitle.textContent = t(lang, tableDef.nameKey);
  els.storyToastText.textContent = t(lang, mDef.storyKey);
  els.storyToast.classList.remove('is-hidden', 'is-fading');
  storyFadeTimer = setTimeout(() => {
    els.storyToast.classList.add('is-fading');
  }, 4600);
  storyToastTimer = setTimeout(() => {
    hideStoryToast();
  }, 5100);
}

function showFinaleSummaryToast(ev) {
  hideStoryToast();
  const lang = settings.lang;
  els.storyToastTitle.textContent = t(lang, ev.titleKey || 'hud.finale');
  els.storyToastText.textContent = formatFinaleSummary(lang, ev.jackpots, ev.totalScore, {
    summaryKey: ev.summaryKey,
    summaryKeyOne: ev.summaryKeyOne,
  });
  els.storyToast.classList.remove('is-hidden', 'is-fading');
  storyFadeTimer = setTimeout(() => {
    els.storyToast.classList.add('is-fading');
  }, 4200);
  storyToastTimer = setTimeout(() => {
    hideStoryToast();
  }, 4800);
}

function openModal(name, returnTo = null) {
  if (name === 'pause') {
    saveCalmBest();
    if (game) {
      els.pauseStory.textContent = t(settings.lang, getMissionDef(game.tableId).storyKey);
    }
  }
  activeModal = name;
  modalReturnTo = returnTo;
  paused = screen === 'game';
  input.clearAll();
  haptics.stop();

  els.modalBackdrop.classList.remove('is-hidden');
  els.pauseModal.classList.toggle('is-hidden', name !== 'pause');
  els.gameoverModal.classList.toggle('is-hidden', name !== 'gameover');
  els.settingsModal.classList.toggle('is-hidden', name !== 'settings');
  els.helpModal.classList.toggle('is-hidden', name !== 'help');
}

function closeModal() {
  if (activeModal === 'help' && modalReturnTo === 'pause') {
    openModal('pause');
    return;
  }
  activeModal = null;
  modalReturnTo = null;
  paused = false;
  els.modalBackdrop.classList.add('is-hidden');
  els.pauseModal.classList.add('is-hidden');
  els.gameoverModal.classList.add('is-hidden');
  els.settingsModal.classList.add('is-hidden');
  els.helpModal.classList.add('is-hidden');
}

function showMenu() {
  commitClassicInitials();
  closeModal();
  hideStoryToast();
  saveCalmBest();
  screen = 'menu';
  paused = false;
  game = null;
  els.gameScreen.classList.add('is-hidden');
  els.menuScreen.classList.remove('is-hidden');
  updateTableCards();
}

function resizePlayArea() {
  if (screen !== 'game') return;
  const rect = els.playArea.getBoundingClientRect();
  if (rect.width > 0 && rect.height > 0) {
    renderer.resize(rect.width, rect.height);
  }
}

function startTable(tableId) {
  commitClassicInitials();
  saveCalmBest();
  closeModal();
  screen = 'game';
  paused = false;
  els.menuScreen.classList.add('is-hidden');
  els.gameScreen.classList.remove('is-hidden');
  els.gameScreen.dataset.mode = settings.mode;
  els.gameScreen.dataset.table = tableId;

  audio.setTable(tableId);
  game = createGame(tableId, settings.mode, {
    seed: (Date.now() ^ (Math.random() * 0xffffffff)) >>> 0,
    reducedMotion: motionQuery ? motionQuery.matches : false,
  });
  calmSessionId = `calm-${Date.now()}-${Math.floor(Math.random() * 1e6)}`;
  calmBestSaved = 0;
  renderer.resetVisuals();
  resizePlayArea();
  els.pauseStory.textContent = t(settings.lang, getMissionDef(tableId).storyKey);
  showStoryToast(game.tableDef);
  lastHudScore = -1;
  lastHudBallText = '';
  lastHudTitleText = '';
  lastHudGoalText = '';
  lastHudBadgeText = '';
  updateHud();
}

function showGameOver() {
  hideStoryToast();
  const lang = settings.lang;
  const currentList = getTopScores(game.tableId, game.mode);
  const prevBest = getBestScore(game.tableId, game.mode);
  const isNew = game.score > prevBest && game.score > 0;
  const qualifies = game.mode === 'classic' && qualifiesForTopScore(currentList, game.score);

  els.gameoverScore.textContent = formatScore(game.score, lang);
  els.gameoverBest.textContent = formatScore(Math.max(prevBest, game.score), lang);
  els.gameoverNewBest.classList.toggle('is-hidden', !isNew);

  lastSavedRank = -1;
  if (qualifies) {
    pendingInitialsSave = true;
    initialsChars = loadLastInitials().split('');
    initialsSlot = 0;
    renderInitialsPicker();
    els.initialsBox.classList.remove('is-hidden');
  } else {
    pendingInitialsSave = false;
    els.initialsBox.classList.add('is-hidden');
  }
  renderTopScoreList(game.tableId, game.mode, lastSavedRank);
  openModal('gameover');
}

function updateHud() {
  if (!game) return;
  const lang = settings.lang;

  if (game.score !== lastHudScore) {
    lastHudScore = game.score;
    els.hudScore.textContent = formatScore(game.score, lang);
  }

  const ballText =
    game.mode === 'classic'
      ? `${t(lang, 'hud.ball')} ${game.ballNumber}/${game.totalBalls}`
      : t(lang, 'hud.calm');
  if (ballText !== lastHudBallText) {
    lastHudBallText = ballText;
    els.hudBall.textContent = ballText;
  }

  const miniHud = formatMiniBoardHud(game, lang, t);
  let titleText;
  let goalText;
  let badgeText;
  if (miniHud) {
    titleText = miniHud.titleText;
    goalText = miniHud.goalText;
    badgeText = miniHud.badgeText;
  } else {
    const mh = getMissionHudInfo(game.missions);
    const titleBase = t(lang, mh.titleKey);
    const titleWithCycle = mh.cycle > 1 ? `${titleBase} · ×${(1 + (mh.cycle - 1) * 0.5).toFixed(1)}` : titleBase;
    titleText = titleWithCycle;
    goalText = t(lang, mh.goalKey);
    badgeText = formatMissionBadge(mh);

    // Around the World in 80 Days: while a leg is active (not Finale), show the active leg prominently
    // ("Next: Bombay · steamer · Steamer Orbit · 18 s" in Classic / no seconds in Calm) with ONLY ONE timer in the HUD!
    if (game.tableId === 'eighty' && mh.phase !== 'finale') {
      const legHud = formatEightyLegHud(game, lang, t);
      const progStr = mh.phase === 'active' ? ` (${mh.progress}/${mh.target})` : '';
      titleText = `${titleWithCycle}${progStr} · ${goalText}`;
      goalText = legHud.legText;
      badgeText = legHud.timerSec !== null ? `${legHud.timerSec} s` : '';
    }
  }

  if (titleText !== lastHudTitleText) {
    lastHudTitleText = titleText;
    els.hudMissionTitle.textContent = titleText;
  }
  if (goalText !== lastHudGoalText) {
    lastHudGoalText = goalText;
    els.hudMissionGoal.textContent = goalText;
  }
  if (badgeText !== lastHudBadgeText) {
    lastHudBadgeText = badgeText;
    els.hudMissionBadge.textContent = badgeText;
    els.hudMissionBadge.classList.toggle('is-hidden', !badgeText);
  }
}

// Wire menu & modal buttons
els.modeCalmBtn.addEventListener('click', () => {
  settings.mode = 'calm';
  saveSettings(settings);
  applyTranslations();
});
els.modeClassicBtn.addEventListener('click', () => {
  settings.mode = 'classic';
  saveSettings(settings);
  applyTranslations();
});
els.btnSettings.addEventListener('click', () => openModal('settings'));
els.btnHelp.addEventListener('click', () => openModal('help'));
els.btnPause.addEventListener('click', () => {
  if (screen === 'game' && game && game.phase !== 'gameover') openModal('pause');
});

els.btnResume.addEventListener('click', () => closeModal());
els.btnRestart.addEventListener('click', () => {
  if (game) startTable(game.tableId);
});
els.btnPauseSound.addEventListener('click', () => {
  settings.sound = !settings.sound;
  audio.setEnabled(settings.sound);
  saveSettings(settings);
  syncSettingsUI();
});
els.btnPauseHelp.addEventListener('click', () => openModal('help', 'pause'));
els.btnPauseMenu.addEventListener('click', () => showMenu());

els.btnPlayAgain.addEventListener('click', () => {
  commitClassicInitials();
  if (game) startTable(game.tableId);
});
els.btnGameoverMenu.addEventListener('click', () => showMenu());

// Wire on-screen 3-letter initials picker (touch & keyboard)
els.initialsPicker.addEventListener('click', (e) => {
  const arrow = e.target.closest('.initials-arrow');
  if (arrow) {
    stepInitialChar(Number(arrow.dataset.slot), Number(arrow.dataset.delta));
    return;
  }
  const charBtn = e.target.closest('.initials-char');
  if (charBtn) {
    const idx = Number(charBtn.dataset.slot);
    if (initialsSlot === idx) stepInitialChar(idx, 1);
    else {
      initialsSlot = idx;
      renderInitialsPicker();
    }
  }
});
els.btnSaveInitials.addEventListener('click', () => commitClassicInitials());
window.addEventListener('keydown', (e) => {
  if (activeModal !== 'gameover') return;
  const state = {
    chars: initialsChars,
    slot: initialsSlot,
    open: activeModal === 'gameover',
    pendingSave: pendingInitialsSave,
  };
  const res = handleInitialsKey(state, e.key, INITIALS_ALPHABET);
  if (!res.handled) return;
  e.preventDefault();
  initialsSlot = state.slot;
  if (res.changed) renderInitialsPicker();
  if (res.commit) commitClassicInitials();
});

els.btnSoundOn.addEventListener('click', () => {
  settings.sound = true;
  audio.unlock();
  audio.setEnabled(true);
  saveSettings(settings);
  syncSettingsUI();
});
els.btnSoundOff.addEventListener('click', () => {
  settings.sound = false;
  audio.setEnabled(false);
  saveSettings(settings);
  syncSettingsUI();
});
els.btnVibrationOn.addEventListener('click', () => {
  settings.vibration = true;
  haptics.setEnabled(true);
  saveSettings(settings);
  syncSettingsUI();
});
els.btnVibrationOff.addEventListener('click', () => {
  settings.vibration = false;
  haptics.setEnabled(false);
  saveSettings(settings);
  syncSettingsUI();
});
els.btnLangEn.addEventListener('click', () => {
  settings.lang = 'en';
  saveSettings(settings);
  applyTranslations();
});
els.btnLangNl.addEventListener('click', () => {
  settings.lang = 'nl';
  saveSettings(settings);
  applyTranslations();
});
els.btnSettingsClose.addEventListener('click', () => closeModal());
els.btnHelpClose.addEventListener('click', () => closeModal());

window.addEventListener('resize', resizePlayArea);
window.addEventListener('pagehide', saveCalmBest);
document.addEventListener('visibilitychange', () => {
  if (document.hidden) saveCalmBest();
});
if (typeof ResizeObserver !== 'undefined' && els.playArea) {
  const playAreaObserver = new ResizeObserver(() => resizePlayArea());
  playAreaObserver.observe(els.playArea);
}

// Main animation loop (fixed-step physics inside stepGame, smooth 60 fps canvas draw)
let lastTs = 0;
function tick(ts) {
  frameRing[frameRingWrite] = ts;
  frameRingWrite = (frameRingWrite + 1) % FRAME_CAP;
  if (frameRingCount < FRAME_CAP) frameRingCount++;

  const dt = lastTs ? Math.min(0.05, Math.max(0, (ts - lastTs) / 1000)) : 1 / 60;
  lastTs = ts;

  if (screen === 'game' && game) {
    if (!paused && !activeModal && game.phase !== 'gameover') {
      const inp = input.readInput();
      const events = stepGame(game, inp, dt);
      audio.handleEvents(events);
      haptics.handleEvents(events, {
        paused,
        inMenu: screen !== 'game',
        phase: game.phase,
      });
      renderer.processEvents(events, settings.lang);
      updateHud();

      // Show calm Finale summary toast when Finale mode ends (never alongside Classic game-over modal)
      const finSummary = findFinaleSummaryForToast(game.phase, events);
      if (finSummary) {
        showFinaleSummaryToast(finSummary);
      }

      // Dismiss table-start story toast softly once the player launches
      if (storyToastTimer && events.some((ev) => ev.kind === 'launch')) {
        els.storyToast.classList.add('is-fading');
      }

      // Save calm best score only on drain (plus pause/exit), never per frame
      if (game.mode === 'calm') {
        for (let i = 0; i < events.length; i++) {
          if (events[i].kind === 'drain') {
            saveCalmBest();
            break;
          }
        }
      }

      if (game.phase === 'gameover') {
        showGameOver();
      }
    }
    renderer.render(game, paused ? 0 : dt, settings.lang);
  }

  requestAnimationFrame(tick);
}

// ?test hook: expose window.__pinball = { state(), stats(), enterMini(id) }
const params = new URLSearchParams(window.location.search);
if (params.has('test')) {
  window.__pinball = {
    state() {
      return {
        screen,
        paused,
        activeModal,
        mode: settings.mode,
        lang: settings.lang,
        sound: settings.sound,
        game: game ? getGameSnapshot(game) : null,
      };
    },
    enterMini(id) {
      if (!game) return null;
      const mbs = game.tableDef && game.tableDef.miniBoards;
      const miniId = id || (mbs ? Object.keys(mbs)[0] : null);
      if (!miniId || !game.getMiniBoardDef(miniId)) return null;
      if (game.phase === 'ready' && game.world.balls.length > 0) {
        const b = game.world.balls[0];
        game.world.plungerBall = null;
        game.phase = 'playing';
        b.gate = true;
        b.ridingLaunch = false;
        b.x = 254;
        b.y = 420;
        b.vx = 0;
        b.vy = 0;
      }
      const res = game.enterMiniBoard(miniId);
      if (res) updateHud();
      return res;
    },
    stats() {
      const frames = [];
      const start = frameRingCount < FRAME_CAP ? 0 : frameRingWrite;
      for (let i = 0; i < frameRingCount; i++) {
        frames.push(frameRing[(start + i) % FRAME_CAP]);
      }
      let fps = 0;
      let avgDt = 0;
      if (frames.length >= 2) {
        const span = frames[frames.length - 1] - frames[0];
        avgDt = span / (frames.length - 1);
        fps = avgDt > 0 ? 1000 / avgDt : 0;
      }
      return {
        frames,
        count: frames.length,
        avgDt: Math.round(avgDt * 100) / 100,
        fps: Math.round(fps * 10) / 10,
      };
    },
  };
}

// Register offline-first PWA service worker
if ('serviceWorker' in navigator && !params.has('nosw')) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  });
}

applyTranslations();
requestAnimationFrame(tick);
