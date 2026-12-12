import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import { rememberedReviewDays, reviewDays } from '../../../../packages/domain';
import { groupNames } from '../../../../packages/domain/practice';
import { Icon } from '../components/icon';
import { Label, Panel, Screen, styles, usePalette } from '../components/ui';
import { useAppLanguage } from '../lib/app-language';

const outcomes = [
  {
    icon: 'check',
    title: '다음 단계로',
    detail: '복습 예정일부터 정답을 확인하지 않고 첫 시도에 맞히면 올라가요. 마지막 시도도 성공으로 마쳐야 해요.',
  },
  {
    icon: 'retry',
    title: '같은 단계에서 내일 한 번 더',
    detail: '첫 시도에서 정답을 확인하고 맞히거나, 처음에 틀린 뒤 다시 맞혀서 성공으로 마친 경우예요.',
  },
  {
    icon: 'cross',
    title: '매일 복습으로',
    detail: '완벽 전 단계에서 마지막 시도에 실패한 문장은 다음 날부터 매일 복습해요.',
  },
] as const;

export default function ReviewGuide() {
  const c = usePalette();
  const { t } = useAppLanguage();
  const divider = { borderTopWidth: 1, borderTopColor: c.border };
  const mutedText = [guideStyles.detail, { color: c.muted }];
  const schedule = [
    { name: groupNames['1-day'], timing: t('매일 홈에 나와요') },
    ...reviewDays.slice(1).map((day, index) => ({ name: groupNames[`${day}-day`], timing: t('{days}일 뒤', { days: day - reviewDays[index] }) })),
    { name: groupNames.remembered, timing: t('완벽 달성일부터 {days}일마다', { days: rememberedReviewDays }) },
  ];

  return <Screen onBack={() => router.canGoBack() ? router.back() : router.replace('/(tabs)/me')}>
    <View style={guideStyles.section}>
      <Label accessibilityRole="header" style={styles.title}>{t('복습 단계 가이드')}</Label>
      <Label style={mutedText}>{t('오늘 연습한 문장의 단계는 다음 날 정해져요.')}</Label>
    </View>
    <Panel style={guideStyles.list}>
      {outcomes.map(({ icon, title, detail }, index) => <View key={title} style={[guideStyles.row, index > 0 && divider]}>
        <Icon name={icon} color={c.ink} size={18} />
        <View style={guideStyles.outcome}>
          <Label style={guideStyles.rowTitle}>{t(title)}</Label>
          <Label style={mutedText}>{t(detail)}</Label>
        </View>
      </View>)}
    </Panel>
    <View style={guideStyles.section}>
      <Label accessibilityRole="header" style={guideStyles.heading}>{t('다음 복습까지')}</Label>
      <Label style={mutedText}>{t('이전 단계를 통과한 복습일을 기준으로 해요.')}</Label>
      <Panel style={guideStyles.list}>
        {schedule.map(({ name, timing }, index) => <View key={name} style={[guideStyles.row, index > 0 && divider]}>
          <Label style={guideStyles.rowTitle}>{t(name)}</Label>
          <Label style={[...mutedText, guideStyles.timing]}>{timing}</Label>
        </View>)}
      </Panel>
    </View>
    <View style={guideStyles.section}>
      <Label accessibilityRole="header" style={guideStyles.heading}>{t('완벽에 오른 뒤')}</Label>
      <Label style={mutedText}>{t('14일차를 통과하면 완벽으로 옮겨지고 목표 지도에 반영돼요.')}</Label>
      <Label style={mutedText}>{t('예정일에 오늘의 문장으로 돌아와요. 성공해도 실패해도 완벽에 남아요.')}</Label>
      <Label style={mutedText}>{t('내 문장에서 직접 매일 복습으로 옮기거나 삭제할 수 있어요.')}</Label>
    </View>
    <View style={guideStyles.legend}>
      <Icon name="triangle" color={c.muted} size={16} />
      <Label style={[...mutedText, guideStyles.legendText]}>{t('내 문장 이력의 세모는 정답을 확인한 뒤 마이크로 맞힌 첫 시도예요.')}</Label>
    </View>
  </Screen>;
}

const guideStyles = StyleSheet.create({
  section: { gap: 8 },
  heading: { fontSize: 18, lineHeight: 26, fontWeight: '700' },
  list: { paddingHorizontal: 16, paddingVertical: 0, gap: 0 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12 },
  outcome: { flex: 1, gap: 4 },
  rowTitle: { fontSize: 15, lineHeight: 22, fontWeight: '600', flexShrink: 1 },
  detail: { fontSize: 14, lineHeight: 21 },
  timing: { flexShrink: 1, marginLeft: 'auto', textAlign: 'right' },
  legend: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingRight: 64 },
  legendText: { flex: 1 },
});
