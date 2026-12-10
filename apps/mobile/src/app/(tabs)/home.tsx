import { useCallback, useRef, useState } from 'react';
import { AppState, Pressable } from 'react-native';
import type { TodayLearningProgress } from '../../../../../packages/contracts';
import { GoalLevelPin } from '../../components/achievement-ornaments';
import { DailyLearning } from '../../components/daily-learning';
import { Icon } from '../../components/icon';
import { StudySummary } from '../../components/study-summary';
import { Redirect, router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { PracticeCard } from '../../components/practice-card';
import { ReviewComplete } from '../../components/review-complete';
import { useApp } from '../../lib/state';
import { useReviewCompletion, useReviewSession } from '../../lib/review-session';
import { supabase } from '../../lib/supabase';
import { Button, Label, Screen, styles, usePalette } from '../../components/ui';
import { goalProgress, streakProgress, streakTitleProgress } from '../../../../../packages/domain/progress';
import { classifyCards, practiceQueue, todayReplayQueue } from '../../../../../packages/domain/practice';

export default function Home() {
  const { profile, today } = useApp();
  if (!profile) return <Redirect href="/" />;
  return <HomeDay key={`${profile.id}:${profile.target_language}:${profile.timezone}`}
    today={today} />;
}

type Learning = TodayLearningProgress | 'unavailable' | undefined;

function HomeDay({ today }: { today: string }) {
  const { cards, reviewAfterRegistration, setReviewAfterRegistration } = useApp();
  const savedCard = cards.find(card => card.id === reviewAfterRegistration);
  const registeredToday = savedCard?.created_day === today ? savedCard.id : undefined;
  const [registration, setRegistration] = useState(() => registeredToday ? { cardId: registeredToday, day: today } : null);
  const [learning, setLearning] = useState<Learning>();
  const latestRequest = useRef(0);

  const refreshLearning = useCallback(async () => {
    const request = ++latestRequest.current;
    try {
      const { data, error } = await supabase.rpc('today_learning_status').maybeSingle<TodayLearningProgress>();
      if (request === latestRequest.current) setLearning(error || !data ? 'unavailable' : data.day === today ? data : undefined);
    } catch {
      if (request === latestRequest.current) setLearning('unavailable');
    }
  }, [today]);

  useFocusEffect(useCallback(() => {
    void refreshLearning();
    const subscription = AppState.addEventListener('change', state => {
      if (state === 'active') void refreshLearning();
    });
    return () => { latestRequest.current++; subscription.remove(); };
  }, [refreshLearning]));

  useFocusEffect(useCallback(() => {
    if (!savedCard) return;
    if (registeredToday) setRegistration(current => current?.cardId === registeredToday ? current : { cardId: registeredToday, day: today });
    setReviewAfterRegistration(current => current === savedCard.id ? null : current);
  }, [registeredToday, savedCard, setReviewAfterRegistration, today]));

  const progress = learning === 'unavailable' || learning?.day === today ? learning : undefined;
  const registrationId = registration?.day === today ? registration.cardId : null;
  return <HomeReview key={registrationId ?? today} today={today} includePracticed={registrationId !== null}
    learning={progress} refreshLearning={refreshLearning} />;
}

function HomeReview({ today, includePracticed, learning, refreshLearning }: {
  today: string; includePracticed: boolean; learning: Learning; refreshLearning(): Promise<void>;
}) {
  const { cards, events, daily, peak, error } = useApp();
  const { resumeReview } = useLocalSearchParams<{ resumeReview?: string }>();
  const c = usePalette();
  const [learningExpanded, setLearningExpanded] = useState(false);
  const items = classifyCards(cards, events, today);
  const ordered = practiceQueue(items, 'due');
  // Preserve the current card across refreshes and tab changes; include newly added cards.
  const available = new Set(cards.map(card => card.id));
  const replayQueue = () => todayReplayQueue(items);
  const session = useReviewSession(() => includePracticed || !ordered.length ? replayQueue() : ordered, available, { additions: ordered, replayQueue });
  const ordinal = useReviewCompletion(session.completedSessionId, true, refreshLearning);
  const homeReviewed = Boolean(session.completedSessionId || (learning && learning !== 'unavailable' && learning.home_reviewed));
  const { currentCard: id, restart } = session;
  const canReplay = !id && replayQueue().length > 0;
  useFocusEffect(useCallback(() => {
    if (resumeReview !== '1') return;
    router.setParams({ resumeReview: undefined });
    if (canReplay) restart();
  }, [canReplay, restart, resumeReview]));
  const streak = streakProgress(daily.map(day => day.day), today);
  const { currentTitle } = streakTitleProgress(streak.longest);
  const { currentLevel, levels } = goalProgress(items.filter(item => item.study.remembered).length, peak);
  const earnedLevel = levels[currentLevel - 1];
  const header = <>
    <StudySummary streak={streak.current} practicedToday={streak.practicedToday} streakTitle={currentTitle} onStreakPress={() => router.push('/streak-map')} trailing={
      <Pressable accessibilityRole="button"
        accessibilityLabel={`목표 지도, 레벨 ${earnedLevel.number} ${earnedLevel.title} 획득`}
        onPress={() => router.push('/goals')}
        style={({ pressed }) => ({ minHeight: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end',
          flexShrink: 1, minWidth: 0, gap: 6, opacity: pressed ? 0.65 : 1 })}>
        <GoalLevelPin level={earnedLevel} />
        <Label numberOfLines={2} style={{ minWidth: 0, flexShrink: 1, fontSize: 14, lineHeight: 19, fontWeight: '600' }}>{earnedLevel.title}</Label>
        <Icon name="chevron" size={13} color={c.muted} />
      </Pressable>
    } />
    <DailyLearning progress={learning} homeReviewed={homeReviewed}
      expanded={learningExpanded} onToggle={() => setLearningExpanded(expanded => !expanded)} />
  </>;
  if (!cards.length) return <Screen>
    {header}
    <Label style={styles.title}>늘 쓰는 말부터,{"\n"}새로운 언어로.</Label>
    <Label style={styles.subtitle}>첫 문장을 담고 연습을 시작해 보세요.</Label>
    <Button icon="plus" title="첫 문장 추가하기" onPress={() => router.push('/create')} />
    {!!error && <Label accessibilityRole="alert">{error}</Label>}
  </Screen>;
  if (!id) return <Screen>{header}
    {session.sentences ? <ReviewComplete title="오늘의 문장을 마쳤어요." ordinal={ordinal} sentences={session.sentences}
      successes={session.successes} failures={session.failures} onPrevious={session.previousCard}
      onRestart={canReplay ? restart : undefined} onCards={() => router.navigate('/cards')} />
      : <Label style={styles.subtitle}>오늘 복습할 문장이 없어요.</Label>}
  </Screen>;
  return <PracticeCard key={session.cardKey} id={id} mode="review" title="오늘의 문장" header={header} position={session.cardPosition}
    onPrevious={session.previousCard} onComplete={session.assess} />;
}
