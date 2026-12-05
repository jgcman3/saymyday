import { useState } from 'react';
import { Platform, View } from 'react-native';
import { Redirect } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { makeRedirectUri } from 'expo-auth-session';
import Constants from 'expo-constants';
import { Button, Label, Panel, Screen, styles } from '../components/ui';
import { useApp } from '../lib/state';
import { configured, supabase } from '../lib/supabase';
import { completeOAuth } from '../lib/oauth';
import { sourceLanguages, targetLanguages, type SourceLanguage, type TargetLanguage } from '../../../../packages/contracts';
WebBrowser.maybeCompleteAuthSession();
const names = { ko: '한국어', ja: '日本語', en: 'English', ar: 'العربية' };
export default function Entry() {
  const { session, ready, profile, refresh, error } = useApp();
  const [source, setSource] = useState<SourceLanguage>('ko');
  const [target, setTarget] = useState<TargetLanguage>('en');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  if (!ready) return <Screen><Label>불러오는 중…</Label></Screen>;
  if (profile) return <Redirect href="/(tabs)" />;
  async function login(provider: 'google' | 'apple') {
    setBusy(true); setMessage('');
    try {
      const redirectTo = makeRedirectUri({ scheme: Constants.expoConfig?.extra?.scheme, path: 'auth/callback' });
      const { data, error } = await supabase.auth.signInWithOAuth({ provider, options: { redirectTo, skipBrowserRedirect: true } });
      if (error || !data.url) throw error;
      if (Platform.OS === 'web') { window.location.assign(data.url); return; }
      const result = await WebBrowser.openAuthSessionAsync(data.url, redirectTo);
      if (result.type === 'success') {
        const code = new URL(result.url).searchParams.get('code');
        if (!code) throw new Error('missing_code');
        await completeOAuth(code);
      }
    } catch { setMessage('로그인을 완료하지 못했어요. 다시 시도해 주세요.'); }
    finally { setBusy(false); }
  }
  async function onboard() {
    setBusy(true); setMessage('');
    try {
      const result = await supabase.rpc('onboard', { p_source: source, p_target: target, p_timezone: Intl.DateTimeFormat().resolvedOptions().timeZone });
      if (result.error) throw result.error;
      await refresh();
    } catch { setMessage('설정을 저장하지 못했어요. 다시 시도해 주세요.'); }
    finally { setBusy(false); }
  }
  return <Screen><View style={{ flex: 1, justifyContent: 'center', gap: 24 }}><Label style={styles.subtitle}>SAY YOUR WAY</Label><Label style={[styles.title, { fontSize: 40, lineHeight: 48 }]}>내가 쓰는 표현으로,{"\n"}나답게 유창하게.</Label><Label style={styles.subtitle}>Your phrases. Your path to fluency.</Label>
    {session ? <Panel><Label>내 언어 · 화면 언어</Label><Label style={styles.subtitle}>가입 후에는 변경할 수 없어요.</Label>{sourceLanguages.map(value => <Button key={value} title={`${source === value ? '✓ ' : ''}${names[value]}`} secondary onPress={() => { setSource(value); if (value === target) setTarget(value === 'en' ? 'ko' : 'en'); }} />)}<Label>배우고 싶은 언어</Label>{targetLanguages.filter(value => value !== source).map(value => <Button key={value} secondary title={`${target === value ? '✓ ' : ''}${names[value]}`} onPress={() => setTarget(value)} />)}<Button disabled={busy} title="이 언어로 시작하기" onPress={() => void onboard()} /></Panel> : <Panel><Button disabled={busy || !configured} title="Google로 계속하기" onPress={() => void login('google')} />{Platform.OS === 'ios' && <Button secondary disabled={busy || !configured} title="Apple로 계속하기" onPress={() => void login('apple')} />}{!configured && <Label style={styles.subtitle}>개발 연결 설정이 필요합니다. README의 로컬 실행 절차를 확인해 주세요.</Label>}</Panel>}
    {!!(message || error) && <Label accessibilityRole="alert">{message || error}</Label>}
  </View></Screen>;
}
