import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AppState, BackHandler, Platform, Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { ActiveFriend, TodayLearningProgress } from '../../../../../packages/contracts';
import { useDailyExpressions } from '../../components/daily-expressions';
import { DailyLearning } from '../../components/daily-learning';
import { useHomeGuideAnchors } from '../../components/first-home-guide';
import { HomeFriendCheerSpace, useHomeFriendCheer } from '../../components/home-friend-cheer';
import { Icon } from '../../components/icon';
import { BrandMark } from '../../components/launch-screen';
import { StudySummary } from '../../components/study-summary';
import { Redirect, router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { PracticeCard } from '../../components/practice-card';
import { ReviewComplete } from '../../components/review-complete';
import { useApp } from '../../lib/state';
import { useAppLanguage } from '../../lib/app-language';
import { requestCreationRecording } from '../../lib/creation-input';
import { hiddenHomeChromeProps, hiddenHomeChromeStyle, useHomeFocusMode } from '../../lib/home-focus-mode';
import { translateMilestone } from '../../lib/translation';
import { useReviewCompletion, useReviewSession } from '../../lib/review-session';
import { todayReviewCounts } from '../../lib/study-library';
import { studyWidgetAvailable, updateStudyWidget } from '../../lib/study-widget';
import { supabase } from '../../lib/supabase';
import { Button, Label, Screen, styles, usePalette } from '../../components/ui';
import { dailyLearningProgress, goalProgress, streakProgress, streakTitleProgress } from '../../../../../packages/domain/progress';

export default function Home() {
  const { profile, today } = useApp();
  if (!profile) return <Redirect href="/" />;
  return <HomeDay key={`${profile.id}:${profile.target_language}:${profile.timezone}`} today={today} />;
}

type Learning = TodayLearningProgress | 'unavailable' | undefined;

function HomeDay({ today }: { today: string }) {
  const { cardById, reviewAfterRegistration, setReviewAfterRegistration } = useApp();
  const { focused } = useHomeFocusMode();
  const savedCard = reviewAfterRegistration ? cardById.get(reviewAfterRegistration) : undefined;
  const registeredToday = savedCard?.created_day === today ? savedCard.id : undefined;
  const [registration, setRegistration] = useState(() => registeredToday ? { cardId: registeredToday, day: today } : null);
  const registrationId = registration?.day === today ? registration.cardId : null;
  const reviewKey = registrationId ?? today;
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
    try {
      const { data, error } = await supabase.rpc('today_active_friends', { p_limit: 2 });
      if (request !== latestFriendsRequest.current || error || !Array.isArray(data)) return;
      setFriendActivity({ day: today, friends: data });
    } catch { /* Keep review available when friend activity cannot be loaded. */ }
  }, [today]);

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
    learning={progress} refreshLearning={refreshLearning} friends={friends}
    footer={<HomeFriendCheerSpace frame={focused ? undefined : cheerFrame} />} />;
}

