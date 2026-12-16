import { useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';
import Constants from 'expo-constants';
import { sourceLanguages, targetLanguages, type SignupSource, type SourceLanguage, type TargetLanguage } from '../../../../packages/contracts';
import { useAppLanguage } from '../lib/app-language';
import { friendInviteCode, inviteCodeError } from '../lib/friend-invite';
import { supabase } from '../lib/supabase';
import { practiceRemindersSupported, requestPracticeReminders } from '../lib/practice-reminder';
import { languageNames } from '../lib/language-names';
import { studyWidgetAvailable } from '../lib/study-widget';
import { Icon } from './icon';
import { OnboardingFrame, OnboardingTitle } from './onboarding-frame';
import { ReminderPermissionPreview } from './reminder-permission-preview';
import { WidgetGuide } from './widget-guide';
import { Button, Label, Panel, styles, usePalette } from './ui';

const languages = { ko: '한국어', ja: '日本語', en: 'English', ar: 'العربية', zh: '简体中文' };
const discoveryOptions = [
  { value: 'friend', label: '친구나 지인의 추천' },
  { value: 'search', label: '인터넷 검색' },
  { value: 'app_store', label: '앱 스토어' },
  { value: 'social', label: 'SNS 또는 영상' },
  { value: 'article', label: '블로그 또는 기사' },
  { value: 'other', label: '기타' },
] as const;
const outcomes = [
  { icon: 'speechBubble', color: '#F2AD8D', title: '바로 써먹는 외국어 문장', detail: '우연히 만난 외국인과도 편하게 이야기를 나눠요.' },
  { icon: 'flame', color: '#C3D1AF', title: '매일 한 문장 말하는 습관', detail: '하루를 마무리하며 오늘 쓴 말 한 문장을 떠올려요.' },
  { icon: 'sparkles', color: '#D9C8EA', title: '외국어로 말하는 자신감', detail: '필요한 순간에 먼저 한마디 건넬 수 있어요.' },
] as const;
const steps = ['nickname', 'source', 'target', 'discovery', 'goal', 'reminder', 'widget', 'invite'] as const;
type Step = typeof steps[number];

function Option({ title, selected, onPress, radio = false }: { title: string; selected?: boolean; onPress(): void; radio?: boolean }) {
  const c = usePalette();
  return <Pressable accessibilityRole={radio ? 'radio' : 'button'} accessibilityState={radio ? { checked: !!selected } : undefined}
    onPress={onPress} style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 49,
      paddingHorizontal: 14, paddingVertical: 8, borderRadius: 15,
      backgroundColor: selected ? c.selected : c.card, opacity: pressed ? 0.6 : 1 })}>
    <Label style={{ flex: 1, fontWeight: selected ? '700' : '500' }}>{title}</Label>
    <Icon name={selected ? 'check' : 'chevron'} size={17} color={selected ? c.ink : c.muted} />
  </Pressable>;
}

