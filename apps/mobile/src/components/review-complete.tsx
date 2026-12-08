import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import { Pressable, View } from 'react-native';
import { Icon, type IconName } from './icon';
import { Label, usePalette } from './ui';

export function ReviewComplete({ onRestart, onCards, sentences, successes, failures, sessionId }: { sessionId: string; onRestart(): void; onCards(): void; sentences: number; successes: number; failures: number }) {
  const c = usePalette();
  const [ordinal, setOrdinal] = useState<number | null>(null);
  useEffect(() => {
    if (!sentences) return;
    let active = true;
    let timer: ReturnType<typeof setTimeout>;
    async function record() {
      try {
        const result = await supabase.rpc('complete_review', { p_session: sessionId });
        if (!active) return;
        if (result.error) throw result.error;
        setOrdinal(result.data);
      } catch { if (active) timer = setTimeout(() => void record(), 5000); }
    }
    void record();
    return () => { active = false; clearTimeout(timer); };
  }, [sessionId, sentences]);
  const actions: { title: string; label: string; icon: IconName; onPress(): void }[] = [
    { title: '다시 연습', label: '카드를 처음부터 다시 연습하기', icon: 'retry', onPress: onRestart },
    { title: '내 카드', label: '내 카드 목록으로 이동', icon: 'cards', onPress: onCards },
  ];
  return <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 24, paddingVertical: 40 }}>
    <Label style={{ fontSize: 14, color: c.muted }}>{ordinal === null ? '이번 복습' : `오늘 ${ordinal}번째 복습`}</Label>
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 20, width: '100%' }}>
      {[
        { icon: 'cards' as const, value: sentences, label: `연습한 문장 ${sentences}개` },
        { icon: 'check' as const, value: successes, label: `기억함 ${successes}회` },
        { icon: 'retry' as const, value: failures, label: `모름 ${failures}회` },
      ].map(stat => <View key={stat.icon} accessible accessibilityLabel={stat.label} style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexShrink: 1 }}>
        <Icon name={stat.icon} size={22} color={c.muted} />
        <Label style={{ fontSize: 24, lineHeight: 32, fontWeight: '600', fontVariant: ['tabular-nums'] }}>{stat.value}</Label>
      </View>)}
    </View>
    <View style={{ flexDirection: 'row', gap: 32, paddingTop: 12 }}>
      {actions.map(action => <Pressable key={action.title} accessibilityRole="button" accessibilityLabel={action.label} onPress={action.onPress} style={({ pressed }) => ({ minWidth: 76, minHeight: 88, alignItems: 'center', gap: 10, opacity: pressed ? 0.6 : 1 })}>
        <View style={{ width: 56, height: 56, borderRadius: 28, backgroundColor: c.card, borderWidth: 1, borderColor: c.border, alignItems: 'center', justifyContent: 'center' }}><Icon name={action.icon} color={c.ink} size={24} /></View>
        <Label style={{ fontSize: 12, color: c.muted }}>{action.title}</Label>
      </Pressable>)}
    </View>
  </View>;
}
