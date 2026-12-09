import { View } from 'react-native';
import { StudySummary } from '../components/study-summary';
import { ReviewComplete } from '../components/review-complete';
import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { useApp } from '../lib/state';
import { useReviewSession } from '../lib/review-session';
import { PracticeCard } from '../components/practice-card';
import { Button, Label, Screen, styles, usePalette } from '../components/ui';
import { streakProgress } from '../../../../packages/domain/progress';
import { classifyCards, groupNames, practiceQueue, type PracticeGroup } from '../../../../packages/domain/practice';

function returnToCards() { router.dismissTo('/(tabs)/cards'); }

export default function Practice() {
  const { profile } = useApp();
  const { group } = useLocalSearchParams<{ group?: string }>();
  if (!profile) return <Redirect href="/" />;
  const selected: PracticeGroup = group && Object.hasOwn(groupNames, group) ? group as PracticeGroup : 'all';
  return <Session key={`${profile.id}:${profile.target_language}:${selected}`} group={selected} />;
}
function Session({ group }: { group: PracticeGroup }) {
  const { cards, events, daily, today } = useApp();
  const c = usePalette();
  const streak = streakProgress(daily.map(day => day.day), today);
  const session = useReviewSession(() => practiceQueue(classifyCards(cards, events, today), group), new Set(cards.map(card => card.id)));
  const id = session.currentCard;
  if (!id) return <Screen onBack={returnToCards}>
    <StudySummary streak={streak.current} practicedToday={streak.practicedToday} />
    {session.sentences ? <ReviewComplete title="연습을 마쳤어요." sentences={session.sentences}
      successes={session.successes} failures={session.failures} onPrevious={session.previousCard} onRestart={session.restart} onCards={returnToCards} />
      : <><Label style={styles.title}>연습할 문장이 없어요.</Label><Button title="내 문장" onPress={returnToCards} /></>}
  </Screen>;
  return <View style={{ flex: 1, backgroundColor: c.background }}>
    <PracticeCard key={id} id={id} mode="practice" onExit={returnToCards} header={<Label style={{ fontSize: 14, color: c.muted }}>{groupNames[group]} · {session.cardPosition?.total}문장 연습</Label>}
      onPrevious={session.previousCard} onComplete={session.assess} />
  </View>;
}
