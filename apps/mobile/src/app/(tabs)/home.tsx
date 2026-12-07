import { Pressable, View } from 'react-native';
import { router } from 'expo-router';
import { useApp } from '../../lib/state';
import { Button, Label, Panel, Screen, styles, usePalette } from '../../components/ui';
import { Icon } from '../../components/icon';
import { localDay } from '../../../../../packages/domain';
import { goalProgress, streakProgress } from '../../../../../packages/domain/progress';
import { classifyCards } from '../../../../../packages/domain/practice';
export default function Home() {
  const { cards, events, profile, daily, peak, error } = useApp(); const c = usePalette();
  const today = localDay(new Date(), profile?.timezone ?? 'UTC');
  const items = classifyCards(cards, events, today);
  const practiceGroup = items.some(item => item.due) ? 'due' : items.some(item => item.group === 'new') ? 'new' : 'all';
  const practiceTitle = practiceGroup === 'due' ? '복습 시작하기' : practiceGroup === 'new' ? '새 카드 연습하기' : '자유 복습하기';
  const remembered = items.filter(item => item.study.remembered).length;
  const due = items.filter(item => item.due).length;
  const completed = daily.find(day => day.day === today)?.first_success ?? 0;
  const progress = goalProgress(remembered, peak);
  const goal = progress.next;
  const streak = streakProgress(daily.map(day => day.day), today);
  return <Screen>
    <View style={{ gap: 18 }}>
      <Label style={{ fontSize: 13, fontWeight: '700', letterSpacing: 2 }}>SAY MY DAY</Label>
      <View style={{ gap: 6 }}><Label style={styles.title}>늘 쓰는 말부터,{"\n"}새로운 언어로.</Label><Label style={{ color: c.muted, fontSize: 14 }}>Your everyday words. In a new language.</Label></View>
    </View>
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: c.card, borderWidth: 1, borderColor: c.border, borderRadius: 16, padding: 14 }}>
      <Icon name="flame" color={c.ink} size={20} /><View style={{ flex: 1 }}><Label style={{ fontSize: 14, fontWeight: '600' }}>{streak.practicedToday ? `${streak.current}일째 연속 학습 달성` : `${streak.current + 1}일째 연속 학습 도전`}</Label></View><Label style={{ fontSize: 12, color: c.muted }}>최장 {streak.longest}일</Label>
    </View>
    <View style={{ gap: 8, paddingHorizontal: 2 }}>
      <Label style={{ fontSize: 14, color: c.muted }}>오늘 첫 시도에 성공한 문장</Label>
      <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 8 }}><Label style={{ fontSize: 56, lineHeight: 64, fontWeight: '600', letterSpacing: -2 }}>{completed}</Label><Label style={{ color: c.muted }}>문장</Label></View>
      <Label style={{ fontSize: 12, color: c.muted }}>정답을 보기 전에 떠올린 문장만 담아요.</Label>
    </View>
    <Pressable accessibilityRole="button" accessibilityLabel={`누적 문장 ${cards.length}개, 기억한 문장 ${remembered}개, 복습 필요 ${due}개. 목표 ${goal}문장, 달성률 ${progress.percentage}퍼센트. 목표 지도 보기`} onPress={() => router.push('/goals')}>
      <Panel style={{ gap: 20 }}>
        <View style={{ flexDirection: 'row' }}>
          {[
            { label: '누적 문장', value: cards.length },
            { label: '기억한 문장', value: remembered },
            { label: '복습 필요', value: due },
          ].map((stat, index) => <View key={stat.label} style={{ flex: 1, alignItems: 'center', gap: 6, borderLeftWidth: index ? 1 : 0, borderLeftColor: c.border }}>
            <Label style={{ fontSize: 12, color: c.muted }}>{stat.label}</Label>
            <Label style={{ fontSize: 26, lineHeight: 34, fontWeight: '700', fontVariant: ['tabular-nums'] }}>{stat.value.toLocaleString()}</Label>
          </View>)}
        </View>
        <View style={{ height: 1, backgroundColor: c.border }} />
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}><Icon name="flag" color={c.ink} size={20} /><Label style={{ flex: 1, fontWeight: '600', fontSize: 15 }}>다음 목표 · {goal}문장</Label><Icon name="chevron" size={18} color={c.muted} /></View>
        <View style={{ height: 6, backgroundColor: c.border, borderRadius: 8, overflow: 'hidden' }}><View style={{ width: `${progress.percentage}%`, height: 6, backgroundColor: c.accent }} /></View>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}><Label style={{ fontSize: 12, color: c.muted }}>기억한 문장 {remembered} / {goal}</Label><Label style={{ fontSize: 12, color: c.muted }}>목표 달성률 {progress.percentage}%</Label></View>
      </Panel>
    </Pressable>
    <View style={{ marginTop: 12, marginBottom: 10, paddingHorizontal: 6 }}>
      <View pointerEvents="none" style={{ position: 'absolute', top: -9, left: 12, right: 12, bottom: 7, backgroundColor: '#E7D8CB', borderRadius: 24, transform: [{ rotate: '-4deg' }] }} />
      <Panel style={{ backgroundColor: '#F2AD8D', borderColor: '#ECA482', padding: 24, gap: 22 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}><Label style={{ color: '#513729', fontSize: 12, fontWeight: '600', letterSpacing: 1 }}>MY PHRASES</Label><Icon name="cards" color="#513729" size={24} /></View>
        <View style={{ gap: 8 }}><Label style={{ color: '#20201E', fontWeight: '700', fontSize: 26, lineHeight: 34 }}>나만의 표현 카드</Label><Label style={{ color: '#513729', fontSize: 14 }}>{cards.length ? `${cards.length}개의 문장, 오늘도 내 말로.` : '평소에 쓰는 말부터 담아 보세요.'}</Label></View>
        <Button icon="arrow" title={cards.length ? practiceTitle : '첫 표현 추가하기'} onPress={() => cards.length ? router.push({ pathname: '/practice', params: { group: practiceGroup } }) : router.push('/create')} />
      </Panel>
    </View>
    {!!error && <Label>{error}</Label>}
  </Screen>;
}
