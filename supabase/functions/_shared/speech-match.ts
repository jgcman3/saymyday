import type { TargetLanguage } from '../../../packages/contracts/index.ts';

// Preserve internal punctuation: 1.5 must never equal 15, and can't must not equal cant.
export function speechKey(text: string): string {
  return text.normalize('NFC').toLowerCase().replace(/[’‘]/g, "'").trim().replace(/[.!?。！？]+$/u, '').trim().replace(/\s+/gu, ' ');
}
export function confidentSpeech(logprobs: unknown): boolean {
  if (!Array.isArray(logprobs) || !logprobs.length) return false;
  let end = logprobs.length;
  // The transcriber supplies terminal punctuation separately from the spoken words.
  while (end > 0 && typeof logprobs[end - 1]?.token === 'string' && /^[\s.!?。！？…]+$/u.test(logprobs[end - 1].token)) end--;
  return end > 0 && logprobs.slice(0, end).every(item =>
    typeof item?.logprob === 'number' && Number.isFinite(item.logprob) && item.logprob >= -1.5);
}

const targetScripts: Record<TargetLanguage, RegExp> = {
  en: /\p{Script=Latin}/u,
  ja: /[\p{Script_Extensions=Hiragana}\p{Script_Extensions=Katakana}]/u,
  ko: /\p{Script=Hangul}/u,
};
const sharedScripts = /[\p{Script=Latin}\p{Script=Han}]/u;

export function speechScript(text: string, target: TargetLanguage): 'target' | 'other' | 'ambiguous' {
  const letters = text.match(/\p{Letter}/gu) ?? [];
  const expectedScript = targetScripts[target];
  if (letters.some(letter => expectedScript.test(letter))) {
    return letters.every(letter => expectedScript.test(letter) || (target !== 'en' && sharedScripts.test(letter))) ? 'target' : 'ambiguous';
  }
  // Numbers, shared Han characters, and Latin loanwords in Japanese or Korean need a judgment.
  if (!letters.length || (target !== 'en' && sharedScripts.test(text))) return 'ambiguous';
  return 'other';
}
