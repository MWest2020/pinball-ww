// Dutch (nl) and English (en) strings (pure, no DOM).
// Every key exists in both languages (verified by unit tests).

export const LANGS = Object.freeze(['en', 'nl']);

export const STRINGS = Object.freeze({
  en: Object.freeze({
    'app.title': 'Stillwater Pinball',
    'app.subtitle': 'Calm, ad-free pinball for all ages',
    'app.credit': 'Westerweel Works',

    'menu.play': 'Play',
    'menu.mode': 'Mode',
    'menu.mode.calm': 'Calm',
    'menu.mode.classic': 'Classic',
    'menu.mode.calmDesc': 'Endless balls, gentle slope, outlane savers always on, no tilt.',
    'menu.mode.classicDesc': '3 balls, 8 s launch saver, extra ball to earn, gentle nudge & tilt.',
    'menu.settings': 'Settings',
    'menu.howToPlay': 'How to play',
    'menu.best': 'Best',
    'menu.noBest': '—',

    'table.lantern.name': 'Lantern Festival',
    'table.lantern.tagline': 'River lanterns & three-ball multiball',
    'table.lantern.mechanic': 'Lock 3 lanterns in the scoop for Festival Multiball; shoot the Bridge Ramp for a growing jackpot. Drop targets light the lock faster.',

    'table.tide.name': 'Tide Garden',
    'table.tide.tagline': 'Kelp arches, soft bumpers & shifting currents',
    'table.tide.mechanic': 'Complete the 3 top lanes (flippers shift lights) to flip the gentle current. Orbits raise the tide; at High Tide the Kelp Ramp lights for a bonus.',

    'table.atlas.name': 'Star Atlas',
    'table.atlas.tagline': 'Brass observatory, spinner & aiming telescope',
    'table.atlas.mechanic': 'Enter the Telescope scoop and press a flipper to fire along the sweeping arrow. Each orbit draws a constellation line; 5 complete a constellation.',

    'hud.score': 'Score',
    'hud.ball': 'Ball',
    'hud.calm': 'Calm',
    'hud.pause': 'Pause',
    'hud.sound': 'Sound',
    'hud.saver': 'Ball Save',
    'hud.lanterns': 'Lanterns',
    'hud.multiball': 'Multiball',
    'hud.tide': 'Tide',
    'hud.highTide': 'High Tide',
    'hud.stars': 'Stars',
    'hud.aim': 'Press flipper to fire',
    'hud.pullHint': 'Hold right side or Down to launch',

    'pause.title': 'Paused',
    'pause.resume': 'Resume',
    'pause.restart': 'Restart',
    'pause.howToPlay': 'How to play',
    'pause.menu': 'Back to menu',

    'gameover.title': 'Game finished',
    'gameover.score': 'Score',
    'gameover.best': 'Best score',
    'gameover.newBest': 'New best score',
    'gameover.playAgain': 'Play again',
    'gameover.menu': 'Tables',

    'settings.title': 'Settings',
    'settings.sound': 'Sound',
    'settings.soundOn': 'On',
    'settings.soundOff': 'Off',
    'settings.language': 'Language',
    'settings.langEn': 'English',
    'settings.langNl': 'Nederlands',
    'settings.close': 'Done',

    'help.title': 'How to play',
    'help.touchTitle': 'Touch',
    'help.touchBody': 'Hold the left half of the screen for the left flipper, the right half for the right flipper, or both at once. While the ball waits in the shooter lane, hold or pull down on the right side and release to launch. In Classic mode, swipe up with two fingers to nudge.',
    'help.keysTitle': 'Keyboard',
    'help.keysBody': 'Left flipper: Z, Left Shift or Left Arrow. Right flipper: /, Right Shift or Right Arrow. Plunger: Hold Enter or Down Arrow, then release. Nudge (Classic): Space. Pause: Esc or P. Sound: S.',
    'help.tipsTitle': 'Ball control',
    'help.tipsBody': 'Hold a flipper up to cradle and catch the ball. Aim by where the ball meets the flipper: near the base shoots steep across, near the tip shoots wide.',
    'help.close': 'Got it',

    'label.skillShot': 'Skill Shot',
    'label.ballReturns': 'Ball returns',
    'label.ballSaved': 'Ball saved',
    'label.extraBall': 'Extra ball',
    'label.tiltWarning': 'Careful — tilt warning',
    'label.tilt': 'Tilt',
    'label.orbit': 'Orbit',
    'label.riverBonus': 'River bonus',
    'label.kickbackLit': 'Kickback lit',
    'label.kickback': 'Kickback save',
    'label.lanternLit': 'Lantern lit',
    'label.lockReady': 'Lock ready',
    'label.lanternLocked': 'Lantern locked',
    'label.lanternBonus': 'Lantern bonus',
    'label.multiball': 'Festival Multiball',
    'label.jackpot': 'Jackpot',
    'label.bridgeRamp': 'Bridge Ramp',
    'label.currentRight': 'Current flows right',
    'label.currentLeft': 'Current flows left',
    'label.currentSave': 'Current save',
    'label.tidePool': 'Tide Pool',
    'label.tideRising': 'Tide rising',
    'label.highTide': 'High Tide — shoot ramp',
    'label.highTideBonus': 'High Tide Bonus',
    'label.kelpRamp': 'Kelp Ramp',
    'label.coralBonus': 'Coral bonus',
    'label.seaglassBonus': 'Sea-glass bonus',
    'label.telescopeReady': 'Telescope — aim & fire',
    'label.starLine': 'Constellation line',
    'label.constellationDone': 'Constellation complete',
    'label.cometGate': 'Comet gate save',
    'label.orreryRamp': 'Orrery Ramp',
    'label.cometRamp': 'Comet Ramp',
    'label.spinnerBoost': 'Spinner boosted',
    'label.astrolabeBonus': 'Astrolabe bonus',

    'constellation.compass': 'Compass',
    'constellation.hourglass': 'Hourglass',
    'constellation.crown': 'Crown',
  }),

  nl: Object.freeze({
    'app.title': 'Stilwater Flipper',
    'app.subtitle': 'Rustig, reclamevrij flipperen voor alle leeftijden',
    'app.credit': 'Westerweel Works',

    'menu.play': 'Speel',
    'menu.mode': 'Stand',
    'menu.mode.calm': 'Rustig',
    'menu.mode.classic': 'Klassiek',
    'menu.mode.calmDesc': 'Oneindig ballen, zachtere helling, zijbanen altijd veilig, geen tilt.',
    'menu.mode.classicDesc': '3 ballen, 8 s balredder na lancering, extra bal te verdienen, zacht tikje & tilt.',
    'menu.settings': 'Instellingen',
    'menu.howToPlay': 'Speluitleg',
    'menu.best': 'Record',
    'menu.noBest': '—',

    'table.lantern.name': 'Lantaarnfeest',
    'table.lantern.tagline': 'Rivierlantaarns & multiball met drie ballen',
    'table.lantern.mechanic': 'Vang 3 lantaarns in de kuil voor Feest-multiball; schiet de Brugramp voor een groeiende jackpot. Valdoelen verlichten het slot sneller.',

    'table.tide.name': 'Getijdentuin',
    'table.tide.tagline': 'Kelpbogen, zachte bumpers & wisselende stroming',
    'table.tide.mechanic': 'Maak de 3 bovenbanen vol (flippers schuiven lampjes op) om de stroming te keren. Lussen laten het tij stijgen; bij Hoogtij licht de Kelpramp op.',

    'table.atlas.name': 'Sterrenatlas',
    'table.atlas.tagline': 'Messing sterrenwacht, spinner & richttelescoop',
    'table.atlas.mechanic': 'Schiet in de Telescoop en druk op een flipper om langs de bewegende pijl te vuren. Elke lus tekent een sterrenlijn; 5 voltooien een sterrenbeeld.',

    'hud.score': 'Score',
    'hud.ball': 'Bal',
    'hud.calm': 'Rustig',
    'hud.pause': 'Pauze',
    'hud.sound': 'Geluid',
    'hud.saver': 'Balredder',
    'hud.lanterns': 'Lantaarns',
    'hud.multiball': 'Multiball',
    'hud.tide': 'Getij',
    'hud.highTide': 'Hoogtij',
    'hud.stars': 'Sterren',
    'hud.aim': 'Druk op flipper om te vuren',
    'hud.pullHint': 'Houd rechts of Omlaag vast om te schieten',

    'pause.title': 'Gepauzeerd',
    'pause.resume': 'Verder spelen',
    'pause.restart': 'Opnieuw',
    'pause.howToPlay': 'Speluitleg',
    'pause.menu': 'Terug naar menu',

    'gameover.title': 'Spel afgelopen',
    'gameover.score': 'Score',
    'gameover.best': 'Beste score',
    'gameover.newBest': 'Nieuw record',
    'gameover.playAgain': 'Nog een keer',
    'gameover.menu': 'Tafels',

    'settings.title': 'Instellingen',
    'settings.sound': 'Geluid',
    'settings.soundOn': 'Aan',
    'settings.soundOff': 'Uit',
    'settings.language': 'Taal',
    'settings.langEn': 'English',
    'settings.langNl': 'Nederlands',
    'settings.close': 'Klaar',

    'help.title': 'Speluitleg',
    'help.touchTitle': 'Aanraken',
    'help.touchBody': 'Houd de linkerhelft vast voor de linkerflipper, de rechterhelft voor de rechterflipper, of allebei tegelijk. Wacht de bal in de schietbaan, houd rechts vast of trek omlaag en laat los. In Klassiek: veeg met twee vingers omhoog voor een zacht tikje.',
    'help.keysTitle': 'Toetsenbord',
    'help.keysBody': 'Linkerflipper: Z, Linker Shift of Pijl links. Rechterflipper: /, Rechter Shift of Pijl rechts. Veer: houd Enter of Pijl omlaag vast en laat los. Tikje (Klassiek): Spatie. Pauze: Esc of P. Geluid: S.',
    'help.tipsTitle': 'Balcontrole',
    'help.tipsBody': 'Houd een flipper omhoog om de bal rustig op te vangen. Richt door het raakpunt te kiezen: dicht bij de basis schiet steil omhoog, bij de punt schiet dwars over het veld.',
    'help.close': 'Begrepen',

    'label.skillShot': 'Precisieschot',
    'label.ballReturns': 'Bal keert terug',
    'label.ballSaved': 'Bal gered',
    'label.extraBall': 'Extra bal',
    'label.tiltWarning': 'Voorzichtig — tilt-waarschuwing',
    'label.tilt': 'Tilt',
    'label.orbit': 'Lus',
    'label.riverBonus': 'Rivierbonus',
    'label.kickbackLit': 'Terugslag actief',
    'label.kickback': 'Terugslag redt',
    'label.lanternLit': 'Lantaarn brandt',
    'label.lockReady': 'Slot klaar',
    'label.lanternLocked': 'Lantaarn gevangen',
    'label.lanternBonus': 'Lantaarnbonus',
    'label.multiball': 'Feest-multiball',
    'label.jackpot': 'Jackpot',
    'label.bridgeRamp': 'Brugramp',
    'label.currentRight': 'Stroming naar rechts',
    'label.currentLeft': 'Stroming naar links',
    'label.currentSave': 'Stroming redt',
    'label.tidePool': 'Getijdenpoel',
    'label.tideRising': 'Tij stijgt',
    'label.highTide': 'Hoogtij — schiet de ramp',
    'label.highTideBonus': 'Hoogtijbonus',
    'label.kelpRamp': 'Kelpramp',
    'label.coralBonus': 'Koraalbonus',
    'label.seaglassBonus': 'Zeeglasbonus',
    'label.telescopeReady': 'Telescoop — richt & vuur',
    'label.starLine': 'Sterrenlijn',
    'label.constellationDone': 'Sterrenbeeld compleet',
    'label.cometGate': 'Komeetpoort redt',
    'label.orreryRamp': 'Planetariumramp',
    'label.cometRamp': 'Komeetramp',
    'label.spinnerBoost': 'Spinner versterkt',
    'label.astrolabeBonus': 'Astrolabiumbonus',

    'constellation.compass': 'Kompas',
    'constellation.hourglass': 'Zandloper',
    'constellation.crown': 'Kroon',
  }),
});

/** Detect preferred language from browser navigator.language ('nl' or 'en'). */
export function detectLanguage(navLang) {
  const raw = (navLang ?? (typeof navigator !== 'undefined' ? navigator.language : 'en')) || 'en';
  return String(raw).toLowerCase().startsWith('nl') ? 'nl' : 'en';
}

/** Look up localized string by key with fallback to English and then the key itself. */
export function t(lang, key) {
  const dict = STRINGS[lang] || STRINGS.en;
  return dict[key] ?? STRINGS.en[key] ?? key;
}

/** Format score with clean locale grouping. */
export function formatScore(score, lang = 'en') {
  const n = Math.max(0, Math.floor(score || 0));
  const sep = lang === 'nl' ? '.' : ',';
  return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, sep);
}