function HomeReview({ today, includePracticed, learning, refreshLearning, friends, footer }: {
  today: string; includePracticed: boolean; learning: Learning; refreshLearning(): Promise<void>; friends: ActiveFriend[];
  footer: ReactNode;
}) {
  const { cardById, catalog, history, getPracticeQueue, daily, peak, error, profile } = useApp();
  const guide = useHomeGuideAnchors();
  const { focused, setFocused } = useHomeFocusMode();
  const { language, t } = useAppLanguage();
  const { resumeReview } = useLocalSearchParams<{ resumeReview?: string }>();
  const c = usePalette();
  const { top } = useSafeAreaInsets();
  const dueQueue = () => getPracticeQueue('due');
  const replayQueue = useCallback(() => getPracticeQueue('today-replay'), [getPracticeQueue]);
  const session = useReviewSession(() => {
    if (includePracticed) return replayQueue();
    const due = dueQueue();
    return due.length ? due : replayQueue();
  }, cardById, { additions: dueQueue, replayQueue });
  const ordinal = useReviewCompletion(session.completedSessionId, true, refreshLearning);
  const [expanded, setExpanded] = useState<'learning' | 'expressions' | null>(null);
  const expressions = useDailyExpressions(expanded === 'expressions', refreshLearning);
  const review = useMemo(() => todayReviewCounts(catalog, history), [catalog, history]);
  const { currentCard: id, restart } = session;
  const canReplay = !id && catalog.canReplay;
  useLayoutEffect(() => {
    if (!id && focused) setFocused(false);
  }, [focused, id, setFocused]);
  useFocusEffect(useCallback(() => () => {
    setFocused(false);
    setExpanded(null);
  }, [setFocused]));
  useFocusEffect(useCallback(() => {
    if (!focused || Platform.OS !== 'android') return;
    const back = BackHandler.addEventListener('hardwareBackPress', () => {
      setFocused(false);
      return true;
    });
    return () => back.remove();
  }, [focused, setFocused]));
  useFocusEffect(useCallback(() => {
    if (resumeReview !== '1') return;
    router.setParams({ resumeReview: undefined });
    if (canReplay) restart();
  }, [canReplay, restart, resumeReview]));
  const streak = useMemo(() => streakProgress(daily.map(day => day.day), today), [daily, today]);
  const streakDays = streak.current;
  // A resumed queue only contains outstanding cards. Keep its counter on the day's scale.
  const position = session.cardPosition;
  const dayPosition = position && position.total < review.total
    ? { current: review.total - position.total + position.current, total: review.total }
    : position;
  const sceneIndex = (dayPosition?.current ?? 1) - 1;
  const widgetSentence = id ? cardById.get(id)?.source : session.sentences ? t('오늘의 문장을 마쳤어요.') : undefined;
  const timezone = profile?.timezone;
  useEffect(() => {
    if (!studyWidgetAvailable || !timezone) return;
    void updateStudyWidget(streakDays, language, widgetSentence
      ? { sentence: widgetSentence, today, timezone, sceneIndex } : undefined).catch(() => {});
  }, [language, sceneIndex, streakDays, timezone, today, widgetSentence]);
  const { currentTitle } = streakTitleProgress(streak.longest);
  const { currentLevel, levels } = goalProgress(catalog.groups.remembered.length, peak);
  const earnedLevel = levels[currentLevel - 1];
  const levelTitle = translateMilestone(language, earnedLevel.title);
  const hiddenProps = focused ? hiddenHomeChromeProps : undefined;
  const hiddenStyle = focused && hiddenHomeChromeStyle;
  const header = <View style={[homeLayout.header, { paddingTop: Math.max(28, top + 8) }]}>
    <View style={homeLayout.brand}>
      <BrandMark size={34} />
      <Label style={homeLayout.brandName}>SayMyDay</Label>
    </View>
    <View style={homeLayout.progress}>
      <View {...hiddenProps} style={[homeLayout.progressInfo, hiddenStyle]}>
        <StudySummary compact streak={streak.current} practicedToday={streak.practicedToday} streakTitle={currentTitle}
          streakRef={guide?.streak} onStreakPress={() => router.push('/streak-map')} />
        <Pressable ref={guide?.goal} accessibilityRole="button"
          accessibilityLabel={t('목표 지도, 레벨 {level} {title} 획득', { level: earnedLevel.number, title: levelTitle })}
          onPress={() => router.push('/goals')} style={({ pressed }) => [homeLayout.goal, { opacity: pressed ? 0.65 : 1 }]}>
          <Icon name={earnedLevel.badge} size={15} color={c.home.header.icon} />
          <Label style={[homeLayout.headerText, { color: c.home.header.ink }]}>{t('레벨{level}', { level: earnedLevel.number })}</Label>
        </Pressable>
      </View>
      {id && <FocusStudyButton focused={focused} onPress={() => setFocused(!focused)} />}
    </View>
  </View>;
  const completion = learning && learning !== 'unavailable'
    ? dailyLearningProgress(learning.registered, review) : undefined;
  const percentage = completion?.percentage;
  const dailyCards = <View {...hiddenProps} style={hiddenStyle}>
    <View style={homeLayout.dailyRow}>
      <View style={homeLayout.dailyColumn} ref={guide?.learning} collapsable={guide ? false : undefined} onLayout={guide?.onLayoutChange}>
        <DailyToggle title={t('오늘의 학습')} percentage={percentage} expanded={expanded === 'learning'}
          onToggle={() => setExpanded(value => value === 'learning' ? null : 'learning')} />
      </View>
      <View style={homeLayout.dailyColumn} ref={guide?.expressions} collapsable={guide ? false : undefined} onLayout={guide?.onLayoutChange}>
        <DailyToggle title={t('오늘의 표현')} onRefresh={expressions.showNext} expanded={expanded === 'expressions'}
          onToggle={() => setExpanded(value => value === 'expressions' ? null : 'expressions')} />
      </View>
    </View>
    {expanded && <View style={{ marginTop: 10 }}>
      {expanded === 'learning'
        ? <DailyLearning completion={completion} unavailable={learning === 'unavailable'} friends={friends} onOpenFriends={() => router.push('/friends')} />
        : expressions.details}
    </View>}
    {id && <View accessibilityRole="progressbar" accessibilityLabel={t('오늘의 학습 진행률')}
      aria-valuemin={0} aria-valuemax={100} aria-valuenow={percentage}
      style={{ height: 4, borderRadius: 2, backgroundColor: c.home.learningProgress.track, marginTop: expanded ? 16 : 32 }}>
      <View style={{ height: 4, borderRadius: 2, width: `${percentage ?? 0}%`, backgroundColor: c.home.learningProgress.fill }} />
    </View>}
  </View>;
  const screenProps = { footer, topPadding: styles.screen.gap };
  let content: ReactNode;
  if (!cardById.size) {
    content = <Screen {...screenProps} scroll={guide?.scroll}>
      {dailyCards}
      <Label style={styles.title}>{t('늘 쓰는 말부터,\n새로운 언어로.')}</Label>
      <Label style={styles.subtitle}>{t('첫 문장을 담고 연습을 시작해 보세요.')}</Label>
      <Button icon="plus" title={t('첫 문장 추가하기')} onPress={() => {
        requestCreationRecording();
        router.navigate('/create');
      }} />
      {!!error && <Label accessibilityRole="alert">{t(error)}</Label>}
    </Screen>;
  } else if (id) {
    content = <PracticeCard {...screenProps} key={session.cardKey} id={id} mode="review" focused={focused} title={t('오늘의 문장')}
      header={dailyCards} position={dayPosition} onPrevious={session.previousCard} onComplete={session.assess} />;
  } else if (session.sentences) {
    content = <ReviewComplete {...screenProps} header={dailyCards} title={t('오늘의 문장을 마쳤어요.')} ordinal={ordinal} sentences={session.sentences}
      successes={session.successes} failures={session.failures} mistakes={session.mistakes} acceptedAlternatives={session.acceptedAlternatives} onPrevious={session.previousCard}
      onRestart={canReplay ? restart : undefined} onCards={() => router.navigate('/cards')} />;
  } else {
    content = <Screen {...screenProps} scroll={guide?.scroll}>
      {dailyCards}
      <Label style={styles.subtitle}>{t('오늘 복습할 문장이 없어요.')}</Label>
    </Screen>;
  }
  return <View style={{ flex: 1, backgroundColor: c.background }}>
    {header}
    {content}
  </View>;
}

