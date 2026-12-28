// Parental gate before buying, restoring or entering a code (pure, no DOM). Ported from Bazibo's
// web/js/parental-gate.js (same maker): Google's Families policy and Apple's Kids category both ask
// for one. The sum is written out in words ("zeven keer acht", "seven times eight"), so a child who
// cannot read yet cannot even see what is asked, and the answer is typed, so tapping around never
// gets through. A wrong answer brings a new question; after MAX_TRIES wrong answers the gate closes.

export const MAX_TRIES = 3;

const WORDS = {
  nl: ['nul', 'een', 'twee', 'drie', 'vier', 'vijf', 'zes', 'zeven', 'acht', 'negen', 'tien', 'elf', 'twaalf'],
  en: ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'],
};
const ASK = {
  nl: (a, b) => `Hoeveel is ${a} keer ${b}?`,
  en: (a, b) => `What is ${a} times ${b}?`,
};

/** A random number in [0, 1), from the crypto source when there is one. */
export function secureRandom() {
  const c = globalThis.crypto;
  if (c?.getRandomValues) return c.getRandomValues(new Uint32Array(1))[0] / 2 ** 32;
  return Math.random();
}

/** a x b with a in 6..12 and b in 3..9: answers 18..108, never a one-digit guess. */
export function makeQuestion(rand = secureRandom, lang = 'en') {
  const a = 6 + Math.floor(rand() * 7);
  const b = 3 + Math.floor(rand() * 7);
  const l = WORDS[lang] ? lang : 'en';
  return { a, b, text: ASK[l](WORDS[l][a], WORDS[l][b]), answer: a * b };
}

/** Is the typed answer right? Digits only, spaces ignored. */
export function checkAnswer(question, typed) {
  const clean = String(typed ?? '').replace(/\s+/g, '');
  return /^\d{1,4}$/.test(clean) && Number(clean) === question.answer;
}
