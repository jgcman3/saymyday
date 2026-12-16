import { JourneyArt } from '../components/journey-art';
import { StyleSheet, View } from 'react-native';
import { Redirect, router } from 'expo-router';
import { streakProgress, streakTitleProgress, streakTitles } from '../../../../packages/domain/progress';
import { StreakOrnament } from '../components/achievement-ornaments';
import { Icon } from '../components/icon';
import { LaunchScreen } from '../components/launch-screen';
import { StreakRegistrationAllowance } from '../components/registration-limit';
import { Label, Panel, Screen, styles, usePalette } from '../components/ui';
import { useAppLanguage } from '../lib/app-language';
import { useRegistrationQuota } from '../lib/registration-quota';
import { useApp } from '../lib/state';
import { translateMilestone } from '../lib/translation';

export default function StreakMap() {
  const { profile, ready, daily, today } = useApp();
  const { language, t } = useAppLanguage();
  const c = usePalette();
  const { quota, reload } = useRegistrationQuota();
  if (!ready) return <LaunchScreen />;
  if (!profile) return <Redirect href="/" />;
  const streak = streakProgress(daily.map(day => day.day), today);
  const { currentTitle, nextTitle, displayTitle } = streakTitleProgress(streak.longest);
  const visibleTitles = streakTitles.filter(title => title.days <= streak.longest || title === nextTitle);

  return <Screen headerTitle={t('연속 지도')} onBack={() => router.canGoBack() ? router.back() : router.replace('/(tabs)/me')}>
    <JourneyArt scene="streak" />
    <Panel style={map.hero}>
      <View style={map.record}>
        {currentTitle ? <StreakOrnament days={currentTitle.days} size={48} /> :
          <View style={map.flame}><Icon name="flame" size={30} color="#F2AD8D" /></View>}
        <View style={map.heroRecord}>
          <Label style={[map.detail, { color: c.muted }]}>{t(currentTitle ? '현재 칭호' : '연속 학습 칭호')}</Label>
          <Label accessibilityRole="header" style={map.heroTitle}>{translateMilestone(language, displayTitle)}</Label>
          <Label style={[map.detail, { color: c.muted }]}>
            {t('연속 {days}일', { days: streak.current })} · {t('최장 연속 {days}일', { days: streak.longest })}
          </Label>
        </View>
      </View>
      {nextTitle && <View style={[map.next, { backgroundColor: c.background }]}>
        <Label style={[map.detail, { color: c.muted }]}>{t('다음 칭호')} · {t('연속 {days}일', { days: nextTitle.days })}</Label>
        <Label accessibilityRole="header" style={map.nextName}>{translateMilestone(language, nextTitle.name)}</Label>
        <Label style={[map.detail, { color: c.home.header.icon }]}>{t('다음 칭호까지 {days}일', { days: nextTitle.days - streak.current })}</Label>
        <View accessibilityRole="progressbar" accessibilityLabel={t('다음 칭호')}
          aria-valuemin={0} aria-valuemax={nextTitle.days} aria-valuenow={streak.current}
          style={[map.track, { backgroundColor: c.control }]}>
          <View style={[map.fill, { width: `${streak.current * 100 / nextTitle.days}%` }]} />
        </View>
      </View>}
    </Panel>
    <StreakRegistrationAllowance quota={quota} reload={reload} />
    <View style={map.section}>
      <Label accessibilityRole="header" style={map.heading}>{t('연속 학습 칭호')}</Label>
      <Label style={styles.subtitle}>{t('최장 연속 기록에 따라 칭호를 얻어요.')}</Label>
      <Panel style={map.titleList}>
        {visibleTitles.map((title, index) => {
          const requirement = t('연속 {days}일', { days: title.days });
          const earned = title.days <= streak.longest;
          const name = translateMilestone(language, title.name);
          const titleStatus = title.days === currentTitle?.days ? t('현재 칭호') : earned ? '' : t('다음 칭호');
          return <View key={title.days} accessible
            accessibilityLabel={`${name}, ${requirement}, ${titleStatus || t('칭호 획득')}`}
            style={[map.titleRow, index > 0 && { borderTopWidth: 1, borderColor: c.border }]}>
            <View style={[map.node, { backgroundColor: earned ? c.accent : c.background, borderColor: earned ? c.accent : c.border }]}>
              <Icon name={earned ? 'check' : 'lock'} size={14} color={earned ? '#2C2B27' : c.muted} />
            </View>
            <View style={map.titleText}>
              <Label style={map.titleName}>{name}</Label>
              <Label style={[map.smallText, { color: c.muted }]}>{requirement}{titleStatus && ` · ${titleStatus}`}</Label>
            </View>
          </View>;
        })}
      </Panel>
    </View>
  </Screen>;
}

const map = StyleSheet.create({
  hero: { gap: 16 },
  record: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  flame: { width: 56, height: 56, borderRadius: 28, alignItems: 'center', justifyContent: 'center', backgroundColor: '#454039' },
  heroRecord: { flex: 1, gap: 2 },
  heroTitle: { fontSize: 21, lineHeight: 32, fontWeight: '700' },
  detail: { fontSize: 13, lineHeight: 20 },
  next: { borderRadius: 16, padding: 14, gap: 4 },
  nextName: { fontSize: 17, lineHeight: 24, fontWeight: '700' },
  track: { height: 6, borderRadius: 3, overflow: 'hidden' },
  fill: { height: '100%', borderRadius: 3, backgroundColor: '#F2AD8D' },
  section: { gap: 8 },
  heading: { fontSize: 18, lineHeight: 26, fontWeight: '700' },
  titleList: { paddingVertical: 2, paddingHorizontal: 16, gap: 0 },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 58, paddingVertical: 8 },
  node: { width: 28, height: 28, borderRadius: 14, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  titleText: { flex: 1 },
  titleName: { fontSize: 15, lineHeight: 22, fontWeight: '600' },
  smallText: { fontSize: 12, lineHeight: 16 },
});
