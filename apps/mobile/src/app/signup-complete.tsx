import { useState } from 'react';
import { Redirect } from 'expo-router';
import { View } from 'react-native';
import { BrandMark, LaunchScreen } from '../components/launch-screen';
import { OnboardingFrame, OnboardingTitle } from '../components/onboarding-frame';
import { Button, Label } from '../components/ui';
import { useAppLanguage } from '../lib/app-language';
import { useApp } from '../lib/state';
import { supabase } from '../lib/supabase';

export default function SignupComplete() {
  const { ready, profile, refresh } = useApp();
  const { t } = useAppLanguage();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  if (!ready) return <LaunchScreen />;
  if (!profile?.onboarding_welcome_pending || profile.account_deletion_requested_at || profile.starter_step != null) {
    return <Redirect href="/" />;
  }

  async function start() {
    if (busy) return;
    setBusy(true);
    setFailed(false);
    try {
      const result = await supabase.rpc('acknowledge_onboarding_welcome');
      if (result.error) throw result.error;
      await refresh();
    } catch { setFailed(true); }
    finally { setBusy(false); }
  }

  return <OnboardingFrame footer={<Button title={t(busy ? '준비 중…' : '시작하기')} disabled={busy} onPress={() => void start()} />}>
    <View style={{ flexGrow: 1, justifyContent: 'center', alignItems: 'center', gap: 16 }}>
      <BrandMark size={96} />
      <OnboardingTitle centered>{t('가입을 완료했어요!')}</OnboardingTitle>
      <Label style={{ textAlign: 'center' }}>{t('오늘 쓴 말부터 시작해요. 한 문장씩, 새 언어로 말하는 게 익숙해질 거예요.')}</Label>
      {failed && <Label accessibilityRole="alert">{t('설정을 저장하지 못했어요. 다시 시도해 주세요.')}</Label>}
    </View>
  </OnboardingFrame>;
}
