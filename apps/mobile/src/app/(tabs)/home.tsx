import { View } from 'react-native';
import { router } from 'expo-router';
import { useApp } from '../../lib/state';
import { Button, Label, Panel, Screen, styles, usePalette } from '../../components/ui';
import { localDay } from '../../../../../packages/domain';
import { classifyCards } from '../../../../../packages/domain/practice';
export default function Home() {
  const { cards, events, profile, error } = useApp(); const c = usePalette();
  const today = localDay(new Date(), profile?.timezone ?? 'UTC');
  const items = classifyCards(cards, events, today);
  const projections = items.map(item => item.study);
  const practiceGroup = items.some(item => item.due) ? 'due' : items.some(item => item.group === 'new') ? 'new' : 'all';
  const practiceTitle = practiceGroup === 'due' ? '복습 시작하기' : practiceGroup === 'new' ? '새 카드 연습하기' : '자유 복습하기';
  const remembered = projections.filter(p => p.remembered).length;
  const completed = projections.filter(p => p.successDays.includes(today)).length;
  const goals = [30, 60, 100, 150, 200, 300];
  const goal = goals.find(g => g > remembered) ?? (Math.floor(remembered / 100) + 1) * 100;
  return <Screen><View style={{ height: 32 }} /><Label style={styles.subtitle}>SAY YOUR WAY</Label><Label style={styles.title}>내 말이 되는 순간.</Label><Label style={styles.subtitle}>오늘도 내가 쓰는 표현으로 한 걸음.</Label><Panel><Label style={styles.subtitle}>오늘 첫 시도에 성공한 문장</Label><Label style={[styles.title, { fontSize: 52, lineHeight: 60 }]}>{completed}<Label> 문장</Label></Label><Label style={styles.subtitle}>정답을 보기 전에 떠올린 문장만 담아요.</Label></Panel>
    <View style={{ marginVertical: 12 }}><View style={{ position: 'absolute', inset: 0, backgroundColor: c.border, borderRadius: 24, transform: [{ rotate: '-4deg' }] }} /><Panel style={{ backgroundColor: c.accent }}><Label style={{ color: '#20201E', fontWeight: '700', fontSize: 24 }}>나만의 표현 카드</Label><Label style={{ color: '#20201E' }}>{cards.length ? `${cards.length}개의 문장이 기다리고 있어요.` : '평소에 쓰는 말부터 담아 보세요.'}</Label><Button title={cards.length ? practiceTitle : '첫 표현 추가하기'} onPress={() => cards.length ? router.push({ pathname: '/practice', params: { group: practiceGroup } }) : router.push('/create')} /></Panel></View>
    <Panel><Label>다음 목표 · {goal}문장</Label><Label style={styles.subtitle}>기억한 문장 {remembered} / {goal}</Label><View style={{ height: 8, backgroundColor: c.border, borderRadius: 8, overflow: 'hidden' }}><View style={{ width: `${Math.min(100, remembered / goal * 100)}%`, height: 8, backgroundColor: c.accent }} /></View></Panel>{!!error && <Label>{error}</Label>}
  </Screen>;
}
