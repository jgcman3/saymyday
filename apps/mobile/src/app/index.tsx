import { useEffect, useState } from 'react';
import { Platform, View } from 'react-native';
import { Redirect } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import * as SecureStore from 'expo-secure-store';
import { makeRedirectUri } from 'expo-auth-session';
import Constants from 'expo-constants';
import { Button, Label, Panel, Screen, styles } from '../components/ui';
import { BrandMark, LaunchScreen } from '../components/launch-screen';
import { LearningGuide } from '../components/learning-guide';
import { useApp } from '../lib/state';
import { configured, supabase } from '../lib/supabase';
import { completeOAuth } from '../lib/oauth';
import { sourceLanguages, targetLanguages, type SourceLanguage, type TargetLanguage } from '../../../../packages/contracts';
WebBrowser.maybeCompleteAuthSession();
const names = { ko: '한국어', ja: '日本語', en: 'English', ar: 'العربية' };
const guideSeenKey = 'saymyday.learning-guide-seen';
export default function Entry() {
  const { session, ready, profile, refresh, error } = useApp();
  const [source, setSource] = useState<SourceLanguage>('ko');
  const [step, setStep] = useState<'source' | 'target'>('source');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [guideSeen, setGuideSeen] = useState<boolean | null>(null);
  const extra = Constants.expoConfig?.extra;
  const localAccount = extra?.environment === 'local' ? extra.localTestAccount : undefined;
  useEffect(() => {
    let active = true;
    async function loadGuidePreference() {
      let seen = false;
      try {
        const value = Platform.OS === 'web' ? localStorage.getItem(guideSeenKey) : await SecureStore.getItemAsync(guideSeenKey);
        seen = value === '1';
      } catch { /* Allow the guide when storage is unavailable. */ }
      if (active) setGuideSeen(seen);
    }
    void loadGuidePreference();
    return () => { active = false; };
  }, []);
  if (!ready || (!session && guideSeen === null)) return <LaunchScreen />;
  if (profile) return <Redirect href="/(tabs)/home" />;
  if (!session && !guideSeen) return <LearningGuide actionLabel="시작하기" exitLabel="건너뛰기" onAction={() => void dismissGuide()} />;

  async function dismissGuide() {
    setGuideSeen(true);
    try {
      if (Platform.OS === 'web') localStorage.setItem(guideSeenKey, '1');
      else await SecureStore.setItemAsync(guideSeenKey, '1');
    } catch { /* Continue to sign-in when storage is unavailable. */ }
  }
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
  if (session) return <Screen onBack={step === 'target' ? () => { setMessage(''); setStep('source'); } : undefined} backDisabled={busy}><View style={{ flex: 1, justifyContent: 'center', gap: 24 }}>
    <Label style={styles.subtitle}>{step === 'source' ? '1 / 2' : '2 / 2'}</Label>
    {step === 'source' ? <>
      <Label style={styles.title}>내 언어를 선택해 주세요.</Label>
      <Label style={styles.subtitle}>앱 화면에도 이 언어를 사용해요. 가입 후에는 변경할 수 없어요.</Label>
      <Panel>{sourceLanguages.map(value => <Button key={value} title={`${source === value ? '✓ ' : ''}${names[value]}`} secondary={source !== value} onPress={() => { setSource(value); setMessage(''); setStep('target'); }} />)}</Panel>
    </> : <>
      <Label style={styles.title}>어떤 언어를 배우고 싶나요?</Label>
      <Panel>{targetLanguages.filter(value => value !== source).map(value => <Button key={value} disabled={busy} secondary title={names[value]} onPress={() => void onboard(value)} />)}</Panel>
      {busy && <Label accessibilityRole="alert">시작하는 중…</Label>}
    </>}
    {!!(message || error) && <Label accessibilityRole="alert">{message || error}</Label>}
  </View></Screen>;
  return <Screen><View style={{ flex: 1, justifyContent: 'center', gap: 24 }}>
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}><BrandMark size={44} /><Label style={{ fontWeight: '700' }}>SayMyDay</Label></View>
    <Label accessibilityRole="header" style={styles.title}>로그인</Label>
    <Panel><Button disabled={busy || !configured} title="Google로 계속하기" onPress={() => void login('google')} />{Platform.OS === 'ios' && <Button secondary disabled={busy || !configured} title="Apple로 계속하기" onPress={() => void login('apple')} />}{!configured && <Label style={styles.subtitle}>개발 연결 설정이 필요합니다. README의 로컬 실행 절차를 확인해 주세요.</Label>}</Panel>
    {!session && localAccount && <Panel><Label style={styles.subtitle}>로컬 테스트 · 실제 번역이 아닌 고정 예시를 사용합니다.</Label><Button secondary disabled={busy} title="테스트 계정으로 시작" onPress={() => void loginLocal()} /></Panel>}
    {!!(message || error) && <Label accessibilityRole="alert">{message || error}</Label>}
  </View></Screen>;
}
