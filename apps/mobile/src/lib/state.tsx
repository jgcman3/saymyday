import { createContext, useCallback, useContext, useEffect, useRef, useState, type PropsWithChildren } from 'react';
import type { Session } from '@supabase/supabase-js';
import type { Card, Profile, StoredStudyEvent } from '../../../../packages/contracts';
import { configured, supabase } from './supabase';

type DailyProgress = { day: string; practiced: number; first_success: number };
type State = { session: Session | null; ready: boolean; profile: Profile | null; cards: Card[]; events: StoredStudyEvent[]; error: string; daily: DailyProgress[]; peak: number; refresh(): Promise<void> };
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
  const identity = useRef<string | undefined>(undefined);
  const refreshSequence = useRef(0);
  const refresh = useCallback(async () => {
    const owner = session?.user.id;
    if (!owner) return;
    const sequence = ++refreshSequence.current;
    const current = () => owner === identity.current && sequence === refreshSequence.current;
    const result = await supabase.from('profiles').select('*').eq('id', owner).maybeSingle();
    if (result.error) throw result.error;
    if (!current()) return;
    if (!result.data) { setProfile(null); return; }
    const allCards: Card[] = [];
    const allEvents: StoredStudyEvent[] = [];
    for (let offset = 0; ; offset += 1000) {
      const page = await supabase.from('card_variants').select('id,answer,target_language,created_day,created_at,phrases!inner(source)').eq('target_language', result.data.target_language).order('created_at', { ascending: false }).order('id').range(offset, offset + 999);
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
      const page = await supabase.from('daily_progress').select('day,practiced,first_success').order('day').range(offset, offset + 999);
      if (page.error) throw page.error;
      allDays.push(...page.data);
      if (page.data.length < 1000) break;
    }
    const milestones = await supabase.from('language_progress').select('peak_remembered').eq('target_language', result.data.target_language).maybeSingle();
    if (milestones.error) throw milestones.error;
    if (!current()) return;
    setDaily(allDays); setPeak(milestones.data?.peak_remembered ?? 0);
    setProfile(result.data); setCards(allCards); setEvents(allEvents); setError('');
  }, [session?.user.id]);
  useEffect(() => {
    if (!configured) return;
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, next) => {
      if (identity.current !== next?.user.id) { refreshSequence.current++; setProfile(null); setCards([]); setEvents([]); setDaily([]); setPeak(0); setError(''); }
      identity.current = next?.user.id;
      setSession(next); setReady(true);
    });
    return () => subscription.unsubscribe();
  }, []);
  // Fetching external data after authentication is an effect; refresh commits only after network awaits.
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { if (session) void refresh().catch(() => setError('데이터를 불러오지 못했어요. 다시 시도해 주세요.')); }, [session, refresh]);
  return <Context.Provider value={{ session, ready, profile, cards, events, daily, peak, error, refresh }}>{children}</Context.Provider>;
}
export function useApp() { const state = useContext(Context); if (!state) throw new Error('Missing StateProvider'); return state; }
