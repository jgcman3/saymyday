import { router } from 'expo-router';
import Constants from 'expo-constants';
import { useState } from 'react';
import { useApp } from '../../lib/state';
import { supabase } from '../../lib/supabase';
import { Button, Label, Panel, Screen, styles } from '../../components/ui';
export default function Me() {
  const { profile } = useApp(); const [error, setError] = useState('');
  return <Screen><Label style={styles.title}>마이</Label><Panel><Label>내 언어 · {profile?.source_language}</Label><Label>학습 언어 · {profile?.target_language}</Label><Label style={styles.subtitle}>가입 혜택 잔여 {profile?.signup_remaining}장</Label><Label style={styles.subtitle}>학습 기준 시간대 · {profile?.timezone}</Label></Panel><Button title="목표 지도" secondary onPress={() => router.push("/goals")} /><Button title="모든 카드 삭제" secondary onPress={() => router.push({ pathname: "/delete-cards", params: { all: "true" } })} /><Button title="로그아웃" secondary onPress={() => { void supabase.auth.signOut().then(({ error }) => { if (error) setError('로그아웃하지 못했어요. 다시 시도해 주세요.'); }); }} />{!!error && <Label>{error}</Label>}<Label style={styles.subtitle}>개발 빌드 · {Constants.expoConfig?.extra?.environment}</Label></Screen>;
}
