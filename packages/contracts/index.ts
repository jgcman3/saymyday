export const sourceLanguages = ['ko', 'ja', 'en', 'ar'] as const;
export const targetLanguages = ['ko', 'ja', 'en'] as const;
export type SourceLanguage = typeof sourceLanguages[number];
export type TargetLanguage = typeof targetLanguages[number];
export type Profile = { id: string; source_language: SourceLanguage; target_language: TargetLanguage; timezone: string };
export type Card = { id: string; source: string; answer: string; target_language: TargetLanguage; created_day: string; created_at: string; review_restart_day?: string | null };
export type Preview = { token: string; source: string; answer: string; alternatives?: string[]; note: string; expiresAt: string };
export type SpeechReview =
  | { result: 'success' | 'failure'; transcript: string }
  | { result: 'retry'; reason?: 'unclear_audio' | 'unavailable' | 'wrong_language' };
export type StoredStudyEvent = { id: string; card_id: string; day: string; success: boolean; exposed: boolean; created_at: string; spoken?: boolean };
export type TodayLearningProgress = { day: string; registered: number; home_reviewed: boolean };
export type RegistrationQuota = {
  day: string;
  daily_limit: number;
  registered: number;
  tiers: { streak_days: number; daily_limit: number }[];
};
export function normalizeExpression(value: unknown): string {
  if (typeof value !== 'string') throw new Error('invalid_expression');
  const text = value.normalize('NFC').trim().replace(/\s+/g, ' ');
  if (!text || text.length > 500) throw new Error('invalid_expression');
  return text;
}
