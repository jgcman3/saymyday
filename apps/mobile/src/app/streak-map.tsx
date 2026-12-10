import { StyleSheet, View } from 'react-native';
import { Redirect, router } from 'expo-router';
import { streakProgress, streakTitleProgress, streakTitles } from '../../../../packages/domain/progress';
import { StreakOrnament } from '../components/achievement-ornaments';
import { Icon } from '../components/icon';
import { LaunchScreen } from '../components/launch-screen';
import { Button, Label, Panel, Screen, styles, usePalette } from '../components/ui';
import { useRegistrationQuota } from '../lib/registration-quota';
import { useApp } from '../lib/state';

function RegistrationLimitPanel({ streakDays }: { streakDays: number }) {
  const { quota, remaining, reload } = useRegistrationQuota();
  const c = usePalette();

  if (!quota) return <Panel>
    <Label accessibilityRole="header" style={map.heading}>하루 등록 한도</Label>
    {quota === null ? <>
      <Label accessibilityRole="alert" style={styles.subtitle}>등록 한도를 불러오지 못했어요.</Label>
      <Button title="다시 시도" secondary onPress={() => void reload()} />
    </> : <Label accessibilityLiveRegion="polite" style={styles.subtitle}>등록 한도를 확인하고 있어요.</Label>}
  </Panel>;

  return <Panel style={map.quotaPanel}>
    <View style={map.quotaHeader}>
      <View style={map.quotaHeading}>
        <Label accessibilityRole="header" style={map.heading}>하루 등록 한도</Label>
        <Label style={[map.smallText, { color: c.muted }]}>현재 연속 {streakDays}일</Label>
      </View>
      <View style={map.quotaValue}>
        <Label style={map.quotaCount}>{quota.daily_limit}문장</Label>
        <Label style={[map.smallText, { color: c.muted, textAlign: 'right' }]}>오늘 {remaining}문장 남음</Label>
      </View>
    </View>
    <View style={[map.quotaTiers, { borderColor: c.border }]}>
      {quota.tiers.map(tier => {
        const requirement = tier.streak_days ? `연속 ${tier.streak_days}일부터` : '기본';
        const current = tier.daily_limit === quota.daily_limit;
        return <View key={tier.streak_days} accessible
          accessibilityLabel={`${requirement}, 하루 ${tier.daily_limit}문장${current ? ', 오늘 한도' : ''}`} style={map.quotaTier}>
          <Label style={map.quotaRequirement}>{requirement}</Label>
          <View style={map.quotaValue}>
            <Label style={[map.quotaCount, { color: current ? c.ink : c.muted }]}>{tier.daily_limit}문장</Label>
            {current && <Label style={[map.smallText, { color: c.muted }]}>오늘 한도</Label>}
          </View>
        </View>;
      })}
    </View>
  </Panel>;
}

export default function StreakMap() {
  const { profile, ready, daily, today } = useApp();
  const c = usePalette();
  if (!ready) return <LaunchScreen />;
  if (!profile) return <Redirect href="/" />;
  const streak = streakProgress(daily.map(day => day.day), today);
  const { currentTitle, nextTitle, displayTitle } = streakTitleProgress(streak.longest);

  return <Screen onBack={() => router.canGoBack() ? router.back() : router.replace('/(tabs)/me')}>
    <Label accessibilityRole="header" style={styles.title}>연속 지도</Label>
    <View style={map.hero}>
      {currentTitle ? <StreakOrnament days={currentTitle.days} size={56} onDark /> :
        <View style={map.flame}><Icon name="flame" size={30} color="#F2AD8D" /></View>}
      <View style={map.heroRecord}>
        <Label accessibilityRole="header" style={map.heroTitle}>{displayTitle}</Label>
        <Label style={map.detail}>최장 연속 {streak.longest}일</Label>
      </View>
    </View>
    <RegistrationLimitPanel streakDays={streak.current} />
    <View style={map.section}>
      <Label accessibilityRole="header" style={map.heading}>연속 학습 호칭</Label>
      <Label style={styles.subtitle}>최장 연속 기록에 따라 호칭을 얻어요.</Label>
      <Panel style={map.titleList}>
        {streakTitles.map((title, index) => {
          const requirement = `연속 ${title.days}일`;
          const earned = title.days <= streak.longest;
          const titleStatus = title.days === currentTitle?.days ? '현재 호칭' : title.days === nextTitle?.days ? '다음 호칭' : '';
          return <View key={title.days} accessible
            accessibilityLabel={`${title.name}, ${requirement}, ${titleStatus || (earned ? '호칭 획득' : '미획득')}`}
            style={[map.titleRow, index > 0 && { borderTopWidth: 1, borderColor: c.border }]}>
            <View style={[map.node, { backgroundColor: earned ? c.accent : c.background, borderColor: earned ? c.accent : c.border }]}>
              <Icon name={earned ? 'check' : 'lock'} size={14} color={earned ? '#2C2B27' : c.muted} />
            </View>
            <View style={map.titleText}>
              <Label style={map.titleName}>{title.name}</Label>
              <Label style={[map.smallText, { color: c.muted }]}>{requirement}{titleStatus && ` · ${titleStatus}`}</Label>
            </View>
          </View>;
        })}
      </Panel>
    </View>
  </Screen>;
}

const map = StyleSheet.create({
  hero: { backgroundColor: '#2C2B27', borderRadius: 28, padding: 22, flexDirection: 'row', alignItems: 'center', gap: 14 },
  flame: { width: 56, height: 56, borderRadius: 28, alignItems: 'center', justifyContent: 'center', backgroundColor: '#454039' },
  heroRecord: { flex: 1, gap: 2 },
  heroTitle: { color: '#FFF8F0', fontSize: 24, lineHeight: 32, fontWeight: '700' },
  detail: { color: '#D3C8BA', fontSize: 13, lineHeight: 20 },
  quotaPanel: { padding: 0, gap: 0 },
  quotaHeader: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 16, minHeight: 68 },
  quotaHeading: { flex: 1, gap: 2 },
  quotaValue: { alignItems: 'flex-end', flexShrink: 1, gap: 2 },
  quotaCount: { fontSize: 15, lineHeight: 22, fontWeight: '700', fontVariant: ['tabular-nums'] },
  quotaTiers: { borderTopWidth: 1, paddingHorizontal: 16, paddingVertical: 8, gap: 4 },
  quotaTier: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 10, minHeight: 32, paddingVertical: 4 },
  quotaRequirement: { fontSize: 14, lineHeight: 20, flexShrink: 1 },
  section: { gap: 8 },
  heading: { fontSize: 18, lineHeight: 26, fontWeight: '700' },
  titleList: { paddingVertical: 2, paddingHorizontal: 16, gap: 0 },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 58, paddingVertical: 8 },
  node: { width: 28, height: 28, borderRadius: 14, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  titleText: { flex: 1 },
  titleName: { fontSize: 15, lineHeight: 22, fontWeight: '600' },
  smallText: { fontSize: 12, lineHeight: 16 },
});
