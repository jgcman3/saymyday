import { View } from 'react-native';
import { StudySummary } from '../components/study-summary';
import { randomUUID } from 'expo-crypto';
import { ReviewComplete } from '../components/review-complete';
import { useState } from 'react';
import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { useApp } from '../lib/state';
import { PracticeCard } from '../components/practice-card';
import { Button, Label, Screen, styles, usePalette } from '../components/ui';
import { goalProgress, streakProgress } from '../../../../packages/domain/progress';
import { localDay } from '../../../../packages/domain';
import { advanceQueue, classifyCards, groupNames, practiceQueue, type PracticeGroup } from '../../../../packages/domain/practice';
export default function Practice() {
  const { profile } = useApp();
  const { group } = useLocalSearchParams<{ group?: string }>();
  if (!profile) return <Redirect href="/" />;
  const selected: PracticeGroup = group && Object.hasOwn(groupNames, group) ? group as PracticeGroup : 'all';
  return <Session key={`${profile.id}:${profile.target_language}:${selected}`} group={selected} />;
}
function Session({ group }: { group: PracticeGroup }) {
  const { cards, events, profile, daily, peak } = useApp();
  const c = usePalette();
  const [sessionId, setSessionId] = useState(randomUUID);
  const [startingPeak] = useState(peak);
  const today = localDay(new Date(), profile!.timezone);
  const todayProgress = daily.find(day => day.day === today);
  const streak = streakProgress(daily.map(day => day.day), today);
  const newGoals = goalProgress(0, peak).cleared.filter(goal => goal > startingPeak);
  // Freeze session membership so a successful review cannot remove the next card mid-session.
  const [queue, setQueue] = useState(() => practiceQueue(classifyCards(cards, events, localDay(new Date(), profile!.timezone)), group));
  const [successes, setSuccesses] = useState(0);
  const [attempt, setAttempt] = useState(0);
  const [completed, setCompleted] = useState<string[]>([]);
  const id = queue[0];
  if (!id) return <Screen onBack={() => router.replace('/(tabs)/cards')}>
    <StudySummary streak={streak.current} practicedToday={streak.practicedToday} completed={todayProgress?.first_success ?? 0} />
    {attempt ? <ReviewComplete key={sessionId} sessionId={sessionId} sentences={completed.length} successes={successes} failures={attempt - successes} onRestart={() => {
      setSessionId(randomUUID());
      setQueue(practiceQueue(classifyCards(cards, events, today), group));
      setCompleted([]); setAttempt(0); setSuccesses(0);
    }} onCards={() => router.replace('/(tabs)/cards')} /> : <><Label style={styles.title}>연습할 카드가 없어요.</Label><Button title="내 카드" onPress={() => router.replace('/(tabs)/cards')} /></>}
    {newGoals.length > 0 && <Label>{newGoals.join(' · ')}문장 목표 달성</Label>}
  </Screen>;
  return <View style={{ flex: 1, backgroundColor: c.background }}>
    <PracticeCard key={`${id}:${attempt}`} id={id} onExit={() => router.replace('/(tabs)/cards')} header={<Label style={{ fontSize: 14, color: c.muted }}>{groupNames[group]} · {completed.length}문장 연습</Label>} onComplete={success => {
      if (success) setSuccesses(previous => previous + 1);
      setCompleted(previous => previous.includes(id) ? previous : [...previous, id]);
      setQueue(previous => advanceQueue(previous));
      setAttempt(previous => previous + 1);
    }} />
  </View>;
}
