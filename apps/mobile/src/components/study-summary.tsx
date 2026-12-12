import { Pressable, View } from 'react-native';
import type { ComponentRef, ReactElement, Ref } from 'react';
import type { StreakTitle } from '../../../../packages/domain/progress';
import { useAppLanguage } from '../lib/app-language';
import { translateMilestone } from '../lib/translation';
import { StreakOrnament } from './achievement-ornaments';
import { Icon } from './icon';
import { Label, usePalette } from './ui';

export function StudySummary({ streak, practicedToday, streakTitle, trailing, streakRef, onStreakPress }: {
  streak: number; practicedToday: boolean; streakTitle?: StreakTitle; trailing?: ReactElement;
  streakRef?: Ref<ComponentRef<typeof View>>; onStreakPress?(): void;
}) {
  const c = usePalette();
  const { language, t } = useAppLanguage();
  const days = practicedToday ? streak : streak + 1;
  const streakText = t('연속 {days}일', { days });
  const description = [streakText, !practicedToday && t('도전'), streakTitle && translateMilestone(language, streakTitle.name)].filter(Boolean).join(', ');
  const indicator = <View accessible={!onStreakPress} accessibilityLabel={!onStreakPress ? description : undefined}
    style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
    {streakTitle ? <StreakOrnament days={streakTitle.days} /> : <Icon name="flame" size={18} color={practicedToday ? c.ink : c.muted} />}
    <Label style={{ fontSize: 14, fontWeight: '600' }}>{streakText}</Label>
    {!practicedToday && <Label style={{ fontSize: 12, color: c.muted }}>{t('도전')}</Label>}
    {onStreakPress && <Icon name="chevron" size={14} color={c.muted} />}
  </View>;
  return <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
    {onStreakPress ? <Pressable ref={streakRef} accessibilityRole="button" accessibilityLabel={`${description}, ${t('연속 지도')}`} onPress={onStreakPress}
      style={({ pressed }) => ({ minHeight: 44, justifyContent: 'center', opacity: pressed ? 0.65 : 1 })}>{indicator}</Pressable> : indicator}
    {trailing}
  </View>;
}
