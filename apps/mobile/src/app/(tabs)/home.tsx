import { randomUUID } from 'expo-crypto';
import { ReviewComplete } from '../../components/review-complete';
import { useState } from 'react';
import { StudySummary } from '../../components/study-summary';
import { Redirect, router } from 'expo-router';
import { PracticeCard } from '../../components/practice-card';
import { useApp } from '../../lib/state';
import { Button, Label, Screen, styles } from '../../components/ui';
import { localDay } from '../../../../../packages/domain';
import { streakProgress } from '../../../../../packages/domain/progress';
import { advanceQueue, classifyCards, practiceQueue } from '../../../../../packages/domain/practice';

export default function Home() {
  const { profile } = useApp();
  if (!profile) return <Redirect href="/" />;
  return <HomeReview key={`${profile.id}:${profile.target_language}`} />;
}
function HomeReview() {
  const { cards, events, profile, daily, error } = useApp();
  const today = localDay(new Date(), profile!.timezone);
  const items = classifyCards(cards, events, today);
  const ordered = [...new Set([...practiceQueue(items, 'due'), ...practiceQueue(items, 'new'), ...practiceQueue(items, 'all')])];
  const [session, setSession] = useState(() => ({ sessionId: randomUUID(), queue: ordered, known: ordered, attempt: 0, completed: [] as string[], successes: 0, failures: 0 }));
  // Preserve the current card across refreshes and tab changes; include newly added cards.
  const available = new Set(cards.map(card => card.id));
  const queue = [...session.queue.filter(id => available.has(id)), ...ordered.filter(id => !session.known.includes(id))];
  const id = queue[0];
  const streak = streakProgress(daily.map(day => day.day), today);
  const completed = daily.find(day => day.day === today)?.first_success ?? 0;
  const header = <StudySummary streak={streak.current} practicedToday={streak.practicedToday} completed={completed} />;
  if (!cards.length) return <Screen><Label style={styles.title}>늘 쓰는 말부터,{"\n"}새로운 언어로.</Label><Label style={styles.subtitle}>첫 표현을 담고 연습을 시작해 보세요.</Label><Button icon="plus" title="첫 표현 추가하기" onPress={() => router.push('/create')} />{!!error && <Label accessibilityRole="alert">{error}</Label>}</Screen>;
  if (!id) return <Screen>{header}<ReviewComplete key={session.sessionId} sessionId={session.sessionId} sentences={session.completed.length} successes={session.successes} failures={session.failures} onRestart={() => setSession(previous => ({ sessionId: randomUUID(), queue: ordered, known: ordered, attempt: previous.attempt + 1, completed: [], successes: 0, failures: 0 }))} onCards={() => router.navigate('/cards')} /></Screen>;
  return <PracticeCard key={`${id}:${session.attempt}`} id={id} header={header} onComplete={success => setSession(previous => ({ sessionId: previous.sessionId, queue: advanceQueue(queue), known: ordered, attempt: previous.attempt + 1, completed: previous.completed.includes(id) ? previous.completed : [...previous.completed, id], successes: previous.successes + (success ? 1 : 0), failures: previous.failures + (success ? 0 : 1) }))} />;
}
