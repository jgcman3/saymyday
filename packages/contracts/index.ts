export const sourceLanguages = ['ko', 'ja', 'en', 'ar'] as const;
export const targetLanguages = ['ko', 'ja', 'en'] as const;
export type SourceLanguage = typeof sourceLanguages[number];
export type TargetLanguage = typeof targetLanguages[number];
export type Profile = { id: string; source_language: SourceLanguage; target_language: TargetLanguage; timezone: string; signup_remaining: number; exhausted_day: string | null };
export type Card = { id: string; source: string; answer: string; target_language: TargetLanguage; created_day: string; created_at: string };
export type Preview = { token: string; source: string; answer: string; note: string; expiresAt: string };
export type StoredStudyEvent = { id: string; card_id: string; day: string; success: boolean; exposed: boolean; created_at: string };
export function normalizeExpression(value: unknown): string {
  if (typeof value !== 'string') throw new Error('invalid_expression');
  const text = value.normalize('NFC').trim().replace(/\s+/g, ' ');
  if (!text || text.length > 500) throw new Error('invalid_expression');
  return text;
}
