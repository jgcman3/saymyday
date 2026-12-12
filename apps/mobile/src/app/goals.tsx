import { StyleSheet, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { Redirect, router } from 'expo-router';
import { useAppLanguage } from '../lib/app-language';
import { useApp } from '../lib/state';
import { translateMilestone } from '../lib/translation';
import { GoalBadge } from '../components/goal-badge';
import { LaunchScreen } from '../components/launch-screen';
import { Button, Label, Panel, Screen, styles, usePalette } from '../components/ui';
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
  const streak = streakProgress(daily.map(day => day.day), today);
  const badgeName = (level: GoalLevel) => level.badge === 'medal'
    ? t('레벨 {level} 메달', { level: level.number }) : translateMilestone(language, level.badgeName);

  return <Screen onBack={() => router.canGoBack() ? router.back() : router.replace('/(tabs)/me')}>
    <Label accessibilityRole="header" style={styles.title}>{t('내 말이 되는 여정')}</Label>
    <View style={map.hero}>
      <View style={map.heroTop}>
        <View style={map.levelTag}><Label style={map.tagText}>{t('현재 레벨 {level}', { level: currentLevel })}</Label></View>
        <Label style={map.heroDetail}>{t('배지 {count}개 획득', { count: cleared.length })}</Label>
      </View>
      <View style={map.heroContent}>
        <GoalBadge level={earnedLevel} status="earned" size={80} />
        <Label accessibilityRole="header" style={map.heroTitle}>{translateMilestone(language, earnedLevel.title)}</Label>
        <Label style={map.heroDetail}>{t('배지 · {name}', { name: badgeName(earnedLevel) })}</Label>
      </View>
      <View style={map.nextGoal}>
        <Label style={map.heroDetail}>{t('다음 목표 · 레벨 {level}', { level: nextLevel.number })}</Label>
        <Label style={map.nextTitle}>{translateMilestone(language, nextLevel.title)}</Label>
        <View style={map.goalProgressRow}>
          <Label style={map.heroDetail}>{t('기억한 문장 {count} / {target}', { count: remembered, target: nextLevel.target })}</Label>
          <Label style={map.goalPercentage}>{percentage}%</Label>
        </View>
        <View accessibilityRole="progressbar" accessibilityLabel={t('다음 목표 진행률')}
          aria-valuemin={0} aria-valuemax={100} aria-valuenow={percentage} style={map.progressTrack}>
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
      {levels.map((level, index) => {
        const earned = level.number <= currentLevel;
        const status = earned ? 'earned' : level.number === nextLevel.number ? 'target' : 'locked';
        const statusLabel = t(earned ? '획득' : status === 'target' ? '도전 중' : '잠김');
        const targetLabel = level.target === 0 ? t('학습 시작') : t('{count}문장', { count: level.target });
        const levelNumber = t('레벨 {level}', { level: level.number });
        const levelTitle = translateMilestone(language, level.title);
        const badgeLabel = t('{name} 배지', { name: badgeName(level) });
        const right = index % 2 === 1;
        const textAlign = right ? 'right' : 'left';
        return <View key={level.target} accessible
          accessibilityLabel={`${levelNumber}, ${levelTitle}, ${targetLabel}, ${badgeLabel}, ${statusLabel}`}
          style={map.levelRow}>
          {index < levels.length - 1 && <Svg width="100%" height={164} viewBox="0 0 320 164" preserveAspectRatio="none" style={map.connector} aria-hidden>
            <Path d={right ? 'M240 0C240 82 80 82 80 164' : 'M80 0C80 82 240 82 240 164'} fill="none"
              stroke={earned ? '#DBA584' : c.border} strokeWidth={4} strokeDasharray={earned ? undefined : '6 9'} strokeLinecap="round" />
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
    <Panel>
      <View style={map.inlineRow}><Icon name="flag" color={c.ink} /><Label style={map.levelsHeading}>{t('나의 기록')}</Label></View>
      <Label style={[map.detailText, { color: c.muted }]}>{t('획득한 배지는 문장을 삭제한 뒤에도 목표 지도에 표시돼요.')}</Label>
      <Label style={[map.detailText, { color: c.muted }]}>{t('최장 연속 학습 {days}일', { days: streak.longest })}</Label>
    </Panel>
  </Screen>;
}

const map = StyleSheet.create({
  hero: { backgroundColor: '#2C2B27', borderRadius: 28, padding: 22, gap: 16 },
  heroTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  levelTag: { backgroundColor: '#454039', paddingHorizontal: 10, paddingVertical: 5, borderRadius: 8 },
  tagText: { color: '#F2AD8D', fontSize: 12, lineHeight: 18, fontWeight: '700' },
  heroContent: { alignItems: 'center', gap: 6 },
  heroTitle: { color: '#FFF8F0', fontSize: 26, lineHeight: 34, fontWeight: '700', textAlign: 'center' },
  heroDetail: { color: '#D3C8BA', fontSize: 13, lineHeight: 20 },
  nextGoal: { backgroundColor: '#393631', borderRadius: 16, padding: 14, gap: 4 },
  nextTitle: { color: '#FFF8F0', fontSize: 17, lineHeight: 24, fontWeight: '700' },
  goalProgressRow: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 4 },
  goalPercentage: { color: '#F2AD8D', fontSize: 13, lineHeight: 20, fontWeight: '700' },
  progressTrack: { height: 6, borderRadius: 3, backgroundColor: '#595147', overflow: 'hidden' },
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
