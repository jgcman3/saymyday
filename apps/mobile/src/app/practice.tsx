import { useState } from 'react';
import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { useApp } from '../lib/state';
import { PracticeCard } from '../components/practice-card';
import { Button, Label, Screen, styles } from '../components/ui';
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
  const { cards, events, profile } = useApp();
  // Freeze session membership so a successful review cannot remove the next card mid-session.
  const [queue, setQueue] = useState(() => practiceQueue(classifyCards(cards, events, localDay(new Date(), profile!.timezone)), group));
  const [attempt, setAttempt] = useState(0);
  const [completed, setCompleted] = useState<string[]>([]);
  const id = queue[0];
  if (!id) return <Screen><Label style={styles.title}>{attempt ? '이번 연습을 마쳤어요.' : '연습할 카드가 없어요.'}</Label><Label>{completed.length}개의 문장을 연습했어요.</Label><Button title="내 카드로 돌아가기" onPress={() => router.replace('/(tabs)/cards')} /><Button secondary title="홈으로" onPress={() => router.replace('/(tabs)/home')} /></Screen>;
  return <>
    <Label style={{ paddingHorizontal: 24, paddingTop: 16 }}>{groupNames[group]} · {completed.length}문장 연습</Label>
    <PracticeCard key={`${id}:${attempt}`} id={id} onComplete={success => {
      setCompleted(previous => previous.includes(id) ? previous : [...previous, id]);
      setQueue(previous => advanceQueue(previous, success));
      setAttempt(previous => previous + 1);
    }} />
    <Button secondary title="연습 그만하기" onPress={() => router.replace('/(tabs)/cards')} />
  </>;
}
