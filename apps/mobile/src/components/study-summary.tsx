import { Pressable, View } from 'react-native';
import type { ComponentRef, Ref } from 'react';
import type { StreakTitle } from '../../../../packages/domain/progress';
import { useAppLanguage } from '../lib/app-language';
import { translateMilestone } from '../lib/translation';
import { StreakOrnament } from './achievement-ornaments';
import { Icon } from './icon';
import { Label, usePalette } from './ui';

export function StudySummary({ streak, practicedToday, streakTitle, compact = false, streakRef, onStreakPress }: {
  streak: number; practicedToday: boolean; streakTitle?: StreakTitle; compact?: boolean;
  streakRef?: Ref<ComponentRef<typeof View>>; onStreakPress?(): void;
}) {
  const c = usePalette();
  const { language, t } = useAppLanguage();
  const days = compact || practicedToday ? streak : streak + 1;
  const streakText = t('연속 {days}일', { days });
  const description = [streakText, !compact && !practicedToday && t('도전'), streakTitle && translateMilestone(language, streakTitle.name)].filter(Boolean).join(', ');
  const indicator = <View accessible={!onStreakPress} accessibilityLabel={!onStreakPress ? description : undefined}
    style={[{ flexDirection: 'row', alignItems: 'center', gap: compact ? 3 : 6 }, compact && { paddingHorizontal: 6 }]}>
    {streakTitle && !compact ? <StreakOrnament days={streakTitle.days} /> :
      <Icon name="flame" size={compact ? 15 : 18} color={compact ? c.home.header.icon : practicedToday ? c.ink : c.muted} />}
    <Label style={{ flexShrink: compact ? 1 : undefined, fontSize: compact ? 12 : 14, lineHeight: compact ? 15 : 24,
      fontWeight: '600', color: compact ? c.home.header.ink : c.ink }}>{compact ? t('{days}일', { days }) : streakText}</Label>
    {!compact && !practicedToday && <Label style={{ fontSize: 12, lineHeight: 24, color: c.muted }}>{t('도전')}</Label>}
    {onStreakPress && !compact && <Icon name="chevron" size={14} color={c.muted} />}
  </View>;
  return onStreakPress ? <Pressable ref={streakRef} accessibilityRole="button" accessibilityLabel={`${description}, ${t('연속 지도')}`} onPress={onStreakPress}
    style={({ pressed }) => ({ minWidth: 44, minHeight: 44, flexShrink: 1, justifyContent: 'center', opacity: pressed ? 0.65 : 1 })}>
    {indicator}
  </Pressable> : indicator;
}
