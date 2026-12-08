import { View } from 'react-native';
import { Icon } from './icon';
import { Label, usePalette } from './ui';

export function StudySummary({ streak, practicedToday, completed }: { streak: number; practicedToday: boolean; completed: number }) {
  const c = usePalette();
  const days = practicedToday ? streak : streak + 1;
  return <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 16 }}>
    <View accessible accessibilityLabel={`${days}일째 연속 학습${practicedToday ? '' : ' 도전'}`} style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
      <Icon name="flame" size={18} color={practicedToday ? c.ink : c.muted} />
      <Label style={{ fontSize: 14, fontWeight: '600' }}>{days}일</Label>
      {!practicedToday && <Label style={{ fontSize: 12, color: c.muted }}>도전</Label>}
    </View>
    <View accessible accessibilityLabel={`오늘 첫 시도 성공 ${completed}문장`} style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
      <Icon name="check" size={18} color={c.muted} />
      <Label style={{ fontSize: 14, fontWeight: '600' }}>{completed}<Label style={{ fontSize: 12, fontWeight: '400', color: c.muted }}> 문장</Label></Label>
    </View>
  </View>;
}
