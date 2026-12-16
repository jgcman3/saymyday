import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type Dispatch, type PropsWithChildren, type SetStateAction } from 'react';
import { AppState } from 'react-native';
import type { Session } from '@supabase/supabase-js';
import { aiConsentVersion, type Card, type Profile, type StoredStudyEvent, type TargetLanguage } from '../../../../packages/contracts';
import { localDay } from '../../../../packages/domain';
import { indexStudyEvents } from '../../../../packages/domain/practice';
import { goalProgress, streakProgress, streakTitleProgress, type GoalLevel, type StreakTitle } from '../../../../packages/domain/progress';
import { configured, exposeCardAnswer, supabase } from './supabase';
import { createAnswerExposures } from './answer-exposures';
import { clearAnswerAudio } from './answer-audio';
import type { MessageKey } from './translation';
import { pageSize, readPages } from './read-pages';
import { buildStudyCatalog, buildStudyQueue, emptyStudyHistory, insertStudyEvent, type QueueGroup, type StudyHistory } from './study-library';

type DailyProgress = { day: string };
type Library = { cards: Card[]; catalogHistory: StudyHistory; history: StudyHistory };
const emptyHistory: StudyHistory = new Map();
const emptyLibrary: Library = { cards: [], catalogHistory: emptyHistory, history: emptyHistory };

function includeStudyDay(days: DailyProgress[], day: string) {
  return days.some(entry => entry.day === day) ? days : [...days, { day }];
}

