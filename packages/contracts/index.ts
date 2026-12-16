export const sourceLanguages = ['ko', 'ja', 'en', 'ar', 'zh'] as const;
export const targetLanguages = ['ko', 'ja', 'en', 'zh'] as const;
export type SourceLanguage = typeof sourceLanguages[number];
export type TargetLanguage = typeof targetLanguages[number];
const signupSources = ['search', 'app_store', 'social', 'friend', 'article', 'other'] as const;
export type SignupSource = typeof signupSources[number];
export const aiConsentVersion = 1;
export type Profile = {
  ai_consent_version?: number | null;
  id: string;
  source_language: SourceLanguage;
  target_language: TargetLanguage;
  timezone: string;
  friend_name: string;
  friend_invite_code?: string | null;
  last_app_entry_day?: string | null;
  starter_step?: number | null;
  onboarding_welcome_pending?: boolean;
  home_guide_pending?: boolean;
  account_deletion_requested_at?: string | null;
};
export type Card = { id: string; source: string; answer: string; answer_usage?: ExpressionUsage | null; target_language: TargetLanguage; created_day: string; created_at: string; review_restart_day?: string | null };
export type ExpressionUsage = { tone: string; description: string };
export type Preview = {
  token: string; source: string; answer: string; alternatives?: string[]; note: string; expiresAt: string;
  /** Guidance in the same order as [answer, ...alternatives]. */
  usage?: ExpressionUsage[];
};
export type SpeechMeaningRetryReason = 'unclear_transcript' | 'unconfirmed_meaning';
export type SpeechFailureReason = 'grammar' | 'usage';
export type SpeechReview =
  | { result: 'success'; transcript: string; acceptedAs?: 'same_meaning' | 'similar_pronunciation'; acceptedWord?: string }
  | { result: 'failure'; transcript: string; explanation?: string; reason?: SpeechFailureReason }
  | { result: 'retry'; reason: SpeechMeaningRetryReason; transcript: string }
  | { result: 'retry'; reason?: 'unclear_audio' | 'unclear_language' | 'unavailable' | 'wrong_language'; transcript?: never };
export type StoredStudyEvent = { id: string; card_id: string; day: string; success: boolean; exposed: boolean; created_at: string; spoken?: boolean };
export type TodayLearningProgress = { day: string; registered: number; home_reviewed: boolean };
export type DailyExpressionOffer = {
  day: string;
  targetLanguage: TargetLanguage;
  expressions: { id: number; source: string; answer: string; usage?: ExpressionUsage | null; status: 'available' | 'saved' | 'removed' }[];
};
export type RegistrationQuota = {
  day: string;
  daily_limit: number;
  registered: number;
  daily_remaining: number;
  signup_remaining: number;
  invite_remaining: number;
  tiers: { streak_days: number; daily_limit: number }[];
};
export type FriendSummary = {
  friend_id: string;
  display_name: string;
  target_language: TargetLanguage;
  longest_streak: number;
  peak_remembered: number;
  studied_today: boolean;
  avatar_url: string | null;
  reacted_today: boolean;
};
export type ActiveFriend = Pick<FriendSummary, 'friend_id' | 'display_name' | 'avatar_url'> & { active_total: number };
export type FriendCheer = Pick<FriendSummary, 'friend_id' | 'display_name' | 'avatar_url'> & { id: string };
export const friendCheer = { label: '힘내요!', emoji: '🧡' } as const;
export function normalizeExpression(value: unknown): string {
  if (typeof value !== 'string') throw new Error('invalid_expression');
  const text = value.normalize('NFC').trim().replace(/\s+/g, ' ');
  if (!text || text.length > 500) throw new Error('invalid_expression');
  return text;
}