function DailyToggle({ title, percentage, expanded, onToggle, onRefresh }: {
  title: string; percentage?: number; expanded: boolean; onToggle(): void; onRefresh?(): void;
}) {
  const { t } = useAppLanguage();
  const { card, home: { daily, header } } = usePalette();
  const compact = useWindowDimensions().width < 360;
  return <View style={[homeLayout.summary, { backgroundColor: daily.surface }]}>
    <Pressable accessibilityRole="button" aria-expanded={expanded} onPress={onToggle}
      style={({ pressed }) => [homeLayout.toggle, compact && { paddingHorizontal: 8, gap: 3 }, { opacity: pressed ? 0.65 : 1 }]}>
      <Label style={[homeLayout.dailyTitle, compact && { fontSize: 12 }, { color: daily.ink, marginEnd: onRefresh ? 36 : 0 }]}>{title}</Label>
      {percentage !== undefined && <Label style={[homeLayout.percentage, { color: header.icon }]}>{percentage}%</Label>}
      <View style={{ transform: [{ rotate: expanded ? '-90deg' : '90deg' }] }}>
        <Icon name="chevron" size={13} color={daily.muted} />
      </View>
    </Pressable>
    {onRefresh && <Pressable accessibilityRole="button" accessibilityLabel={t('다른 추천 표현 보기')}
      onPress={onRefresh} hitSlop={4} style={({ pressed }) => [homeLayout.refresh, compact && { end: 26 }, { backgroundColor: card, opacity: pressed ? 0.65 : 1 }]}>
      <Icon name="retry" size={16} color={daily.muted} />
    </Pressable>}
  </View>;
}

