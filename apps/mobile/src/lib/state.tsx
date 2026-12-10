import { createContext, useCallback, useContext, useEffect, useRef, useState, type Dispatch, type PropsWithChildren, type SetStateAction } from 'react';
import { AppState } from 'react-native';
import type { Session } from '@supabase/supabase-js';
import type { Card, Profile, StoredStudyEvent, TargetLanguage } from '../../../../packages/contracts';
import { localDay } from '../../../../packages/domain';
import { goalProgress, streakProgress, streakTitleProgress, type GoalLevel, type StreakTitle } from '../../../../packages/domain/progress';
import { configured, supabase } from './supabase';

type DailyProgress = { day: string };
export type EntryAchievements = {
  id: number;
  userId: string;
  language: TargetLanguage;
  level: GoalLevel;
  title?: StreakTitle;
};
type State = {
  session: Session | null; ready: boolean; profile: Profile | null; cards: Card[]; events: StoredStudyEvent[];
  error: string; daily: DailyProgress[]; peak: number; today: string; refresh(): Promise<void>;
  entryAchievements: EntryAchievements | null;
  reviewAfterRegistration: string | null; setReviewAfterRegistration: Dispatch<SetStateAction<string | null>>;
};
const Context = createContext<State | null>(null);
export function StateProvider({ children }: PropsWithChildren) {
  const [session, setSession] = useState<Session | null>(null);
  const [ready, setReady] = useState(!configured);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [cards, setCards] = useState<Card[]>([]);
  const [events, setEvents] = useState<StoredStudyEvent[]>([]);
  const [error, setError] = useState('');
  const [daily, setDaily] = useState<DailyProgress[]>([]);
  const [peak, setPeak] = useState(0);
  const [entryAchievements, setEntryAchievements] = useState<EntryAchievements | null>(null);
  const [reviewAfterRegistration, setReviewAfterRegistration] = useState<string | null>(null);
  const [now, setNow] = useState(() => new Date());
  const timezone = profile?.timezone;
  const today = localDay(now, timezone ?? 'UTC');
  const identity = useRef<string | undefined>(undefined);
  const refreshSequence = useRef(0);
  const entryPending = useRef(true);
  const wasBackgrounded = useRef(false);
  const refresh = useCallback(async () => {
    const owner = session?.user.id;
    if (!owner) return;
    const sequence = ++refreshSequence.current;
    const current = () => owner === identity.current && sequence === refreshSequence.current;
    const result = await supabase.from('profiles').select('*').eq('id', owner).maybeSingle();
    if (result.error) throw result.error;
    if (!current()) return;
    if (!result.data) { setProfile(null); setReady(true); return; }
    const allCards: Card[] = [];
    const allEvents: StoredStudyEvent[] = [];
    for (let offset = 0; ; offset += 1000) {
      const page = await supabase.from('card_variants').select('id,answer,target_language,created_day,created_at,review_restart_day,phrases!inner(source)').eq('target_language', result.data.target_language).order('created_at', { ascending: false }).order('id').range(offset, offset + 999);
      if (page.error) throw page.error;
      for (const row of page.data) allCards.push({ ...row, source: (row.phrases as unknown as { source: string }).source });
      if (page.data.length < 1000) break;
    }
    for (let offset = 0; ; offset += 1000) {
      const page = await supabase.from('study_events').select('*').order('created_at').order('id').range(offset, offset + 999);
      if (page.error) throw page.error;
      allEvents.push(...page.data);
      if (page.data.length < 1000) break;
    }
    const allDays: DailyProgress[] = [];
    for (let offset = 0; ; offset += 1000) {
      const page = await supabase.from('daily_progress').select('day').order('day').range(offset, offset + 999);
      if (page.error) throw page.error;
      allDays.push(...page.data);
      if (page.data.length < 1000) break;
    }
    const milestones = await supabase.rpc('settle_card_reviews');
    if (milestones.error) throw milestones.error;
    if (!current()) return;
    const observedAt = new Date();
    const rememberedPeak = milestones.data ?? 0;
    if (entryPending.current) {
      entryPending.current = false;
      const date = localDay(observedAt, result.data.timezone);
      const { longest } = streakProgress(allDays.map(day => day.day), date);
      const { currentTitle } = streakTitleProgress(longest);
      const { currentLevel, levels } = goalProgress(0, rememberedPeak);
      setEntryAchievements({ id: sequence, userId: owner, language: result.data.target_language,
        level: levels[currentLevel - 1], title: currentTitle });
    }
    setDaily(allDays); setPeak(rememberedPeak); setNow(observedAt);
    setProfile(result.data); setCards(allCards); setEvents(allEvents); setError(''); setReady(true);
  }, [session?.user.id]);
  useEffect(() => {
    if (!configured) return;
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, next) => {
      if (identity.current !== next?.user.id) {
        refreshSequence.current++; setProfile(null); setCards([]); setEvents([]); setDaily([]); setPeak(0); setError(''); setReady(false);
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
    // Fetching external data after authentication is an effect; refresh commits only after network awaits.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (session) void refresh().catch(() => {
      if (identity.current !== session.user.id) return;
      setError('데이터를 불러오지 못했어요. 다시 시도해 주세요.'); setReady(true);
    });
  }, [session, refresh]);
  useEffect(() => {
    if (!timezone) return;
    const updateDay = (entering = false) => {
      const current = new Date();
      const dayChanged = localDay(current, timezone) !== today;
      if (!dayChanged && !entering) return;
      if (dayChanged) setNow(current);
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
  return <Context.Provider value={{ session, ready, profile, cards, events, daily, peak, today, error, refresh, entryAchievements,
    reviewAfterRegistration, setReviewAfterRegistration }}>{children}</Context.Provider>;
}
export function useApp() { const state = useContext(Context); if (!state) throw new Error('Missing StateProvider'); return state; }
