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
  const [step, setStep] = useState<'source' | 'target'>('source');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const extra = Constants.expoConfig?.extra;
  const localAccount = extra?.environment === 'local' ? extra.localTestAccount : undefined;
  if (!ready) return <Screen><Label>불러오는 중…</Label></Screen>;
  if (profile) return <Redirect href="/(tabs)/home" />;
  async function loginLocal() {
    if (!localAccount || extra?.environment !== 'local') return;
    setBusy(true); setMessage('');
    try {
      const result = await supabase.auth.signInWithPassword(localAccount);
      if (result.error) throw result.error;
    } catch { setMessage('로컬 테스트 계정을 확인해 주세요.'); }
    finally { setBusy(false); }
  }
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
  async function onboard(target: TargetLanguage) {
    if (busy) return;
    setBusy(true); setMessage('');
    try {
      const result = await supabase.rpc('onboard', { p_source: source, p_target: target, p_timezone: Intl.DateTimeFormat().resolvedOptions().timeZone });
      if (result.error) throw result.error;
      await refresh();
    } catch { setMessage('설정을 저장하지 못했어요. 다시 시도해 주세요.'); }
    finally { setBusy(false); }
  }
  if (session) return <Screen><View style={{ flex: 1, justifyContent: 'center', gap: 24 }}>
    <Label style={styles.subtitle}>{step === 'source' ? '1 / 2' : '2 / 2'}</Label>
    {step === 'source' ? <>
      <Label style={styles.title}>내 언어를 선택해 주세요.</Label>
      <Label style={styles.subtitle}>앱 화면에도 이 언어를 사용해요. 가입 후에는 변경할 수 없어요.</Label>
      <Panel>{sourceLanguages.map(value => <Button key={value} title={`${source === value ? '✓ ' : ''}${names[value]}`} secondary={source !== value} onPress={() => { setSource(value); setMessage(''); setStep('target'); }} />)}</Panel>
    </> : <>
      <Label style={styles.title}>어떤 언어를 배우고 싶나요?</Label>
      <Panel>{targetLanguages.filter(value => value !== source).map(value => <Button key={value} disabled={busy} secondary title={names[value]} onPress={() => void onboard(value)} />)}</Panel>
      {busy && <Label accessibilityRole="alert">시작하는 중…</Label>}
      <Button secondary disabled={busy} title="이전" onPress={() => { setMessage(''); setStep('source'); }} />
    </>}
    {!!(message || error) && <Label accessibilityRole="alert">{message || error}</Label>}
  </View></Screen>;
  return <Screen><View style={{ flex: 1, justifyContent: 'center', gap: 24 }}><Label style={styles.subtitle}>SAY MY DAY</Label><Label style={[styles.title, { fontSize: 40, lineHeight: 48 }]}>늘 쓰는 말부터,{"\n"}새로운 언어로.</Label><Label style={styles.subtitle}>Your everyday words. In a new language.</Label><Label style={styles.subtitle}>매일 하는 말을 배우고 싶은 언어로 바꾸고, 반복해서 연습하세요. 익숙한 표현부터 내 말로 만들어 갑니다.</Label>
    <Panel><Button disabled={busy || !configured} title="Google로 계속하기" onPress={() => void login('google')} />{Platform.OS === 'ios' && <Button secondary disabled={busy || !configured} title="Apple로 계속하기" onPress={() => void login('apple')} />}{!configured && <Label style={styles.subtitle}>개발 연결 설정이 필요합니다. README의 로컬 실행 절차를 확인해 주세요.</Label>}</Panel>
    {!session && localAccount && <Panel><Label style={styles.subtitle}>로컬 테스트 · 실제 번역이 아닌 고정 예시를 사용합니다.</Label><Button secondary disabled={busy} title="테스트 계정으로 시작" onPress={() => void loginLocal()} /></Panel>}
    {!!(message || error) && <Label accessibilityRole="alert">{message || error}</Label>}
  </View></Screen>;
}
