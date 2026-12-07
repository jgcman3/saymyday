import { Pressable, View } from 'react-native';
import { router } from 'expo-router';
import Constants from 'expo-constants';
import { useState } from 'react';
import { useApp } from '../../lib/state';
import { supabase } from '../../lib/supabase';
import { Label, Panel, Screen, styles, usePalette } from '../../components/ui';
import { Icon, type IconName } from '../../components/icon';
const languageNames: Record<string, string> = { ko: '한국어', en: '영어', ja: '일본어', ar: '아랍어' };
function MenuRow({ title, icon, onPress }: { title: string; icon: IconName; onPress(): void }) {
  const c = usePalette();
  return <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 56, opacity: pressed ? 0.5 : 1 })}><Icon name={icon} color={c.ink} size={20} /><Label style={{ flex: 1, fontSize: 15 }}>{title}</Label><Icon name="chevron" color={c.muted} size={17} /></Pressable>;
}
export default function Me() {
  const { profile } = useApp(); const c = usePalette(); const [error, setError] = useState('');
  return <Screen>
    <View style={{ gap: 6 }}><Label style={styles.title}>마이</Label><Label style={{ color: c.muted, fontSize: 14 }}>나에게 맞는 학습의 시작</Label></View>
    <Panel>
      <Label style={{ color: c.muted, fontSize: 12, fontWeight: '600', letterSpacing: 1 }}>MY LANGUAGE</Label>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}><Label style={{ fontSize: 22, fontWeight: '600', lineHeight: 30 }}>{languageNames[profile?.source_language ?? '']}</Label><Icon name="arrow" color={c.muted} size={20} /><Label style={{ fontSize: 22, fontWeight: '600', lineHeight: 30 }}>{languageNames[profile?.target_language ?? '']}</Label></View>
      <View style={{ height: 1, backgroundColor: c.border, marginVertical: 4 }} />
      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}><Label style={{ fontSize: 14, color: c.muted }}>가입 혜택 잔여</Label><Label style={{ fontSize: 14, fontWeight: '600' }}>{profile?.signup_remaining}장</Label></View>
      <Label style={{ fontSize: 12, color: c.muted }}>학습 기준 시간대 · {profile?.timezone}</Label>
    </Panel>
    <Panel style={{ paddingVertical: 6, gap: 0 }}><MenuRow title="목표 지도" icon="flag" onPress={() => router.push('/goals')} /><View style={{ height: 1, backgroundColor: c.border }} /><MenuRow title="모든 카드 삭제" icon="trash" onPress={() => router.push({ pathname: '/delete-cards', params: { all: 'true' } })} /><View style={{ height: 1, backgroundColor: c.border }} /><MenuRow title="로그아웃" icon="logout" onPress={() => { void supabase.auth.signOut().then(({ error }) => { if (error) setError('로그아웃하지 못했어요. 다시 시도해 주세요.'); }); }} /></Panel>
    {!!error && <Label>{error}</Label>}<Label style={{ fontSize: 11, color: c.muted, textAlign: 'center' }}>SayMyDay · 개발 빌드 {Constants.expoConfig?.extra?.environment}</Label>
  </Screen>;
}
