import { StyleSheet, View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';
import { Redirect, router } from 'expo-router';
import { useApp } from '../lib/state';
import { Button, Label, Panel, Screen, styles, usePalette } from '../components/ui';
import { Icon } from '../components/icon';
import { classifyCards } from '../../../../packages/domain/practice';
import { localDay } from '../../../../packages/domain';
import { goalProgress, streakProgress } from '../../../../packages/domain/progress';

const stageNames = ['첫 번째 자신감', '익숙해지는 말', '내 말의 시작', '더 넓은 대화', '자연스러운 순간', '유창함을 향해'];
function StageSymbol({ kind, color }: { kind: 'star' | 'check' | 'lock'; color: string }) {
  const path = kind === 'star' ? 'm12 2 3 6 7 1-5 5 1 7-6-3-6 3 1-7-5-5 7-1Z' : kind === 'check' ? 'm5 12 4 4L19 6' : 'M7 10V7a5 5 0 0 1 10 0v3M6 10h12v11H6ZM12 14v3';
  return <Svg width={28} height={28} viewBox="0 0 24 24" fill={kind === 'star' ? color : 'none'} stroke={color} strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden><Path d={path} /></Svg>;
}
export default function Goals() {
  const { profile, cards, events, daily, peak } = useApp(); const c = usePalette();
  if (!profile) return <Redirect href="/" />;
  const today = localDay(new Date(), profile.timezone);
  const remembered = classifyCards(cards, events, today).filter(item => item.study.remembered).length;
  const progress = goalProgress(remembered, peak);
  const streak = streakProgress(daily.map(day => day.day), today);
  const currentLevel = progress.goals.indexOf(progress.next) + 1;
  return <Screen onBack={() => router.canGoBack() ? router.back() : router.replace('/(tabs)/me')}>
    <View style={{ gap: 8 }}><Label style={{ color: c.muted, fontSize: 11, letterSpacing: 2, fontWeight: '700' }}>YOUR PATH TO FLUENCY</Label><Label style={styles.title}>내 말이 되는 여정</Label><Label style={{ color: c.muted, fontSize: 14 }}>하나씩 내 말로, 다음 스테이지로.</Label></View>
    <View style={map.hero}>
      <View style={map.heroTop}><View style={map.levelTag}><Label style={map.tagText}>LEVEL {currentLevel.toString().padStart(2, '0')}</Label></View><Label style={{ color: '#D3C8BA', fontSize: 12 }}>{progress.cleared.length}개 스테이지 클리어</Label></View>
      <View style={{ alignItems: 'center', gap: 8 }}>
        <View style={{ width: 144, height: 144, alignItems: 'center', justifyContent: 'center' }}>
          <Svg width={144} height={144} viewBox="0 0 144 144" style={StyleSheet.absoluteFill} aria-hidden>
            <Circle cx={72} cy={72} r={62} stroke="#49443D" strokeWidth={4} fill="none" />
            <Circle cx={72} cy={72} r={62} stroke="#F2AD8D" strokeWidth={4} fill="none" strokeLinecap="round" strokeDasharray={`${390 * progress.percentage / 100} 390`} transform="rotate(-90 72 72)" />
            <Path d="M21 24v10m-5-5h10M122 112v8m-4-4h8" stroke="#F2AD8D" strokeWidth={2} strokeLinecap="round" />
          </Svg>
          <StageSymbol kind="star" color="#F2AD8D" /><Label style={{ color: '#FFF8F0', fontSize: 32, lineHeight: 42, fontWeight: '700' }}>{progress.next}<Label style={{ color: '#D3C8BA', fontSize: 13 }}> 문장</Label></Label>
        </View>
        <Label style={{ color: '#FFF8F0', fontSize: 20, fontWeight: '600' }}>{stageNames[currentLevel - 1] ?? '계속되는 나의 여정'}</Label>
        <Label style={{ color: '#D3C8BA', fontSize: 13 }}>완벽한 내 문장 {remembered} / {progress.next} · {progress.percentage}%</Label>
      </View>
      <Button icon="arrow" title="오늘의 여정 이어가기" onPress={() => cards.length ? router.push('/practice') : router.push('/create')} />
    </View>
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 8 }}><Label style={{ fontWeight: '700', fontSize: 17 }}>나의 스테이지</Label><View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}><Icon name="flame" size={16} color={c.muted} /><Label style={{ color: c.muted, fontSize: 12 }}>연속 {streak.current}일</Label></View></View>
    <View style={{ paddingTop: 12 }}>
      {progress.goals.map((goal, index) => {
        const cleared = progress.cleared.includes(goal), current = goal === progress.next, right = index % 2 === 1;
        const color = cleared || current ? '#573C2B' : c.muted;
        return <View key={goal} accessible accessibilityLabel={`레벨 ${index + 1}, ${goal}문장, ${cleared ? '클리어' : current ? '현재 도전 중' : '다음 목표'}`} style={{ minHeight: 164 }}>
          {index < progress.goals.length - 1 && <Svg width="100%" height={164} viewBox="0 0 320 164" preserveAspectRatio="none" style={{ position: 'absolute', top: 44 }} aria-hidden><Path d={right ? 'M240 0C240 82 80 82 80 164' : 'M80 0C80 82 240 82 240 164'} fill="none" stroke={cleared ? '#DBA584' : c.border} strokeWidth={4} strokeDasharray={cleared ? undefined : '6 9'} strokeLinecap="round" /></Svg>}
          <View style={{ flexDirection: right ? 'row-reverse' : 'row', alignItems: 'center' }}>
            <View style={{ width: '50%', alignItems: 'center' }}>
              {current && <View style={[map.youTag, { backgroundColor: c.ink }]}><Label style={{ color: c.background, fontSize: 10, fontWeight: '700', lineHeight: 18 }}>지금 여기</Label></View>}
              <View style={{ width: 88, height: 88, borderRadius: 44, padding: 6, borderWidth: current ? 2 : 1, borderColor: current ? '#D99D7B' : c.border, backgroundColor: c.background }}>
                <View style={{ flex: 1, borderRadius: 38, alignItems: 'center', justifyContent: 'center', backgroundColor: cleared ? '#EACDA5' : current ? '#F2AD8D' : c.card, borderBottomWidth: 5, borderBottomColor: cleared ? '#CFAD7E' : current ? '#D9916C' : c.border }}><StageSymbol kind={cleared ? 'check' : current ? 'star' : 'lock'} color={color} /></View>
              </View>
            </View>
            <View style={{ width: '50%', gap: 3, alignItems: right ? 'flex-end' : 'flex-start', paddingHorizontal: 6 }}>
              <Label style={{ fontSize: 10, color: c.muted, fontWeight: '700', letterSpacing: 1.4 }}>LEVEL {(index + 1).toString().padStart(2, '0')}</Label>
              <Label style={{ fontSize: 23, lineHeight: 30, fontWeight: '700', color: current || cleared ? c.ink : c.muted }}>{goal}문장</Label>
              <Label style={{ fontSize: 11, color: c.muted }}>{cleared ? '클리어 완료' : current ? '지금 도전 중' : stageNames[index] ?? '새로운 도전'}</Label>
            </View>
          </View>
        </View>;
      })}
    </View>
    <Panel><View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}><Icon name="flag" color={c.ink} /><Label style={{ fontWeight: '600', flex: 1 }}>쌓아온 성취는 그대로</Label></View><Label style={{ color: c.muted, fontSize: 13 }}>달성한 스테이지는 카드가 줄어도 유지돼요. 나만의 속도로 다음 목표를 향해 가세요.</Label><Label style={{ color: c.muted, fontSize: 12 }}>연속 학습 {streak.current}일 · 최장 {streak.longest}일</Label></Panel>
  </Screen>;
}
const map = StyleSheet.create({
  hero: { backgroundColor: '#2C2B27', borderRadius: 28, padding: 22, gap: 24 },
  heroTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  levelTag: { backgroundColor: '#454039', paddingHorizontal: 10, paddingVertical: 5, borderRadius: 8 },
  tagText: { color: '#F2AD8D', fontSize: 11, lineHeight: 18, letterSpacing: 1, fontWeight: '700' },
  youTag: { position: 'absolute', top: -23, paddingHorizontal: 12, paddingVertical: 3, borderRadius: 9, zIndex: 1 },
});
