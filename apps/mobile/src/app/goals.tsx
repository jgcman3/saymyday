import { JourneyArt } from '../components/journey-art';
import { StyleSheet, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { Redirect, router } from 'expo-router';
import { useAppLanguage } from '../lib/app-language';
import { useApp } from '../lib/state';
import { translateMilestone } from '../lib/translation';
import { GoalBadge } from '../components/goal-badge';
import { LaunchScreen } from '../components/launch-screen';
import { Button, Label, Screen, usePalette } from '../components/ui';
import { Icon } from '../components/icon';
import { goalProgress, streakProgress, type GoalLevel } from '../../../../packages/domain/progress';

export default function Goals() {
  const { profile, ready, catalog, daily, peak, today } = useApp();
  const { language, t } = useAppLanguage();
  const c = usePalette();
  if (!ready) return <LaunchScreen />;
  if (!profile) return <Redirect href="/" />;
  const remembered = catalog.groups.remembered.length;
  const { currentLevel, nextLevel, levels, cleared, percentage } = goalProgress(remembered, peak);
  const earnedLevel = levels[currentLevel - 1];
  const visibleLevels = levels.slice(0, nextLevel.number);
  const streak = streakProgress(daily.map(day => day.day), today);
  const badgeName = (level: GoalLevel) => level.badge === 'medal'
    ? t('레벨 {level} 메달', { level: level.number }) : translateMilestone(language, level.badgeName);

  return <Screen headerTitle={t('목표 지도')} onBack={() => router.canGoBack() ? router.back() : router.replace('/(tabs)/me')}>
    <JourneyArt scene="goal" />
    <View style={[map.hero, { backgroundColor: c.card }]}>
      <View style={map.heroTop}>
        <View style={[map.levelTag, { backgroundColor: c.selected }]}><Label style={[map.tagText, { color: c.ink }]}>{t('현재 레벨 {level}', { level: currentLevel })}</Label></View>
        <Label style={[map.heroDetail, { color: c.muted }]}>{t('배지 {count}개 획득', { count: cleared.length })}</Label>
      </View>
      <View style={map.heroContent}>
        <GoalBadge level={earnedLevel} status="earned" size={52} />
        <Label accessibilityRole="header" style={[map.heroTitle, { color: c.ink }]}>{translateMilestone(language, earnedLevel.title)}</Label>
        <Label style={[map.heroDetail, { color: c.muted }]}>{t('배지 · {name}', { name: badgeName(earnedLevel) })}</Label>
      </View>
      <View style={[map.nextGoal, { backgroundColor: c.background }]}>
        <Label style={[map.heroDetail, { color: c.muted }]}>{t('다음 목표 · 레벨 {level}', { level: nextLevel.number })}</Label>
        <Label style={[map.nextTitle, { color: c.ink }]}>{translateMilestone(language, nextLevel.title)}</Label>
        <View style={map.goalProgressRow}>
          <Label style={[map.heroDetail, { color: c.muted }]}>{t('기억한 문장 {count} / {target}', { count: remembered, target: nextLevel.target })}</Label>
          <Label style={[map.goalPercentage, { color: c.home.header.icon }]}>{percentage}%</Label>
        </View>
        <View accessibilityRole="progressbar" accessibilityLabel={t('다음 목표 진행률')}
          aria-valuemin={0} aria-valuemax={100} aria-valuenow={percentage} style={[map.progressTrack, { backgroundColor: c.control }]}>
          <View style={[map.progressFill, { width: `${percentage}%` }]} />
        </View>
      </View>
      <Button icon="arrow" title={t('오늘의 여정 이어가기')}
        onPress={() => router.dismissTo({ pathname: '/(tabs)/home', params: { resumeReview: '1' } })} />
    </View>
    <View style={map.levelsHeader}>
      <Label accessibilityRole="header" style={map.levelsHeading}>{t('나의 레벨')}</Label>
      <View style={map.inlineRow}>
        <Icon name="flame" size={16} color={c.muted} />
        <Label style={[map.detailText, { color: c.muted }]}>{t('연속 {days}일', { days: streak.current })}</Label>
      </View>
    </View>
    <View style={{ paddingTop: 12 }}>
      {visibleLevels.map((level, index) => {
        const earned = level.number <= currentLevel;
        const status = earned ? 'earned' : 'target';
        const statusLabel = t(earned ? '획득' : '도전 중');
        const targetLabel = level.target === 0 ? t('학습 시작') : t('{count}문장', { count: level.target });
        const levelNumber = t('레벨 {level}', { level: level.number });
        const levelTitle = translateMilestone(language, level.title);
        const badgeLabel = t('{name} 배지', { name: badgeName(level) });
        const right = index % 2 === 1;
        const textAlign = right ? 'right' : 'left';
        return <View key={level.target} accessible
          accessibilityLabel={`${levelNumber}, ${levelTitle}, ${targetLabel}, ${badgeLabel}, ${statusLabel}`}
          style={map.levelRow}>
          {index < visibleLevels.length - 1 && <Svg width="100%" height={164} viewBox="0 0 320 164" preserveAspectRatio="none" style={map.connector} aria-hidden>
            <Path d={right ? 'M240 0C240 82 80 82 80 164' : 'M80 0C80 82 240 82 240 164'} fill="none"
              stroke="#DBA584" strokeWidth={4} strokeDasharray={level.number === currentLevel ? '6 9' : undefined} strokeLinecap="round" />
          </Svg>}
          <View style={{ flexDirection: right ? 'row-reverse' : 'row', alignItems: 'center' }}>
            <View style={map.badgeColumn}>
              <GoalBadge level={level} status={status} />
            </View>
            <View style={[map.levelDetails, { alignItems: right ? 'flex-end' : 'flex-start' }]}>
              <Label style={[map.levelNumber, { color: c.muted }]}>{levelNumber}</Label>
              <Label style={[map.levelTitle, { textAlign }]}>{levelTitle}</Label>
              <Label style={map.levelTarget}>{targetLabel}</Label>
              <Label style={[map.detailText, { color: c.muted, textAlign }]}>{badgeLabel} · {statusLabel}</Label>
            </View>
          </View>
        </View>;
      })}
    </View>
  </Screen>;
}

const map = StyleSheet.create({
  hero: { borderRadius: 22, padding: 17, gap: 16 },
  heroTop: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  levelTag: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: 8 },
  tagText: { fontSize: 12, lineHeight: 18, fontWeight: '700' },
  heroContent: { alignItems: 'center', gap: 6 },
  heroTitle: { fontSize: 22, lineHeight: 29, fontWeight: '700', textAlign: 'center' },
  heroDetail: { fontSize: 13, lineHeight: 20 },
  nextGoal: { borderRadius: 16, padding: 14, gap: 4 },
  nextTitle: { fontSize: 17, lineHeight: 24, fontWeight: '700' },
  goalProgressRow: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 4 },
  goalPercentage: { fontSize: 13, lineHeight: 20, fontWeight: '700' },
  progressTrack: { height: 6, borderRadius: 3, overflow: 'hidden' },
  progressFill: { height: '100%', borderRadius: 3, backgroundColor: '#F2AD8D' },
  levelsHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 8 },
  levelsHeading: { fontSize: 17, lineHeight: 24, fontWeight: '700' },
  inlineRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  levelRow: { minHeight: 164 },
  connector: { position: 'absolute', top: 44 },
  badgeColumn: { width: '50%', alignItems: 'center' },
  levelDetails: { width: '50%', gap: 3, paddingHorizontal: 6 },
  levelNumber: { fontSize: 12, lineHeight: 18, fontWeight: '700' },
  levelTitle: { fontSize: 17, lineHeight: 24, fontWeight: '700' },
  levelTarget: { fontSize: 15, lineHeight: 22, fontWeight: '600' },
  detailText: { fontSize: 12, lineHeight: 18 },
});