function FocusStudyButton({ focused, onPress }: { focused: boolean; onPress(): void }) {
  const c = usePalette();
  const { t } = useAppLanguage();
  const guide = useHomeGuideAnchors();
  return <Pressable ref={guide?.focus} collapsable={guide ? false : undefined} onLayout={guide?.onLayoutChange}
    disabled={!!guide} accessibilityRole="button" accessibilityLabel={t(focused ? '집중모드 종료' : '집중모드')}
    onPress={onPress} style={({ pressed }) => [homeLayout.focusAction, { opacity: pressed ? 0.65 : 1 }]}>
    {/* Keep the original label in the layout so the exit control has the same bounds. */}
    <View aria-hidden style={[homeLayout.focusContent, focused && hiddenHomeChromeStyle]}>
      <Icon name="focus" size={14} color={c.home.header.icon} />
      <Label style={[homeLayout.headerText, { color: c.home.header.ink }]}>{t('집중모드')}</Label>
    </View>
    {focused && <View aria-hidden pointerEvents="none" style={[StyleSheet.absoluteFill, homeLayout.focusContent, homeLayout.focusExitContent]}>
      <Label style={homeLayout.headerText}>{t('종료')}</Label>
      <Icon name="cross" size={12} color={c.home.header.icon} />
    </View>}
  </Pressable>;
}

const homeLayout = StyleSheet.create({
  focusAction: { alignSelf: 'flex-end', minWidth: 44, minHeight: 44, justifyContent: 'center', paddingHorizontal: 2 },
  focusContent: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  focusExitContent: { justifyContent: 'center', paddingHorizontal: 2 },
  header: { width: '100%', maxWidth: styles.screen.maxWidth, alignSelf: 'center', paddingHorizontal: styles.screen.padding,
    flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 8 },
  brand: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  brandName: { fontSize: 17, lineHeight: 24, fontWeight: '700', letterSpacing: -0.8 },
  progress: { flexDirection: 'row', alignItems: 'center', gap: 8, marginLeft: 'auto', maxWidth: '100%' },
  progressInfo: { flexDirection: 'row', alignItems: 'center', gap: 8, flexShrink: 1 },
  goal: { minWidth: 44, minHeight: 44, flexShrink: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
    gap: 4, paddingHorizontal: 2 },
  headerText: { flexShrink: 1, fontSize: 12, lineHeight: 16, fontWeight: '600' },
  dailyRow: { flexDirection: 'row', gap: 10 },
  summary: { flexGrow: 1, borderRadius: 18, justifyContent: 'center' },
  toggle: { flexGrow: 1, minHeight: 48, flexDirection: 'row', gap: 5, alignItems: 'center', paddingVertical: 7, paddingHorizontal: 12 },
  dailyTitle: { flex: 1, minWidth: 0, fontSize: 13.5, fontWeight: '700', lineHeight: 19, letterSpacing: -0.35 },
  percentage: { fontSize: 12, fontWeight: '700', lineHeight: 18, fontVariant: ['tabular-nums'] },
  refresh: { position: 'absolute', end: 33, width: 30, height: 30, borderRadius: 10, justifyContent: 'center', alignItems: 'center' },
  dailyColumn: { flex: 1, minWidth: 0 },
});
