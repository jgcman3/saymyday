import { useEffect, useState } from 'react';
import { Platform, Share, StyleSheet, TextInput } from 'react-native';
import { Redirect, router, useLocalSearchParams } from 'expo-router';
import * as Linking from 'expo-linking';
import type { Profile } from '../../../../packages/contracts';
import { LaunchScreen } from '../components/launch-screen';
import { Button, Label, Panel, Screen, styles, usePalette } from '../components/ui';
import { clearFriendInvite, friendInviteCode, rememberFriendInvite } from '../lib/friend-invite';
import { useAppLanguage } from '../lib/app-language';
import { useApp } from '../lib/state';
import { supabase } from '../lib/supabase';

function backToFriends() {
  if (router.canGoBack()) router.back();
  else router.replace('/friends');
}

export default function FriendInvite() {
  const { invite } = useLocalSearchParams<{ invite?: string }>();
  const { profile, ready, session } = useApp();
  const incoming = friendInviteCode(invite);

  if (!ready) return <LaunchScreen />;
  if (profile) return <InviteForm key={`${profile.id}:${incoming ?? ''}`} profile={profile} incoming={incoming} />;
  if (!incoming) return <Redirect href="/" />;
  return <GuestInvite code={incoming} signedIn={Boolean(session)} />;
}

function GuestInvite({ code, signedIn }: { code: string; signedIn: boolean }) {
  const { t } = useAppLanguage();
  const [busy, setBusy] = useState(false);
  async function continueSignup() {
    setBusy(true);
    await rememberFriendInvite(code);
    router.replace('/');
  }
  return <Screen onBack={() => router.replace('/')} backDisabled={busy}>
    <Label accessibilityRole="header" style={styles.title}>{t('친구 초대가 도착했어요.')}</Label>
    <Label style={styles.subtitle}>{t('학습 설정을 마치면 친구 초대를 수락할 수 있어요.')}</Label>
    <Button title={t(signedIn ? '가입 계속하기' : '로그인하고 계속하기')} disabled={busy} onPress={() => void continueSignup()} />
  </Screen>;
}

function inviteError(code?: string) {
  if (code === 'invalid_friend_code') return '초대 코드를 찾을 수 없어요. 친구에게 코드를 다시 받아 주세요.';
  if (code === 'self_friend_invite') return '내 초대 코드는 사용할 수 없어요.';
  return '연결을 확인하고 다시 시도해 주세요.';
}

function InviteForm({ profile, incoming }: { profile: Profile; incoming: string | null }) {
  const c = usePalette();
  const { t } = useAppLanguage();
  const { refresh } = useApp();
  const [ownCode, setOwnCode] = useState(profile.friend_invite_code ?? null);
  const [received, setReceived] = useState(incoming ?? '');
  const [busy, setBusy] = useState<'create' | 'accept' | 'share' | null>(null);
  const [message, setMessage] = useState('');

  useEffect(() => { if (incoming) void clearFriendInvite(incoming); }, [incoming]);

  const inputStyle = [inviteStyles.input, { borderColor: c.border, color: c.ink }];

  async function createInvite() {
    if (busy) return;
    setBusy('create'); setMessage('');
    try {
      const { data, error } = await supabase.rpc('prepare_friend_invite');
      const code = friendInviteCode(data);
      if (error || !code) { setMessage(t(inviteError(error?.message))); return; }
      setOwnCode(code);
      void refresh().catch(() => {});
    } catch { setMessage(t(inviteError())); }
    finally { setBusy(null); }
  }

  async function shareInvite() {
    if (!ownCode || busy) return;
    setBusy('share'); setMessage('');
    try {
      const link = Linking.createURL('friend-invite', { queryParams: { invite: ownCode } });
      if (Platform.OS === 'web') {
        if (navigator.clipboard?.writeText) {
          await navigator.clipboard.writeText(link);
          setMessage(t('초대 링크를 복사했어요.'));
        } else {
          setMessage(t('초대 코드를 선택해 복사해 주세요.'));
        }
      } else {
        await Share.share({ message: t('SayMyDay에서 함께 연습해요.\n{link}\n\n초대 코드 {code}', { link, code: ownCode }) });
      }
    } catch { setMessage(t('초대 코드를 선택해 복사해 주세요.')); }
    finally { setBusy(null); }
  }

  async function acceptInvite() {
    if (busy) return;
    const code = friendInviteCode(received);
    if (!code) { setMessage(t('받은 초대 코드나 링크를 확인해 주세요.')); return; }
    setBusy('accept'); setMessage('');
    try {
      const { data, error } = await supabase.rpc('accept_friend_invite', { p_code: code });
      if (error) { setMessage(t(inviteError(error.message))); return; }
      if (data === false) { setMessage(t('이미 친구로 연결되어 있어요.')); return; }
      await refresh().catch(() => {});
      router.dismissTo('/friends');
    } catch { setMessage(t(inviteError())); }
    finally { setBusy(null); }
  }

  return <Screen onBack={backToFriends} backDisabled={Boolean(busy)}>
    <Label accessibilityRole="header" style={styles.title}>{t(incoming ? '친구 초대 받기' : '친구 초대')}</Label>
    {!incoming && <Panel style={inviteStyles.panel}>
      <Label accessibilityRole="header" style={inviteStyles.sectionTitle}>{t('내 초대 코드')}</Label>
      {ownCode && <>
        <Label selectable style={[inviteStyles.code, { backgroundColor: c.background }]}>{ownCode}</Label>
        <Button title={t(Platform.OS === 'web' ? '초대 링크 복사' : '초대 공유하기')} icon="arrow" disabled={Boolean(busy)} onPress={() => void shareInvite()} />
      </>}
      {!ownCode && <Button title={t('초대 코드 만들기')} disabled={Boolean(busy)} onPress={() => void createInvite()} />}
    </Panel>}
    <Panel style={inviteStyles.panel}>
      <Label accessibilityRole="header" style={inviteStyles.sectionTitle}>{t('받은 초대')}</Label>
      <TextInput accessibilityLabel={t('받은 초대 코드 또는 링크')} value={received} editable={!busy} onChangeText={setReceived}
        autoCapitalize="none" autoCorrect={false} maxLength={500} placeholder={t('초대 코드 또는 링크')}
        placeholderTextColor={c.muted} style={inputStyle} />
      <Button title={t('친구 추가')} secondary={!incoming} disabled={!received.trim() || Boolean(busy)} onPress={() => void acceptInvite()} />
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
