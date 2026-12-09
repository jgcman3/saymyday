import { View } from 'react-native';
import type { StoredStudyEvent } from '../../../../packages/contracts';
import { summarizeStudyEvents } from '../../../../packages/domain';
import { Icon } from './icon';
import { Label, usePalette } from './ui';

export function CardHistory({ events }: { events: readonly StoredStudyEvent[] }) {
  const c = usePalette();
  const recent = summarizeStudyEvents(events).days.slice(-3).reverse();
  if (!recent.length) return <Label style={{ fontSize: 12, color: c.muted }}>아직 학습 이력이 없어요.</Label>;
  return <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 14 }}>
    {recent.map(({ first: event }) => {
      const [year, month, day] = event.day.split('-').map(Number);
      const spokenAfterReveal = event.success && event.exposed && event.spoken === true;
      const icon = spokenAfterReveal ? 'triangle' : event.success ? 'check' : 'cross';
      const result = event.success ? '성공' : '실패';
      const label = `${year}년 ${month}월 ${day}일 첫 시도 ${spokenAfterReveal ? '정답 확인 후 말하기 ' : ''}${result}`;
      return <View key={event.day} accessible accessibilityLabel={label} style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
        <Icon name={icon} size={14} color={c.muted} />
        <Label style={{ fontSize: 12, color: c.muted, fontVariant: ['tabular-nums'] }}>{month}/{day}</Label>
      </View>;
    })}
  </View>;
}