export type EntryAchievements = {
  id: number;
  userId: string;
  language: TargetLanguage;
  level: GoalLevel;
  title?: StreakTitle;
};
type State = {
  session: Session | null; ready: boolean; profile: Profile | null; cards: readonly Card[];
  cardById: ReadonlyMap<string, Card>; catalog: ReturnType<typeof buildStudyCatalog>; history: StudyHistory;
  getPracticeQueue(group: QueueGroup): string[];
  setAiConsent(allow: boolean): Promise<void>;
  markAnswerSeen(cardId: string): void;
  recordStudy(cardId: string, attempt: { id: string; success: boolean; spoken: boolean }): Promise<void>;
  error: MessageKey | ''; daily: DailyProgress[]; peak: number; today: string; refresh(): Promise<void>;
  entryAchievements: EntryAchievements | null;
  reviewAfterRegistration: string | null; setReviewAfterRegistration: Dispatch<SetStateAction<string | null>>;
};
const Context = createContext<State | null>(null);
export function StateProvider({ children }: PropsWithChildren) {
  const [session, setSession] = useState<Session | null>(null);
  const [ready, setReady] = useState(!configured);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [library, setLibrary] = useState<Library>(emptyLibrary);
  const [error, setError] = useState<MessageKey | ''>('');
  const [daily, setDaily] = useState<DailyProgress[]>([]);
  const [peak, setPeak] = useState(0);
  const [entryAchievements, setEntryAchievements] = useState<EntryAchievements | null>(null);
  const [reviewAfterRegistration, setReviewAfterRegistration] = useState<string | null>(null);
  const [now, setNow] = useState(() => new Date());
  const owner = session?.user.id;
  const timezone = profile?.timezone;
  const today = useMemo(() => localDay(now, timezone ?? 'UTC'), [now, timezone]);
  const identity = useRef<string | undefined>(undefined);
  const refreshSequence = useRef(0);
  const writesDuringRefresh = useRef<Map<string, StoredStudyEvent> | null>(null);
  const entryPending = useRef(true);
  const wasBackgrounded = useRef(false);
  const { cards, history, catalogHistory } = library;
  const cardById = useMemo(() => new Map(cards.map(card => [card.id, card])), [cards]);
  const catalog = useMemo(() => buildStudyCatalog(cards, catalogHistory, today), [cards, catalogHistory, today]);
  const getPracticeQueue = useCallback((group: QueueGroup) => buildStudyQueue(catalog, group, history), [catalog, history]);

  const setAiConsent = useCallback(async (allow: boolean) => {
    if (!owner || owner !== identity.current) throw new Error('unauthorized');
    const { data, error } = await supabase.rpc('set_ai_consent', { p_version: aiConsentVersion, p_allow: allow }).single<Profile>();
    if (error || !data || data.id !== owner || identity.current !== owner) throw new Error('consent_not_saved');
    if (!allow) clearAnswerAudio(owner);
    setProfile(previous => previous?.id === owner ? { ...previous, ai_consent_version: data.ai_consent_version } : previous);
  }, [owner]);

  const exposures = useMemo(() => createAnswerExposures(async id => {
    if (!owner || localDay(new Date(), timezone ?? 'UTC') !== today) throw new Error('stale_review');
    await exposeCardAnswer(id);
  }), [owner, timezone, today]);

  const recordStudy = useCallback(async (cardId: string, attempt: { id: string; success: boolean; spoken: boolean }) => {
    if (!owner || identity.current !== owner) throw new Error('unauthorized');
    await exposures.beforeStudy(cardId);
    if (identity.current !== owner) throw new Error('unauthorized');
    const result = await supabase.rpc('record_study_event', { p_card: cardId, p_event: attempt.id, p_success: attempt.success, p_spoken: attempt.spoken }).single<StoredStudyEvent>();
    if (result.error) throw result.error;
    if (identity.current !== owner) return;
    const event = result.data;
    const settledDay = event.day < localDay(new Date(), timezone ?? 'UTC');
    writesDuringRefresh.current?.set(event.id, event);
    setLibrary(previous => {
      const existing = previous.history.get(cardId) ?? emptyStudyHistory;
      const updated = insertStudyEvent(existing, event);
      if (existing === updated) return previous;
      const history = new Map(previous.history).set(cardId, updated);
      // A saved attempt changes its review group only after its study day has ended.
      return { ...previous, history, catalogHistory: settledDay ? history : previous.catalogHistory };
    });
    setDaily(days => includeStudyDay(days, event.day));
  }, [owner, timezone, exposures]);

  const refresh = useCallback(async () => {
    if (!owner) return;
    const sequence = ++refreshSequence.current;
    const current = () => owner === identity.current && sequence === refreshSequence.current;
    const writes = new Map<string, StoredStudyEvent>();
    writesDuringRefresh.current = writes;
    try {
      const result = await supabase.from('profiles')
        .select('id,source_language,target_language,timezone,friend_name,friend_invite_code,last_app_entry_day,starter_step,onboarding_welcome_pending,home_guide_pending,account_deletion_requested_at,ai_consent_version')
        .eq('id', owner).maybeSingle();
      if (result.error) throw result.error;
      if (!current()) return;
      if (!result.data) { setProfile(null); setError(''); setReady(true); return; }
      const viewer = result.data;
      if (viewer.account_deletion_requested_at || viewer.ai_consent_version !== aiConsentVersion) clearAnswerAudio(owner);
      if (viewer.account_deletion_requested_at) {
        setProfile(viewer); setLibrary(emptyLibrary); setDaily([]); setPeak(0); setReady(true);
        return;
      }
      if (entryPending.current && viewer.last_app_entry_day !== localDay(new Date(), viewer.timezone)) {
        void supabase.rpc('record_app_entry').then(undefined, () => {});
      }
      const [cardRows, events, days, milestones] = await Promise.all([
        readPages((offset, count) => supabase.from('card_variants')
          .select('id,answer,answer_usage,target_language,created_day,created_at,review_restart_day,phrases!inner(source)', { count })
          .eq('user_id', owner).eq('target_language', viewer.target_language).order('created_at', { ascending: false }).order('id').range(offset, offset + pageSize - 1)),
        readPages((offset, count) => supabase.from('study_events').select('id,card_id,day,success,exposed,created_at,spoken', { count })
          .eq('user_id', owner).order('created_at').order('id').range(offset, offset + pageSize - 1)),
        readPages((offset, count) => supabase.from('daily_progress').select('day', { count })
          .eq('user_id', owner).order('day').range(offset, offset + pageSize - 1)),
        supabase.rpc('settle_card_reviews'),
      ]);
      if (milestones.error) throw milestones.error;
      if (!current()) return;
      const allCards: Card[] = cardRows.map(({ phrases, ...card }) => ({ ...card, source: (phrases as unknown as { source: string }).source }));
      const history: Map<string, readonly StoredStudyEvent[]> = indexStudyEvents<StoredStudyEvent>(events);
      let allDays = days;
      for (const event of writes.values()) {
        const existing = history.get(event.card_id) ?? emptyStudyHistory;
        history.set(event.card_id, insertStudyEvent(existing, event));
        allDays = includeStudyDay(allDays, event.day);
      }
      const observedAt = new Date();
      const rememberedPeak = milestones.data ?? 0;
      if (entryPending.current) {
        entryPending.current = false;
        const date = localDay(observedAt, viewer.timezone);
        const { longest } = streakProgress(allDays.map(day => day.day), date);
        const { currentTitle } = streakTitleProgress(longest);
        const { currentLevel, levels } = goalProgress(0, rememberedPeak);
        setEntryAchievements({ id: sequence, userId: owner, language: viewer.target_language,
          level: levels[currentLevel - 1], title: currentTitle });
      }
      setDaily(allDays); setPeak(rememberedPeak); setNow(observedAt);
      setProfile(viewer); setLibrary({ cards: allCards, history, catalogHistory: history }); setError(''); setReady(true);
    } finally {
      if (writesDuringRefresh.current === writes) writesDuringRefresh.current = null;
    }
  }, [owner]);
  useEffect(() => {
    if (!configured) return;
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, next) => {
      if (identity.current !== next?.user.id) {
        if (identity.current) clearAnswerAudio(identity.current);
        refreshSequence.current++; writesDuringRefresh.current = null;
        setProfile(null); setLibrary(emptyLibrary); setDaily([]); setPeak(0); setError(''); setReady(false);
        entryPending.current = true;
        wasBackgrounded.current = false;
        setEntryAchievements(null);
        setReviewAfterRegistration(null);
      }
      identity.current = next?.user.id;
      setSession(next);
      if (!next) setReady(true);
    });
    return () => subscription.unsubscribe();
  }, []);
  useEffect(() => {
    if (owner) void refresh().catch(() => {
      if (identity.current !== owner) return;
      setError('데이터를 불러오지 못했어요. 다시 시도해 주세요.'); setReady(true);
    });
  }, [owner, refresh]);
  useEffect(() => {
    if (!timezone) return;
    const updateDay = (entering = false) => {
      const current = new Date();
      const dayChanged = localDay(current, timezone) !== today;
      if (!dayChanged && !entering) return;
      if (dayChanged) {
        setLibrary(previous => ({ ...previous, catalogHistory: previous.history }));
        setNow(current);
      }
      void refresh().catch(() => {});
    };
    const clock = setInterval(() => updateDay(), 60_000);
    const subscription = AppState.addEventListener('change', state => {
      if (state === 'background') wasBackgrounded.current = true;
      if (state !== 'active') return;
      const entering = wasBackgrounded.current;
      wasBackgrounded.current = false;
      if (entering) entryPending.current = true;
      updateDay(entering);
    });
    return () => { clearInterval(clock); subscription.remove(); };
  }, [refresh, timezone, today]);
  return <Context.Provider value={{ session, ready, profile, cards, cardById, catalog, history, getPracticeQueue, setAiConsent, markAnswerSeen: exposures.mark, recordStudy, daily, peak, today, error, refresh, entryAchievements,
    reviewAfterRegistration, setReviewAfterRegistration }}>{children}</Context.Provider>;
}
export function useApp() { const state = useContext(Context); if (!state) throw new Error('Missing StateProvider'); return state; }