export function Signup({ userId, refresh }: { userId: string; refresh(): Promise<void> }) {
  const c = usePalette();
  const { language, chooseLanguage, t } = useAppLanguage();
  const [nickname, setNickname] = useState('');
  const [source, setSource] = useState<SourceLanguage>();
  const [target, setTarget] = useState<TargetLanguage>();
  const [discovery, setDiscovery] = useState<SignupSource | null>(null);
  const [inviteInput, setInviteInput] = useState('');
  const [step, setStep] = useState<Step>('nickname');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const index = steps.indexOf(step);
  const back = <Button title={t('돌아가기')} secondary disabled={busy} onPress={() => go(steps[index - 1])} />;
  const displayName = nickname.trim();
  const hasInviteInput = Boolean(inviteInput.trim());
  const inputStyle = { minHeight: 54, paddingHorizontal: 16, borderWidth: 1, borderRadius: 14, fontSize: 17,
    color: c.ink, borderColor: c.border, backgroundColor: c.card };

  function go(next: Step) { setMessage(''); setStep(next); }
  async function finish(rawInvite: string) {
    if (busy || !displayName || !source || !target || !discovery) return;
    const inviteCode = friendInviteCode(rawInvite);
    if (rawInvite.trim() && !inviteCode) {
      setMessage(t('받은 초대 코드를 확인해 주세요.'));
      return;
    }
    setBusy(true); setMessage('');
    try {
      const result = await supabase.rpc('complete_signup', { p_name: displayName, p_source: source, p_target: target,
        p_timezone: Intl.DateTimeFormat().resolvedOptions().timeZone, p_signup_source: discovery, p_invite_code: inviteCode });
      if (result.error?.message === 'invalid_friend_name') {
        go('nickname'); setMessage(t('닉네임을 1~24자로 입력해 주세요.'));
        return;
      }
      const inviteError = inviteCodeError(result.error?.message);
      if (inviteError) { setMessage(t(inviteError)); return; }
      if (result.error) throw result.error;
      await refresh();
    } catch { setMessage(t('설정을 저장하지 못했어요. 다시 시도해 주세요.')); }
    finally { setBusy(false); }
  }
  async function enableReminders() {
    setBusy(true);
    // The system prompt lets users decline without interrupting sign-up.
    await requestPracticeReminders(userId, language).catch(() => false);
    setBusy(false);
    go('widget');
  }

  let content: ReactNode;
  let footer: ReactNode;
  switch (step) {
    case 'nickname':
      content = <>
        <OnboardingTitle>{t('닉네임을 입력하세요.')}</OnboardingTitle>
        <TextInput accessibilityLabel={t('닉네임')} value={nickname} onChangeText={setNickname} maxLength={24}
          placeholder={t('닉네임')} placeholderTextColor={c.muted} returnKeyType="done"
          onSubmitEditing={() => { if (displayName) go('source'); }}
          style={inputStyle} />
      </>;
      footer = <Button title={t('계속하기')} disabled={!displayName} onPress={() => go('source')} />;
      break;
    case 'source':
      content = <>
        <OnboardingTitle>{t('내 언어를 선택해 주세요')}</OnboardingTitle>
        <View style={{ gap: 4 }}>
          <Label style={styles.subtitle}>{t('오늘 사용한 말을 이 언어로 등록해요.')}</Label>
          <Label style={[styles.subtitle, { fontWeight: '600' }]}>{t('가입을 마친 뒤에는 내 언어를 바꿀 수 없어요.')}</Label>
        </View>
        {sourceLanguages.map(value => <Option key={value} title={languages[value]} selected={source === value}
          onPress={() => { setSource(value); chooseLanguage(value); if (target === value) setTarget(undefined); go('target'); }} />)}
      </>;
      footer = back;
      break;
    case 'target':
      content = <>
        <OnboardingTitle>{t('어떤 언어를 배우고 싶나요?')}</OnboardingTitle>
        {targetLanguages.filter(value => value !== source).map(value => <Option key={value} title={languages[value]}
          selected={target === value} onPress={() => { setTarget(value); go('discovery'); }} />)}
      </>;
      footer = back;
      break;
    case 'discovery':
      content = <>
        <OnboardingTitle>{t('SayMyDay를 어디에서 알게 됐나요?')}</OnboardingTitle>
        <View accessibilityRole="radiogroup" accessibilityLabel={t('앱을 알게 된 경로')} style={{ gap: 8 }}>
          {discoveryOptions.map(({ value, label }) => <Option key={value} title={t(label)} radio selected={discovery === value}
            onPress={() => { setDiscovery(value); go('goal'); }} />)}
        </View>
      </>;
      footer = back;
      break;
    case 'goal':
      content = <>
        <OnboardingTitle>{t('3개월 뒤, 이렇게 달라져요')}</OnboardingTitle>
        <Panel style={goalStyles.panel}>
          {outcomes.map(({ icon, color, title, detail }) => <View key={title} style={goalStyles.row}>
            <View aria-hidden style={[goalStyles.symbol, { backgroundColor: color }]}>
              <Icon name={icon} color="#3B271F" size={19} />
            </View>
            <View style={goalStyles.copy}>
              <Label style={goalStyles.result}>{t(title)}</Label>
              <Label style={[goalStyles.detail, { color: c.muted }]}>{t(detail)}</Label>
            </View>
          </View>)}
        </Panel>
      </>;
      footer = <Button title={t('계속하기')} onPress={() => go('reminder')} />;
      break;
    case 'reminder':
      content = <>
        <OnboardingTitle>{t('오늘 연습할 문장을 알려드려요')}</OnboardingTitle>
        <Panel style={{ padding: 14, gap: 12 }}>
          <View style={{ gap: 4 }}>
            <Label style={{ fontSize: 13, lineHeight: 18, fontWeight: '700', color: c.muted }}>{t('오전 복습 알림 예시')}</Label>
            <Label style={{ fontSize: 15, lineHeight: 22, fontWeight: '600' }}>{t('“{sentence}” {language}로 어떻게 말할까요?', {
              sentence: t('오늘 산책을 다녀왔어요'), language: t(languageNames[target ?? 'en']),
            })}</Label>
            <Label style={{ fontSize: 13, lineHeight: 19, color: c.muted }}>{t('아직 복습 전이라면 오후에 한 번 더 알려드려요.')}</Label>
          </View>
          <View style={{ gap: 4, borderTopWidth: StyleSheet.hairlineWidth, borderColor: c.border, paddingTop: 12 }}>
            <Label style={{ fontSize: 13, lineHeight: 18, fontWeight: '700', color: c.muted }}>{t('저녁 등록 알림 예시')}</Label>
            <Label style={{ fontSize: 15, lineHeight: 22, fontWeight: '600' }}>{t('오늘은 어떤 말을 하셨나요?')}</Label>
            <Label style={{ fontSize: 13, lineHeight: 19, color: c.muted }}>{t('오늘 등록한 표현이 없을 때 알려드려요.')}</Label>
          </View>
        </Panel>
        {!practiceRemindersSupported && <Label style={styles.subtitle}>{t('연습 알림은 모바일 앱에서 설정할 수 있어요.')}</Label>}
        <ReminderPermissionPreview />
      </>;
      footer = practiceRemindersSupported
        ? <Button title={t(busy ? '준비 중…' : '연습 알림 받기')} disabled={busy} onPress={() => void enableReminders()} />
        : <><Button title={t('계속하기')} onPress={() => go('widget')} />{back}</>;
      break;
    case 'widget':
      content = <WidgetGuide appName={Constants.expoConfig?.name ?? 'SayMyDay'} available={studyWidgetAvailable} />;
      footer = <Button title={t('계속하기')} onPress={() => go('invite')} />;
      break;
    case 'invite':
      content = <>
        <OnboardingTitle>{t('초대 코드가 있나요?')}</OnboardingTitle>
        <Label style={styles.subtitle}>{t('코드를 입력하면 가입을 마친 뒤 친구로 연결돼요.')}</Label>
        <TextInput accessibilityLabel={t('초대 코드')} value={inviteInput} editable={!busy}
          onChangeText={value => { setInviteInput(value); setMessage(''); }}
          autoCapitalize="none" autoCorrect={false} maxLength={80}
          placeholder={t('초대 코드')} placeholderTextColor={c.muted} returnKeyType="done"
          onSubmitEditing={() => void finish(inviteInput)} style={inputStyle} />
      </>;
      footer = <>
        <Button title={t(busy ? '준비 중…' : hasInviteInput ? '계속하기' : '건너뛰기')}
          disabled={busy} onPress={() => void finish(inviteInput)} />
        {hasInviteInput && <Button title={t('건너뛰기')} secondary disabled={busy}
          onPress={() => { setInviteInput(''); void finish(''); }} />}
      </>;
      break;
  }
  return <OnboardingFrame progress={{ step: index + 1, total: steps.length, label: t('가입 설정') }} footer={footer}>
    {content}
    {!!message && <Label accessibilityRole="alert">{message}</Label>}
  </OnboardingFrame>;
}

const goalStyles = StyleSheet.create({
  panel: { padding: 18, gap: 20 },
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  symbol: { width: 38, height: 38, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  copy: { flex: 1, gap: 3 },
  result: { fontWeight: '700', fontSize: 16, lineHeight: 22 },
  detail: { fontSize: 14, lineHeight: 20 },
});
