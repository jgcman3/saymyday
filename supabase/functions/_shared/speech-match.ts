import type { SourceLanguage } from '../../../packages/contracts/index.ts';

// Preserve internal punctuation: 1.5 must never equal 15, and can't must not equal cant.
export function speechKey(text: string): string {
  return text.normalize('NFC').toLowerCase().replace(/[’‘]/g, "'").trim().replace(/[.!?。！？]+$/u, '').trim().replace(/\s+/gu, ' ');
}

const finalStopPairs: Record<string, string> = { b: 'p', p: 'p', d: 't', t: 't', g: 'k', k: 'k', ck: 'k' };

function englishFinalStopKey(word: string): string | undefined {
  if (word === 'not') return;
  const parts = /^([a-z]{2,}?)(ck|[bpdtgk])$/u.exec(word);
  if (parts) return `${parts[1]}:${finalStopPairs[parts[2]]}`;
}

// Offer one possible final-consonant substitution for the meaning comparison.
export function englishPronunciationCandidate(answer: string, transcript: string) {
  const expectedWords = new Set(speechKey(answer).match(/[a-z]+/gu) ?? []);
  const spokenWords = [...transcript.matchAll(/\b[a-z]+\b/giu)];
  const recognized = new Set(spokenWords.map(match => match[0].toLowerCase()));
  const bySound = new Map<string, string | null>();
  for (const word of expectedWords) {
    const key = englishFinalStopKey(word);
    if (key) bySound.set(key, bySound.has(key) ? null : word);
  }
  let candidate: { transcript: string; word: string } | undefined;
  for (const match of spokenWords) {
    const spoken = match[0].toLowerCase();
    if (expectedWords.has(spoken)) continue;
    const key = englishFinalStopKey(spoken);
    if (!key || !bySound.has(key)) continue;
    const word = bySound.get(key);
    if (!word) return undefined;
    if (recognized.has(word)) continue;
    if (candidate) return undefined;
    const start = match.index;
    const replacement = /^[A-Z]/u.test(match[0]) ? word[0].toUpperCase() + word.slice(1) : word;
    candidate = { transcript: transcript.slice(0, start) + replacement + transcript.slice(start + spoken.length), word };
  }
  return candidate;
}

export function confidentSpeech(logprobs: unknown): boolean {
  if (!Array.isArray(logprobs) || !logprobs.length) return false;
  let end = logprobs.length;
  // The transcriber supplies terminal punctuation separately from the spoken words.
  while (end > 0 && typeof logprobs[end - 1]?.token === 'string' && /^[\s.!?。！？…]+$/u.test(logprobs[end - 1].token)) end--;
  return end > 0 && logprobs.slice(0, end).every(item =>
    typeof item?.logprob === 'number' && Number.isFinite(item.logprob) && item.logprob >= -1.5);
}

const languageScripts: Record<SourceLanguage, RegExp> = {
  en: /\p{Script=Latin}/u,
  ja: /[\p{Script_Extensions=Hiragana}\p{Script_Extensions=Katakana}]/u,
  ko: /\p{Script=Hangul}/u,
  ar: /\p{Script=Arabic}/u,
  zh: /\p{Script=Han}/u,
};
const sharedScripts = /[\p{Script=Latin}\p{Script=Han}]/u;

export function speechScript(text: string, target: SourceLanguage): 'target' | 'other' | 'ambiguous' {
  const letters = text.match(/\p{Letter}/gu) ?? [];
  const expectedScript = languageScripts[target];
  if (letters.some(letter => expectedScript.test(letter))) {
    return letters.every(letter => expectedScript.test(letter) || (target !== 'en' && sharedScripts.test(letter))) ? 'target' : 'ambiguous';
  }
  // Numbers, shared Han characters, and Latin loanwords in Japanese or Korean need a judgment.
  if (!letters.length || (target !== 'en' && sharedScripts.test(text))) return 'ambiguous';
  return 'other';
}
