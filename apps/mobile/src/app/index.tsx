import { useEffect, useState } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import { Redirect } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { makeRedirectUri } from 'expo-auth-session';
import Constants from 'expo-constants';
import { Button, Label, styles } from '../components/ui';
import { BrandMark, LaunchScreen } from '../components/launch-screen';
import { LearningGuide } from '../components/learning-guide';
import { OnboardingFrame } from '../components/onboarding-frame';
import { Signup } from '../components/signup';
import { useAppLanguage } from '../lib/app-language';
import { useApp } from '../lib/state';
import { configured, isExpoGo, supabase } from '../lib/supabase';
import { completeOAuth } from '../lib/oauth';
import { pendingFriendInvite } from '../lib/friend-invite';
WebBrowser.maybeCompleteAuthSession();
let guideDismissedThisLaunch = false;
export default function Entry() {
  const { session, ready, profile, refresh, error } = useApp();
  const { t } = useAppLanguage();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [guideDismissed, setGuideDismissed] = useState(guideDismissedThisLaunch);
  const [invite, setInvite] = useState<string | null>();
  const extra = Constants.expoConfig?.extra;
  const localAccount = extra?.environment === 'local' ? extra.localTestAccount : undefined;
  useEffect(() => {
    let active = true;
    void pendingFriendInvite().then(code => { if (active) setInvite(code); });
    return () => { active = false; };
  }, []);
  if (!ready || invite === undefined) return <LaunchScreen />;
  if (profile?.account_deletion_requested_at) return <Redirect href="/delete-account" />;
  if (profile?.starter_step != null) return <Redirect href="/first-sentences" />;
  if (profile?.onboarding_welcome_pending) return <Redirect href="/signup-complete" />;
  if (profile) return <Redirect href={invite ? { pathname: '/friend-invite', params: { invite } } : '/(tabs)/home'} />;
  if (session) return <Signup key={session.user.id} userId={session.user.id} refresh={refresh} />;
  if (!guideDismissed) return <LearningGuide actionLabel={t('시작하기')} exitLabel={t('건너뛰기')} onAction={() => {
    guideDismissedThisLaunch = true;
    setGuideDismissed(true);
  }} />;

  async function loginLocal() {
    if (!localAccount || extra?.environment !== 'local') return;
    setBusy(true); setMessage('');
    try {
      const result = await supabase.auth.signInWithPassword(localAccount);
      if (result.error) throw result.error;
    } catch { setMessage(t('로컬 테스트 계정을 확인해 주세요.')); }
    finally { setBusy(false); }
  }
  async function login(provider: 'google' | 'apple') {
    setBusy(true); setMessage('');
    try {
      if (extra?.environment === 'local' && provider === 'google') {
        const response = await fetch(`${extra.supabaseUrl}/auth/v1/settings`, { headers: { apikey: extra.supabaseKey } });
        if (response.ok && !(await response.json()).external?.google) {
          setMessage(t('로컬 Supabase에 Google 로그인 설정이 필요해요.'));
          return;
        }
      }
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
    } catch { setMessage(t('로그인을 완료하지 못했어요. 다시 시도해 주세요.')); }
    finally { setBusy(false); }
  }
  return <OnboardingFrame footer={<>
    {!!(message || error) && <Label accessibilityRole="alert" style={entryStyles.feedback}>{message || (error && t(error))}</Label>}
    {!configured && <Label style={[styles.subtitle, entryStyles.feedback]}>{t('개발 연결 설정이 필요합니다. README의 로컬 실행 절차를 확인해 주세요.')}</Label>}
    {isExpoGo ? <View style={entryStyles.testNotice}>
      <Label>{t('Expo Go에서 테스트 중이에요.')}</Label>
      <Label style={[styles.subtitle, entryStyles.feedback]}>{t('Google과 Apple 로그인은 SayMyDay 개발 앱에서 테스트할 수 있어요.')}</Label>
    </View> : <>
      <Button disabled={busy || !configured} title={t('Google로 계속하기')} onPress={() => void login('google')} />
      {Platform.OS === 'ios' && <Button secondary disabled={busy || !configured} title={t('Apple로 계속하기')} onPress={() => void login('apple')} />}
    </>}
    {localAccount && <Button secondary disabled={busy} title={t('테스트 계정으로 시작')} onPress={() => void loginLocal()} />}
  </>}>
    <View style={entryStyles.brand}>
      <BrandMark size={120} />
      <Label accessibilityRole="header" style={entryStyles.name}>SayMyDay</Label>
      <Label style={entryStyles.tagline}>{t('늘 쓰는 말부터,\n새로운 언어로.')}</Label>
    </View>
  </OnboardingFrame>;
}

const entryStyles = StyleSheet.create({
  brand: { flexGrow: 1, justifyContent: 'center', alignItems: 'center', gap: 12, paddingVertical: 24 },
  name: { fontSize: 34, lineHeight: 42, letterSpacing: -1.1, fontWeight: '700', textAlign: 'center' },
  tagline: { fontSize: 17, lineHeight: 25, textAlign: 'center' },
  feedback: { textAlign: 'center' },
  testNotice: { alignItems: 'center', gap: 2, paddingBottom: 4 },
});
