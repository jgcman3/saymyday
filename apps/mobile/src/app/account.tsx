import { useState } from 'react';
import { Redirect, router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';
import { Icon, type IconName } from '../components/icon';
import { LaunchScreen } from '../components/launch-screen';
import { LegalLinks } from '../components/legal-links';
import { Label, Panel, Screen, usePalette } from '../components/ui';
import { useAiConsent } from '../lib/ai-consent';
import { useAppLanguage } from '../lib/app-language';
import { languageNames } from '../lib/language-names';
import { useApp } from '../lib/state';
import { supabase } from '../lib/supabase';

function AccountAction({ title, icon, onPress, disabled }: {
  title: string; icon: IconName; onPress(): void; disabled?: boolean;
}) {
  const c = usePalette();
  return <Pressable accessibilityRole="button" disabled={disabled} onPress={onPress}
    style={({ pressed }) => [styles.row, { opacity: pressed || disabled ? 0.5 : 1 }]}>
    <Icon name={icon} size={17} color={icon === 'trash' ? c.reviewButton.failure.ink : c.muted} />
    <Label style={{ flex: 1, fontSize: 15, fontWeight: '600' }}>{title}</Label>
    <Icon name="chevron" size={15} color={c.muted} />
  </Pressable>;
}

export default function Account() {
  const { profile, ready } = useApp();
  const c = usePalette();
  const { t } = useAppLanguage();
  const consent = useAiConsent();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  if (!ready) return <LaunchScreen />;
  if (!profile) return <Redirect href="/" />;
  async function signOut() {
    setBusy(true);
    try {
      const { error } = await supabase.auth.signOut();
      if (error) throw error;
      router.replace('/');
    } catch {
      setFailed(true);
      setBusy(false);
    }
  }
  return <Screen headerTitle={t('계정 관리')} onBack={() => router.canGoBack() ? router.back() : router.replace('/(tabs)/me')}>
    <Panel style={{ gap: 6 }}>
      <Label style={{ fontWeight: '600' }}>{profile.friend_name} · {t(languageNames[profile.source_language])} → {t(languageNames[profile.target_language])}</Label>
      <Label style={{ color: c.muted, fontSize: 13 }}>{t('학습 기준 시간대')} · {profile.timezone}</Label>
      <View style={{ height: StyleSheet.hairlineWidth, backgroundColor: c.border }} />
      <AccountAction title={t('로그아웃')} icon="logout" disabled={busy} onPress={() => void signOut()} />
      {failed && <Label accessibilityRole="alert">{t('로그아웃하지 못했어요. 다시 시도해 주세요.')}</Label>}
    </Panel>
    <Panel style={styles.group}>
      <AccountAction icon="mic" title={t(consent.allowed ? 'OpenAI 전송 동의 철회' : 'OpenAI 전송 동의하기')}
        disabled={busy} onPress={async () => {
          setBusy(true);
          try { await (consent.allowed ? consent.revoke() : consent.request()); }
          finally { setBusy(false); }
        }} />
      <LegalLinks />
    </Panel>
    <Panel style={styles.group}>
      <AccountAction title={t('모든 문장 삭제')} icon="trash" disabled={busy}
        onPress={() => router.push({ pathname: '/delete-cards', params: { all: 'true' } })} />
      <View style={{ height: StyleSheet.hairlineWidth, backgroundColor: c.border }} />
      <AccountAction title={t('계정 탈퇴')} icon="trash" disabled={busy} onPress={() => router.push('/delete-account')} />
    </Panel>
  </Screen>;
}

const styles = StyleSheet.create({
  group: { gap: 0, paddingVertical: 5 },
  row: { flexDirection: 'row', minHeight: 48, gap: 10, alignItems: 'center' },
});
