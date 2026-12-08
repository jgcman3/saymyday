import { View } from 'react-native';
import { Icon } from './icon';
import type { StudyEvent } from '../../../../packages/domain';
import { Label, usePalette } from './ui';

function dayLabel(day: string, today: string) {
  const days = Math.round((Date.parse(`${today}T00:00:00Z`) - Date.parse(`${day}T00:00:00Z`)) / 86_400_000);
  return days === 0 ? '오늘' : days === 1 ? '어제' : days > 1 ? `${days}일 전` : day;
}

export function CardHistory({ events, today }: { events: readonly StudyEvent[]; today: string }) {
  const c = usePalette();
  const recent = [...new Map(events.map(event => [event.id, event])).values()].slice(-3).reverse();
  if (!recent.length) return <Label style={{ fontSize: 12, color: c.muted }}>아직 학습 이력이 없어요.</Label>;
  return <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 14 }}>
    {recent.map(event => <View key={event.id} accessible accessibilityLabel={`${dayLabel(event.day, today)} ${event.success ? '성공' : '실패'}${event.exposed ? ', 정답 확인 후' : ''}`} style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
      <Icon name={event.success ? 'check' : 'cross'} size={14} color={c.muted} />
      <Label style={{ fontSize: 12, color: c.muted }}>{dayLabel(event.day, today)}</Label>
    </View>)}
  </View>;
}
