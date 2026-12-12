import { useState } from 'react';
import { Platform, Share, StyleSheet, TextInput } from 'react-native';
import { Redirect, router } from 'expo-router';
import type { Profile } from '../../../../packages/contracts';
import { LaunchScreen } from '../components/launch-screen';
import { Button, Label, Panel, Screen, styles, usePalette } from '../components/ui';
import { friendInviteCode, inviteCodeError } from '../lib/friend-invite';
import { useAppLanguage } from '../lib/app-language';
import { useApp } from '../lib/state';
import { supabase } from '../lib/supabase';

function backToFriends() {
  if (router.canGoBack()) router.back();
  else router.replace('/friends');
}

export default function FriendInvite() {
  const { profile, ready } = useApp();
  if (!ready) return <LaunchScreen />;
  if (!profile || profile.starter_step != null || profile.onboarding_welcome_pending || profile.account_deletion_requested_at) {
    return <Redirect href="/" />;
  }
  return <InviteForm key={profile.id} profile={profile} />;
}

function InviteForm({ profile }: { profile: Profile }) {
  const c = usePalette();
  const { t } = useAppLanguage();
  const { refresh } = useApp();
  const [ownCode, setOwnCode] = useState(profile.friend_invite_code ?? null);
  const [received, setReceived] = useState('');
  const [busy, setBusy] = useState<'create' | 'accept' | 'share' | null>(null);
  const [message, setMessage] = useState('');

  const inputStyle = [inviteStyles.input, { borderColor: c.border, color: c.ink }];

  async function createInvite() {
    if (busy) return;
    setBusy('create'); setMessage('');
    try {
      const { data, error } = await supabase.rpc('prepare_friend_invite');
      const code = friendInviteCode(data);
      if (error || !code) throw new Error('invite_unavailable');
      setOwnCode(code);
      void refresh().catch(() => {});
    } catch { setMessage(t('연결을 확인하고 다시 시도해 주세요.')); }
    finally { setBusy(null); }
  }

  async function shareCode() {
    if (!ownCode || busy) return;
    setBusy('share'); setMessage('');
    try {
      if (Platform.OS === 'web') {
        await navigator.clipboard.writeText(ownCode);
        setMessage(t('초대 코드를 복사했어요.'));
      } else {
        await Share.share({ message: ownCode });
      }
    } catch { setMessage(t('초대 코드를 선택해 복사해 주세요.')); }
    finally { setBusy(null); }
  }

  async function acceptInvite() {
    if (busy) return;
    const code = friendInviteCode(received);
    if (!code) { setMessage(t('받은 초대 코드를 확인해 주세요.')); return; }
    setBusy('accept'); setMessage('');
    try {
      const { data, error } = await supabase.rpc('accept_friend_invite', { p_code: code });
      if (error) { setMessage(t(inviteCodeError(error.message) ?? '연결을 확인하고 다시 시도해 주세요.')); return; }
      if (data === false) { setMessage(t('이미 친구로 연결되어 있어요.')); return; }
      await refresh().catch(() => {});
      router.dismissTo('/friends');
    } catch { setMessage(t('연결을 확인하고 다시 시도해 주세요.')); }
    finally { setBusy(null); }
  }

  return <Screen onBack={backToFriends} backDisabled={Boolean(busy)}>
    <Label accessibilityRole="header" style={styles.title}>{t('친구 초대')}</Label>
    <Panel style={inviteStyles.panel}>
      <Label accessibilityRole="header" style={inviteStyles.sectionTitle}>{t('내 초대 코드')}</Label>
      <Label style={styles.subtitle}>{t('친구가 이 코드로 처음 가입하면 문장 등록 10개를 받아요.')}</Label>
      {ownCode && <>
        <Label selectable style={[inviteStyles.code, { backgroundColor: c.background }]}>{ownCode}</Label>
        <Button title={t(Platform.OS === 'web' ? '초대 코드 복사' : '초대 코드 공유')} icon="arrow" disabled={Boolean(busy)} onPress={() => void shareCode()} />
      </>}
      {!ownCode && <Button title={t('초대 코드 만들기')} disabled={Boolean(busy)} onPress={() => void createInvite()} />}
    </Panel>
    <Panel style={inviteStyles.panel}>
      <Label accessibilityRole="header" style={inviteStyles.sectionTitle}>{t('받은 초대')}</Label>
      <TextInput accessibilityLabel={t('받은 초대 코드')} value={received} editable={!busy} onChangeText={setReceived}
        autoCapitalize="none" autoCorrect={false} maxLength={80} placeholder={t('초대 코드')}
        placeholderTextColor={c.muted} style={inputStyle} />
      <Button title={t('친구 추가')} secondary disabled={!received.trim() || Boolean(busy)} onPress={() => void acceptInvite()} />
    </Panel>
    {!!message && <Label accessibilityLiveRegion="polite">{message}</Label>}
  </Screen>;
}

const inviteStyles = StyleSheet.create({
  panel: { gap: 12, padding: 16 },
  sectionTitle: { fontSize: 16, lineHeight: 22, fontWeight: '700' },
  input: { minHeight: 48, paddingHorizontal: 12, borderWidth: 1, borderRadius: 12, fontSize: 15 },
  code: { padding: 12, borderRadius: 12, fontSize: 13, lineHeight: 19, textAlign: 'center', fontVariant: ['tabular-nums'] },
});
