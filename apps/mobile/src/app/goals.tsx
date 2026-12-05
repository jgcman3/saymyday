import { View } from 'react-native';
import { Redirect } from 'expo-router';
import { useApp } from '../lib/state';
import { Label, Panel, Screen, styles, usePalette } from '../components/ui';
import { classifyCards } from '../../../../packages/domain/practice';
import { localDay } from '../../../../packages/domain';
import { goalProgress, streakProgress } from '../../../../packages/domain/progress';
export default function Goals() {
  const { profile, cards, events, daily, peak } = useApp(); const c = usePalette();
  if (!profile) return <Redirect href="/" />;
  const today = localDay(new Date(), profile.timezone);
  const remembered = classifyCards(cards, events, today).filter(item => item.study.remembered).length;
  const progress = goalProgress(remembered, peak);
  const streak = streakProgress(daily.map(day => day.day), today);
  return <Screen>
    <Label style={styles.subtitle}>YOUR PATH TO FLUENCY</Label>
    <Label style={styles.title}>내 말이 되는 여정</Label>
    <Panel><Label>현재 기억한 문장 {remembered}개</Label><Label style={styles.subtitle}>다음 목표 {remembered} / {progress.next} · {progress.percentage}%</Label><Label style={styles.subtitle}>달성한 목표는 카드가 줄어도 유지돼요.</Label></Panel>
    {progress.goals.map((goal, index) => {
      const cleared = progress.cleared.includes(goal);
      return <View key={goal} style={{ marginLeft: index % 2 ? 32 : 0, marginRight: index % 2 ? 0 : 32 }}><Panel style={{ borderColor: cleared ? c.accent : c.border }}><Label style={styles.subtitle}>LEVEL {index + 1} · {cleared ? '✓ 클리어' : goal === progress.next ? '지금 도전 중' : '다음 여정'}</Label><Label style={{ fontSize: 28, lineHeight: 36, fontWeight: '700' }}>{goal}문장</Label>{goal === progress.next && <View style={{ height: 8, borderRadius: 8, backgroundColor: c.border, overflow: 'hidden' }}><View style={{ width: `${progress.percentage}%`, height: 8, backgroundColor: c.accent }} /></View>}</Panel></View>;
    })}
    <Panel><Label>연속 학습 {streak.current}일 · 최장 {streak.longest}일</Label><Label style={styles.subtitle}>성공·실패와 관계없이 하루 한 번 평가하면 이어져요.</Label></Panel>
  </Screen>;
}
