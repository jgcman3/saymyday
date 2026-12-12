import { useCallback, useMemo, useRef, useState, type ReactNode } from 'react';
import { AppState, Pressable, View } from 'react-native';
import type { ActiveFriend, TodayLearningProgress } from '../../../../../packages/contracts';
import { GoalLevelPin } from '../../components/achievement-ornaments';
import { DailyLearning } from '../../components/daily-learning';
import { useHomeGuideAnchors } from '../../components/first-home-guide';
import { HomeFriendCheerSpace, useHomeFriendCheer } from '../../components/home-friend-cheer';
import { Icon } from '../../components/icon';
import { StudySummary } from '../../components/study-summary';
import { Redirect, router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { PracticeCard } from '../../components/practice-card';
import { ReviewComplete } from '../../components/review-complete';
import { useApp } from '../../lib/state';
import { useAppLanguage } from '../../lib/app-language';
import { requestCreationRecording } from '../../lib/creation-input';
import { translateMilestone } from '../../lib/translation';
import { useReviewCompletion, useReviewSession } from '../../lib/review-session';
import { supabase } from '../../lib/supabase';
import { Button, Label, Screen, styles, usePalette } from '../../components/ui';
import { goalProgress, streakProgress, streakTitleProgress } from '../../../../../packages/domain/progress';

export default function Home() {
  const { profile, today } = useApp();
  if (!profile) return <Redirect href="/" />;
  return <HomeDay key={`${profile.id}:${profile.target_language}:${profile.timezone}`} today={today} />;
}

type Learning = TodayLearningProgress | 'unavailable' | undefined;
const friendPageSize = 50;

function HomeDay({ today }: { today: string }) {
  const { cardById, reviewAfterRegistration, setReviewAfterRegistration } = useApp();
  const savedCard = reviewAfterRegistration ? cardById.get(reviewAfterRegistration) : undefined;
  const registeredToday = savedCard?.created_day === today ? savedCard.id : undefined;
  const [registration, setRegistration] = useState(() => registeredToday ? { cardId: registeredToday, day: today } : null);
  const registrationId = registration?.day === today ? registration.cardId : null;
  const reviewKey = registrationId ?? today;
  const [expandedReview, setExpandedReview] = useState<string | null>(null);
  const learningExpanded = expandedReview === reviewKey;
  const [learning, setLearning] = useState<Learning>();
  const [friendActivity, setFriendActivity] = useState<{ day: string; friends: ActiveFriend[] }>();
  const cheerFrame = useHomeFriendCheer(today);
  const latestRequest = useRef(0);
  const latestFriendsRequest = useRef(0);

  const refreshLearning = useCallback(async () => {
    const request = ++latestRequest.current;
    try {
      const { data, error } = await supabase.rpc('today_learning_status').maybeSingle<TodayLearningProgress>();
      if (request === latestRequest.current) setLearning(error || !data ? 'unavailable' : data.day === today ? data : undefined);
    } catch {
      if (request === latestRequest.current) setLearning('unavailable');
    }
  }, [today]);

  const refreshFriends = useCallback(async () => {
    const request = ++latestFriendsRequest.current;
    const friends: ActiveFriend[] = [];
    try {
      for (let offset = 0; ; offset += friendPageSize) {
        const args = learningExpanded ? { p_limit: friendPageSize, p_offset: offset } : undefined;
        const { data, error } = await supabase.rpc('today_active_friends', args);
        if (request !== latestFriendsRequest.current || error || !Array.isArray(data)) return;
        friends.push(...data);
        if (!learningExpanded || data.length < friendPageSize || friends.length >= data[0].active_total) break;
      }
      setFriendActivity({ day: today, friends });
    } catch { /* Keep review available when friend activity cannot be loaded. */ }
  }, [today, learningExpanded]);

  useFocusEffect(useCallback(() => {
    void refreshLearning();
    const subscription = AppState.addEventListener('change', state => { if (state === 'active') void refreshLearning(); });
    return () => { latestRequest.current++; subscription.remove(); };
  }, [refreshLearning]));

  useFocusEffect(useCallback(() => {
    void refreshFriends();
    const subscription = AppState.addEventListener('change', state => {
      if (state === 'active') void refreshFriends();
    });
    const timer = setInterval(() => { if (AppState.currentState === 'active') void refreshFriends(); }, 60_000);
    return () => {
      latestFriendsRequest.current++;
      clearInterval(timer);
      subscription.remove();
    };
  }, [refreshFriends]));

  useFocusEffect(useCallback(() => {
    if (!savedCard) return;
    if (registeredToday) setRegistration(current => current?.cardId === registeredToday ? current : { cardId: registeredToday, day: today });
    setReviewAfterRegistration(current => current === savedCard.id ? null : current);
  }, [registeredToday, savedCard, setReviewAfterRegistration, today]));

  const progress = learning === 'unavailable' || learning?.day === today ? learning : undefined;
  const friends = friendActivity?.day === today ? friendActivity.friends : [];
  return <HomeReview key={reviewKey} today={today} includePracticed={registrationId !== null}
    learning={progress} refreshLearning={refreshLearning} friends={friends} learningExpanded={learningExpanded}
    footer={<HomeFriendCheerSpace frame={cheerFrame} />}
    onToggleLearning={() => setExpandedReview(key => key === reviewKey ? null : reviewKey)} />;
}

function HomeReview({ today, includePracticed, learning, refreshLearning, friends, learningExpanded, footer, onToggleLearning }: {
  today: string; includePracticed: boolean; learning: Learning; refreshLearning(): Promise<void>; friends: ActiveFriend[];
  learningExpanded: boolean; footer: ReactNode; onToggleLearning(): void;
}) {
  const { cardById, catalog, getPracticeQueue, daily, peak, error } = useApp();
  const guide = useHomeGuideAnchors();
  const { language, t } = useAppLanguage();
  const { resumeReview } = useLocalSearchParams<{ resumeReview?: string }>();
  const c = usePalette();
  const dueQueue = () => getPracticeQueue('due');
  const replayQueue = useCallback(() => getPracticeQueue('today-replay'), [getPracticeQueue]);
  const session = useReviewSession(() => {
    if (includePracticed) return replayQueue();
    const due = dueQueue();
    return due.length ? due : replayQueue();
  }, cardById, { additions: dueQueue, replayQueue });
  const ordinal = useReviewCompletion(session.completedSessionId, true, refreshLearning);
  const homeReviewed = Boolean(session.completedSessionId || (learning && learning !== 'unavailable' && learning.home_reviewed));
  const { currentCard: id, restart } = session;
  const canReplay = !id && catalog.canReplay;
  useFocusEffect(useCallback(() => {
    if (resumeReview !== '1') return;
    router.setParams({ resumeReview: undefined });
    if (canReplay) restart();
  }, [canReplay, restart, resumeReview]));
  const streak = useMemo(() => streakProgress(daily.map(day => day.day), today), [daily, today]);
  const { currentTitle } = streakTitleProgress(streak.longest);
  const { currentLevel, levels } = goalProgress(catalog.groups.remembered.length, peak);
  const earnedLevel = levels[currentLevel - 1];
  const levelTitle = translateMilestone(language, earnedLevel.title);
  const header = <>
    <StudySummary streak={streak.current} practicedToday={streak.practicedToday} streakTitle={currentTitle}
      streakRef={guide?.streak} onStreakPress={() => router.push('/streak-map')} trailing={
      <Pressable ref={guide?.goal} accessibilityRole="button"
        accessibilityLabel={t('목표 지도, 레벨 {level} {title} 획득', { level: earnedLevel.number, title: levelTitle })}
        onPress={() => router.push('/goals')}
        style={({ pressed }) => ({ minHeight: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end',
          flexShrink: 1, minWidth: 0, gap: 6, opacity: pressed ? 0.65 : 1 })}>
        <GoalLevelPin level={earnedLevel} />
        <Label numberOfLines={2} style={{ minWidth: 0, flexShrink: 1, fontSize: 14, lineHeight: 19, fontWeight: '600' }}>{levelTitle}</Label>
        <Icon name="chevron" size={13} color={c.muted} />
      </Pressable>
    } />
    <View ref={guide?.learning} collapsable={guide ? false : undefined} onLayout={guide?.onLayoutChange}>
      <DailyLearning progress={learning} homeReviewed={homeReviewed} friends={friends}
        expanded={learningExpanded} onToggle={onToggleLearning} onOpenFriends={() => router.push('/friends')} />
    </View>
  </>;
  if (!cardById.size) return <Screen footer={footer} scroll={guide?.scroll}>
    {header}
    <Label style={styles.title}>{t('늘 쓰는 말부터,\n새로운 언어로.')}</Label>
    <Label style={styles.subtitle}>{t('첫 문장을 담고 연습을 시작해 보세요.')}</Label>
    <Button icon="plus" title={t('첫 문장 추가하기')} onPress={() => {
      requestCreationRecording();
      router.push('/create');
    }} />
    {!!error && <Label accessibilityRole="alert">{t(error)}</Label>}
  </Screen>;
  if (!id) return session.sentences
    ? <ReviewComplete header={header} footer={footer} title={t('오늘의 문장을 마쳤어요.')} ordinal={ordinal} sentences={session.sentences}
      successes={session.successes} failures={session.failures} mistakes={session.mistakes} acceptedAlternatives={session.acceptedAlternatives} onPrevious={session.previousCard}
      onRestart={canReplay ? restart : undefined} onCards={() => router.navigate('/cards')} />
    : <Screen footer={footer} scroll={guide?.scroll}>{header}<Label style={styles.subtitle}>{t('오늘 복습할 문장이 없어요.')}</Label></Screen>;
  return <PracticeCard key={session.cardKey} id={id} mode="review" title={t('오늘의 문장')} header={header} footer={footer} position={session.cardPosition}
    onPrevious={session.previousCard} onComplete={session.assess} />;
}
