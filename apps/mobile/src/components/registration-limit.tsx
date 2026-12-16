import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import type { RegistrationQuota } from '../../../../packages/contracts';
import { useAppLanguage } from '../lib/app-language';
import { Icon } from './icon';
import { Button, Label, Panel, styles, usePalette } from './ui';

type RegistrationQuotaStatus = {
  quota: RegistrationQuota | null | undefined;
  reload(): Promise<void>;
};

export function RegistrationLimitPanel({ streakDays, quota, remaining, dailyRemaining, reload }: RegistrationQuotaStatus & {
  streakDays: number;
  remaining?: number;
  dailyRemaining?: number;
}) {
  const c = usePalette();
  const { t } = useAppLanguage();
  const [expanded, setExpanded] = useState(false);
  const [showTiers, setShowTiers] = useState(false);

  if (!quota) return <Panel>
    <Label accessibilityRole="header" style={limit.heading}>{t('현재 등록 가능')}</Label>
    <QuotaStatus failed={quota === null} reload={reload} />
  </Panel>;

  const allowances = [
    { label: t('가입 시 제공'), detail: t('가입할 때 30문장'), remaining: quota.signup_remaining ?? 0 },
    { label: t('신규 친구 초대 제공'), detail: t('초대로 신규 가입한 친구 1명당 10문장'), remaining: quota.invite_remaining ?? 0 },
    { label: t('하루 제공'), detail: t('현재 연속 {days}일 · 하루 {count}문장', { days: streakDays, count: quota.daily_limit }), remaining: dailyRemaining ?? 0 },
  ];
  return <Panel style={limit.quotaPanel}>
    <Pressable accessibilityRole="button" accessibilityLabel={t('현재 등록 가능 {count}문장', { count: remaining ?? 0 })}
      aria-expanded={expanded} onPress={() => setExpanded(value => !value)}
      style={({ pressed }) => [limit.quotaHeader, { opacity: pressed ? 0.7 : 1 }]}>
      <Label style={limit.heading}>{t('현재 등록 가능')}</Label>
      <View style={limit.summaryValue}>
        <Label style={limit.quotaCount}>{t('{count}문장', { count: remaining ?? 0 })}</Label>
        <View style={{ transform: [{ rotate: expanded ? '-90deg' : '90deg' }] }}>
          <Icon name="chevron" size={14} color={c.muted} />
        </View>
      </View>
    </Pressable>
    {expanded && <>
      <View style={[limit.quotaTiers, { borderColor: c.border }]}>
        {allowances.map(item => <View key={item.label} style={limit.quotaTier}>
          <View style={limit.quotaHeading}>
            <Label style={limit.quotaRequirement}>{item.label}</Label>
            <Label style={[limit.smallText, { color: c.muted }]}>{item.detail}</Label>
          </View>
          <Label style={limit.quotaCount}>{t('{count}문장 남음', { count: item.remaining })}</Label>
        </View>)}
      </View>
      <View style={[limit.quotaTiers, { borderColor: c.border }]}>
        <Pressable accessibilityRole="button" aria-expanded={showTiers} onPress={() => setShowTiers(value => !value)}
          style={({ pressed }) => [limit.quotaTier, { minHeight: 44, opacity: pressed ? 0.7 : 1 }]}>
          <Label style={limit.quotaRequirement}>{t('연속 학습별 하루 제공량')}</Label>
          <View style={{ transform: [{ rotate: showTiers ? '-90deg' : '90deg' }] }}>
            <Icon name="chevron" size={14} color={c.muted} />
          </View>
        </Pressable>
        {showTiers && <StreakAllowanceRows quota={quota} />}
      </View>
    </>}
  </Panel>;
}

export function StreakRegistrationAllowance({ quota, reload }: RegistrationQuotaStatus) {
  const { t } = useAppLanguage();
  return <View style={limit.allowanceSection}>
    <Label accessibilityRole="header" style={limit.heading}>{t('연속 학습별 하루 제공량')}</Label>
    <Panel style={quota ? limit.allowancePanel : undefined}>
      {quota ? <StreakAllowanceRows quota={quota} /> : <QuotaStatus failed={quota === null} reload={reload} />}
    </Panel>
  </View>;
}

function QuotaStatus({ failed, reload }: { failed: boolean; reload(): Promise<void> }) {
  const { t } = useAppLanguage();
  return failed ? <>
    <Label accessibilityRole="alert" style={styles.subtitle}>{t('등록 가능한 문장 수를 불러오지 못했어요.')}</Label>
    <Button title={t('다시 시도')} secondary onPress={() => void reload()} />
  </> : <Label accessibilityLiveRegion="polite" style={styles.subtitle}>{t('등록 가능한 문장 수를 확인하고 있어요.')}</Label>;
}

function StreakAllowanceRows({ quota }: { quota: RegistrationQuota }) {
  const c = usePalette();
  const { t } = useAppLanguage();
  return <>{quota.tiers.map(tier => {
    const requirement = tier.streak_days ? t('연속 {days}일부터', { days: tier.streak_days }) : t('기본');
    const current = tier.daily_limit === quota.daily_limit;
    return <View key={tier.streak_days} accessible
      accessibilityLabel={`${requirement}, ${t('하루 {count}문장', { count: tier.daily_limit })}${current ? `, ${t('오늘 제공')}` : ''}`} style={limit.quotaTier}>
      <Label style={limit.quotaRequirement}>{requirement}</Label>
      <View style={limit.quotaValue}>
        <Label style={[limit.quotaCount, { color: current ? c.ink : c.muted }]}>{t('{count}문장', { count: tier.daily_limit })}</Label>
        {current && <Label style={[limit.smallText, { color: c.muted }]}>{t('오늘 제공')}</Label>}
      </View>
    </View>;
  })}</>;
}

const limit = StyleSheet.create({
  allowanceSection: { gap: 8 },
  allowancePanel: { paddingHorizontal: 16, paddingVertical: 8, gap: 4 },
  quotaPanel: { padding: 0, gap: 0 },
  quotaHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, paddingHorizontal: 16, paddingVertical: 12, minHeight: 52 },
  summaryValue: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  quotaHeading: { flex: 1, gap: 2 },
  quotaValue: { alignItems: 'flex-end', flexShrink: 1, gap: 2 },
  quotaCount: { fontSize: 15, lineHeight: 22, fontWeight: '700', fontVariant: ['tabular-nums'] },
  quotaTiers: { borderTopWidth: 1, paddingHorizontal: 16, paddingVertical: 8, gap: 4 },
  quotaTier: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 10, minHeight: 32, paddingVertical: 4 },
  quotaRequirement: { fontSize: 14, lineHeight: 20, flexShrink: 1 },
  heading: { fontSize: 15, lineHeight: 22, fontWeight: '600', flexShrink: 1 },
  smallText: { fontSize: 12, lineHeight: 16 },
});
