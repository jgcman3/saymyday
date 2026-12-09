import { Pressable, View } from 'react-native';
import type { ReactElement } from 'react';
import { Icon } from './icon';
import { Label, usePalette } from './ui';

export function StudySummary({ streak, practicedToday, trailing, onStreakPress }: {
  streak: number; practicedToday: boolean; trailing?: ReactElement; onStreakPress?(): void;
}) {
  const c = usePalette();
  const days = practicedToday ? streak : streak + 1;
  const description = `${days}일째 연속 학습${practicedToday ? '' : ' 도전'}`;
  const indicator = <View accessible={!onStreakPress} accessibilityLabel={!onStreakPress ? description : undefined}
    style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
    <Icon name="flame" size={18} color={practicedToday ? c.ink : c.muted} />
    <Label style={{ fontSize: 14, fontWeight: '600' }}>연속 {days}일</Label>
    {!practicedToday && <Label style={{ fontSize: 12, color: c.muted }}>도전</Label>}
    {onStreakPress && <Icon name="chevron" size={14} color={c.muted} />}
  </View>;
  return <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 16 }}>
    {onStreakPress ? <Pressable accessibilityRole="button" accessibilityLabel={`${description}, 연속 지도`} onPress={onStreakPress}
      style={({ pressed }) => ({ minHeight: 44, justifyContent: 'center', opacity: pressed ? 0.65 : 1 })}>{indicator}</Pressable> : indicator}
    {trailing}
  </View>;
}
