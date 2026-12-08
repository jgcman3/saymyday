// Preserve internal punctuation: 1.5 must never equal 15, and can't must not equal cant.
export function speechKey(text: string): string {
  return text.normalize('NFC').toLowerCase().replace(/[’‘]/g, "'").trim().replace(/[.!?。！？]+$/u, '').trim().replace(/\s+/gu, ' ');
}
export function confidentSpeech(logprobs: unknown): boolean {
  if (!Array.isArray(logprobs) || !logprobs.length) return false;
  return logprobs.every(item => typeof item?.logprob === 'number' && Number.isFinite(item.logprob) && item.logprob >= -1.5);
}
