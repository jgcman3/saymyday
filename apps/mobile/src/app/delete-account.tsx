import { useRef, useState } from 'react';
import { Redirect, router } from 'expo-router';
import { Alert, Platform } from 'react-native';
import { LaunchScreen } from '../components/launch-screen';
import { Button, Label, Panel, Screen, styles } from '../components/ui';
import { clearPracticeReminder } from '../lib/practice-reminder';
import { useAppLanguage } from '../lib/app-language';
import { useApp } from '../lib/state';
import { updateStudyWidget } from '../lib/study-widget';
import { api, supabase } from '../lib/supabase';
import { appleDeletionCode } from '../lib/apple-login';

export default function DeleteAccount() {
  const { profile, ready, refresh, session } = useApp();
  const { language, t } = useAppLanguage();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const inFlight = useRef(false);
  if (!ready) return <LaunchScreen />;
  if (!session) return <Redirect href="/" />;
  const userId = session.user.id;
  const apple = session.user.identities?.some(identity => identity.provider === 'apple')
    || session.user.app_metadata.providers?.includes('apple');
  const pending = Boolean(profile?.account_deletion_requested_at);

  async function removeAccount() {
    if (inFlight.current) return;
    inFlight.current = true;
    setBusy(true); setMessage('');
    try {
      const appleCode = apple && Platform.OS === 'ios' ? await appleDeletionCode() : null;
      if (appleCode === undefined) {
        inFlight.current = false; setBusy(false);
        return;
      }
      const result = await api<{ deleted: boolean; appleRevocation?: string }>({ action: 'delete_account', confirm: true, appleCode });
      if (!result.deleted) throw new Error('deletion_not_confirmed');
      if (result.appleRevocation === 'manual') {
        const notice = t('계정이 삭제됐어요. iPhone 설정 → 사용자 이름 → Apple로 로그인에 SayMyDay가 남아 있다면 삭제해 주세요.');
        if (Platform.OS === 'web') window.alert(notice);
        else Alert.alert('SayMyDay', notice);
      }
    } catch (error) {
      const confirmation = error instanceof Error && error.message === 'unauthorized' ? await supabase.auth.getUser() : null;
      const alreadyDeleted = confirmation?.error?.code === 'user_not_found';
      if (!alreadyDeleted) {
        await refresh().catch(() => {});
        setMessage(t(error instanceof Error && error.message === 'apple_account_mismatch'
          ? '이 계정에 연결된 Apple 계정으로 다시 시도해 주세요.'
          : error instanceof Error && error.message === 'deletion_waiting_for_audio'
          ? '재생용 음성 준비가 끝나면 삭제할 수 있어요. 잠시 후 다시 눌러 주세요.'
          : '탈퇴 결과를 확인하지 못했어요. 연결을 확인한 뒤 다시 시도해 주세요.'));
        inFlight.current = false; setBusy(false);
        return;
      }
    }
    await Promise.allSettled([clearPracticeReminder(userId), updateStudyWidget(0, language)]);
    const { error } = await supabase.auth.signOut({ scope: 'local' });
    if (error) {
      setMessage(t('계정은 삭제됐어요. 기기에서 로그아웃하려면 다시 시도해 주세요.'));
      inFlight.current = false; setBusy(false);
      return;
    }
    router.replace('/');
  }

  function confirmRemoval() {
    const title = t('정말 계정을 탈퇴할까요?');
    const detail = t('삭제한 계정과 학습 기록은 복구할 수 없어요.');
    if (Platform.OS === 'web') {
      if (window.confirm(`${title}\n\n${detail}`)) void removeAccount();
      return;
    }
    Alert.alert(title, detail, [
      { text: t('취소'), style: 'cancel' },
      { text: t('계정 영구 삭제'), style: 'destructive', onPress: () => void removeAccount() },
    ], { cancelable: true });
  }

  return <Screen>
    <Label accessibilityRole="header" style={styles.title}>{t(pending ? '계정 탈퇴를 마쳐 주세요' : '계정을 탈퇴할까요?')}</Label>
    <Panel>
      <Label>{t('계정과 저장한 문장, 음성 파일, 학습 기록, 친구 관계가 삭제돼요.')}</Label>
      <Label style={styles.subtitle}>{t('삭제한 계정과 학습 기록은 복구할 수 없어요.')}</Label>
      {apple && Platform.OS === 'ios' && <Label style={styles.subtitle}>{t('Apple 연결을 해제하기 위해 탈퇴 시 Apple 인증을 한 번 더 요청해요.')}</Label>}
    </Panel>
    <Button icon="trash" title={t(busy ? '삭제 중…' : '탈퇴 계속하기')} disabled={busy} onPress={confirmRemoval} />
    {!pending && <Button title={t('돌아가기')} secondary disabled={busy} onPress={() => router.canGoBack() ? router.back() : router.replace('/')} />}
    {!!message && <Label accessibilityRole="alert">{message}</Label>}
  </Screen>;
}
