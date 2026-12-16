import { useEffect, useState } from 'react';
import { Platform, StyleSheet, useColorScheme, View } from 'react-native';
import * as Apple from 'expo-apple-authentication';
import { Redirect } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { makeRedirectUri } from 'expo-auth-session';
import Constants from 'expo-constants';
import { Button, Label, styles } from '../components/ui';
import { BrandMark, LaunchScreen } from '../components/launch-screen';
import { LearningGuide } from '../components/learning-guide';
import { LegalLinks } from '../components/legal-links';
import { OnboardingFrame, OnboardingTitle } from '../components/onboarding-frame';
import { Signup } from '../components/signup';
import { useAppLanguage } from '../lib/app-language';
import { useApp } from '../lib/state';
import { configured, isExpoGo, supabase } from '../lib/supabase';
import { completeOAuth } from '../lib/oauth';
import { signInWithApple } from '../lib/apple-login';
WebBrowser.maybeCompleteAuthSession();
let guideDismissedThisLaunch = false;

export default function Entry() {
  const { session, ready, profile, refresh, error } = useApp();
  const { t } = useAppLanguage();
  const [busy, setBusy] = useState(false);
  const [appleAvailable, setAppleAvailable] = useState(false);
  const dark = useColorScheme() === 'dark';
  useEffect(() => {
    if (Platform.OS !== 'ios' || isExpoGo) return;
    void Apple.isAvailableAsync().then(setAppleAvailable).catch(() => setAppleAvailable(false));
  }, []);
  const [message, setMessage] = useState('');
  const [guideDismissed, setGuideDismissed] = useState(guideDismissedThisLaunch);
  const extra = Constants.expoConfig?.extra;
  const localAccount = extra?.environment === 'local' ? extra.localTestAccount : undefined;
  const localSignupAccount = extra?.environment === 'local' ? extra.localSignupTestAccount : undefined;

  if (!ready) return <LaunchScreen />;
  if (profile?.account_deletion_requested_at) return <Redirect href="/delete-account" />;
  if (profile?.starter_step != null) return <Redirect href="/first-sentences" />;
  if (profile?.onboarding_welcome_pending) return <Redirect href="/signup-complete" />;
  if (profile) return <Redirect href="/(tabs)/home" />;
  if (session) {
    const userId = session.user.id;
    if (!error) return <Signup key={userId} userId={userId} refresh={refresh} />;
    return <OnboardingFrame footer={<>
      {!!message && <Label accessibilityRole="alert" style={entryStyles.feedback}>{message}</Label>}
      <Button title={t('다시 시도')} disabled={busy} onPress={() => {
        setBusy(true);
        void refresh().catch(() => {}).finally(() => setBusy(false));
      }} />
      <Button secondary title={t('로그아웃')} disabled={busy} onPress={() => void supabase.auth.signOut().then(({ error }) => {
        if (error) setMessage(t('로그아웃하지 못했어요. 다시 시도해 주세요.'));
      })} />
    </>}>
      <OnboardingTitle>{t(error)}</OnboardingTitle>
    </OnboardingFrame>;
  }
  if (!guideDismissed) return <LearningGuide actionLabel={t('시작하기')} onAction={() => {
    guideDismissedThisLaunch = true;
    setGuideDismissed(true);
  }} />;

  async function loginLocal(account: { email: string; password: string }) {
    if (busy) return;
    setBusy(true); setMessage('');
    try {
      const result = await supabase.auth.signInWithPassword(account);
      if (result.error) throw result.error;
    } catch {
      setMessage(t('로컬 테스트 계정을 확인해 주세요.'));
    }
    finally { setBusy(false); }
  }
  async function login(provider: 'google' | 'apple') {
    if (busy || !configured) return;
    setBusy(true); setMessage('');
    try {
      if (provider === 'apple') {
        if (appleAvailable) await signInWithApple();
        return;
      }
      if (extra?.environment === 'local') {
        const response = await fetch(`${extra.supabaseUrl}/auth/v1/settings`, { headers: { apikey: extra.supabaseKey } });
        if (response.ok && !(await response.json()).external?.google) {
          setMessage(t('로컬 Supabase에 Google 로그인 설정이 필요해요.'));
          return;
        }
      }
      const redirectTo = makeRedirectUri({ scheme: Constants.expoConfig?.extra?.scheme, path: 'auth/callback' });
      const { data, error } = await supabase.auth.signInWithOAuth({ provider: 'google', options: { redirectTo, skipBrowserRedirect: true } });
      if (error || !data.url) throw error;
      if (Platform.OS === 'web') { window.location.assign(data.url); return; }
      const result = await WebBrowser.openAuthSessionAsync(data.url, redirectTo);
      if (result.type === 'success') {
        const code = new URL(result.url).searchParams.get('code');
        if (!code) throw new Error('missing_code');
        await completeOAuth(code);
      }
    } catch {
      setMessage(t('로그인을 완료하지 못했어요. 다시 시도해 주세요.'));
    }
    finally { setBusy(false); }
  }
  return <OnboardingFrame footer={<>
    {!!(message || error) && <Label accessibilityRole="alert" style={entryStyles.feedback}>{message || (error && t(error))}</Label>}
    {!configured && <Label style={[styles.subtitle, entryStyles.feedback]}>{t('개발 연결 설정이 필요합니다. README의 로컬 실행 절차를 확인해 주세요.')}</Label>}
    {isExpoGo ? <View style={entryStyles.testNotice}>
      <Label>{t('Expo Go에서 테스트 중이에요.')}</Label>
      <Label style={[styles.subtitle, entryStyles.feedback]}>{t('Google과 Apple 로그인은 SayMyDay 개발 앱에서 테스트할 수 있어요.')}</Label>
    </View> : <>
      {appleAvailable && <View pointerEvents={busy || !configured ? 'none' : 'auto'} style={{ opacity: busy || !configured ? 0.5 : 1 }}>
        <Apple.AppleAuthenticationButton
          buttonType={Apple.AppleAuthenticationButtonType.CONTINUE}
          buttonStyle={dark ? Apple.AppleAuthenticationButtonStyle.WHITE : Apple.AppleAuthenticationButtonStyle.BLACK}
          cornerRadius={17} style={{ width: '100%', height: 52 }}
          accessibilityState={{ disabled: busy || !configured }}
          onPress={() => void login('apple')} />
      </View>}
      <Button secondary={appleAvailable} disabled={busy || !configured} title={t('Google로 계속하기')} onPress={() => void login('google')} />
    </>}
    {localAccount && <Button secondary={!isExpoGo} disabled={busy} title={t('테스트 계정으로 시작')} onPress={() => void loginLocal(localAccount)} />}
    {localSignupAccount && <Button secondary disabled={busy} title={t('가입 테스트 시작')} onPress={() => void loginLocal(localSignupAccount)} />}
    <LegalLinks />
  </>}>
    <View style={entryStyles.brand}>
      <BrandMark size={80} />
      <Label accessibilityRole="header" style={entryStyles.tagline}>{t('늘 쓰는 말부터,\n새로운 언어로.')}</Label>
    </View>
  </OnboardingFrame>;
}

const entryStyles = StyleSheet.create({
  brand: { flexGrow: 1, justifyContent: 'center', alignItems: 'center', gap: 12, paddingVertical: 24 },
  tagline: { fontSize: 22, lineHeight: 31, fontWeight: '700', letterSpacing: -0.8, textAlign: 'center' },
  feedback: { textAlign: 'center' },
  testNotice: { alignItems: 'center', gap: 2, paddingBottom: 4 },
});
