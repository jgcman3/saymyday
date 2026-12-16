import { View } from 'react-native';
import { StudySummary } from '../components/study-summary';
import { ReviewComplete } from '../components/review-complete';
import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { useApp } from '../lib/state';
import { useAppLanguage } from '../lib/app-language';
import { useReviewSession } from '../lib/review-session';
import { PracticeCard } from '../components/practice-card';
import { Button, Label, Screen, styles, usePalette } from '../components/ui';
import { streakProgress } from '../../../../packages/domain/progress';
import { groupNames, type PracticeGroup } from '../../../../packages/domain/practice';

function returnToCards() { router.dismissTo('/(tabs)/cards'); }

export default function Practice() {
  const { profile } = useApp();
  const { group } = useLocalSearchParams<{ group?: string }>();
  if (!profile) return <Redirect href="/" />;
  const selected: PracticeGroup = group && Object.hasOwn(groupNames, group) ? group as PracticeGroup : 'all';
  return <Session key={`${profile.id}:${profile.target_language}:${selected}`} group={selected} />;
}
function Session({ group }: { group: PracticeGroup }) {
  const { cardById, getPracticeQueue, daily, today } = useApp();
  const { t } = useAppLanguage();
  const c = usePalette();
  const streak = streakProgress(daily.map(day => day.day), today);
  const session = useReviewSession(() => getPracticeQueue(group), cardById);
  const id = session.currentCard;
  const summary = <StudySummary streak={streak.current} practicedToday={streak.practicedToday} />;
  if (!id) return session.sentences
    ? <ReviewComplete header={summary} onBack={returnToCards} title={t('연습을 마쳤어요.')} sentences={session.sentences}
      successes={session.successes} failures={session.failures} mistakes={session.mistakes} acceptedAlternatives={session.acceptedAlternatives}
      onPrevious={session.previousCard} onRestart={session.restart} onCards={returnToCards} />
    : <Screen onBack={returnToCards}>{summary}<Label style={styles.title}>{t('연습할 문장이 없어요.')}</Label>
      <Button title={t('내 문장')} onPress={returnToCards} />
    </Screen>;
  return <View style={{ flex: 1, backgroundColor: c.background }}>
    <PracticeCard key={id} id={id} mode="practice" onExit={returnToCards} header={<Label style={{ fontSize: 14, color: c.muted }}>{t(groupNames[group])} · {t('{count}문장 연습', { count: session.cardPosition?.total ?? 0 })}</Label>}
      position={session.cardPosition} onPrevious={session.previousCard} onComplete={session.assess} />
  </View>;
}
