import { Pressable, View } from 'react-native';
import { router } from 'expo-router';
import Constants from 'expo-constants';
import { useState } from 'react';
import { useApp } from '../../lib/state';
import { supabase } from '../../lib/supabase';
import { StreakOrnament } from '../../components/achievement-ornaments';
import { Label, Panel, Screen, usePalette } from '../../components/ui';
import { Icon, type IconName } from '../../components/icon';
import { streakProgress, streakTitleProgress } from '../../../../../packages/domain/progress';
const languageNames: Record<string, string> = { ko: '한국어', en: '영어', ja: '일본어', ar: '아랍어' };
function MenuRow({ title, icon, onPress }: { title: string; icon: IconName; onPress(): void }) {
  const c = usePalette();
  return <Pressable accessibilityRole="button" accessibilityLabel={title} onPress={onPress} style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 56, opacity: pressed ? 0.5 : 1 })}><Icon name={icon} color={c.ink} size={20} /><Label style={{ flex: 1, fontSize: 15 }}>{title}</Label><Icon name="chevron" color={c.muted} size={17} /></Pressable>;
}
export default function Me() {
  const { profile, daily, today } = useApp(); const c = usePalette(); const [error, setError] = useState('');
  const { longest } = streakProgress(daily.map(day => day.day), today);
  const { currentTitle, displayTitle } = streakTitleProgress(longest);
  return <Screen>
    <Panel>
      <View accessible accessibilityLabel={`연속 학습 호칭, ${displayTitle}`} style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        {currentTitle ? <StreakOrnament days={currentTitle.days} size={36} /> :
          <View style={{ width: 36, height: 36, alignItems: 'center', justifyContent: 'center' }}>
            <Icon name="flame" size={19} color={c.muted} />
          </View>}
        <View style={{ flex: 1, gap: 2 }}>
          <Label style={{ color: c.muted, fontSize: 12, lineHeight: 18 }}>연속 학습 호칭</Label>
          <Label style={{ fontSize: 18, lineHeight: 25, fontWeight: '700' }}>{displayTitle}</Label>
        </View>
      </View>
      <View style={{ height: 1, backgroundColor: c.border }} />
      <Label style={{ color: c.muted, fontSize: 12, fontWeight: '600', letterSpacing: 1 }}>MY LANGUAGE</Label>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}><Label style={{ fontSize: 22, fontWeight: '600', lineHeight: 30 }}>{languageNames[profile?.source_language ?? '']}</Label><Icon name="arrow" color={c.muted} size={20} /><Label style={{ fontSize: 22, fontWeight: '600', lineHeight: 30 }}>{languageNames[profile?.target_language ?? '']}</Label></View>
      <Label style={{ fontSize: 12, color: c.muted }}>학습 기준 시간대 · {profile?.timezone}</Label>
    </Panel>
    <Panel style={{ paddingVertical: 6, gap: 0 }}>
      <MenuRow title="학습 가이드" icon="cards" onPress={() => router.push('/learning-guide')} />
      <View style={{ height: 1, backgroundColor: c.border }} />
      <MenuRow title="복습 단계 가이드" icon="retry" onPress={() => router.push('/review-guide')} />
      <View style={{ height: 1, backgroundColor: c.border }} />
      <MenuRow title="목표 지도" icon="flag" onPress={() => router.push('/goals')} />
      <View style={{ height: 1, backgroundColor: c.border }} />
      <MenuRow title="연속 지도" icon="flame" onPress={() => router.push('/streak-map')} />
      <View style={{ height: 1, backgroundColor: c.border }} />
      <MenuRow title="모든 문장 삭제" icon="trash" onPress={() => router.push({ pathname: '/delete-cards', params: { all: 'true' } })} />
      <View style={{ height: 1, backgroundColor: c.border }} />
      <MenuRow title="로그아웃" icon="logout" onPress={() => { void supabase.auth.signOut().then(({ error }) => { if (error) setError('로그아웃하지 못했어요. 다시 시도해 주세요.'); }); }} />
    </Panel>
    {!!error && <Label>{error}</Label>}<Label style={{ fontSize: 11, color: c.muted, textAlign: 'center' }}>SayMyDay · 개발 빌드 {Constants.expoConfig?.extra?.environment}</Label>
  </Screen>;
}
