import { clearCreationInput, consumeCreationRecording, getCreationInput, registrationLimitReached } from '../lib/creation-input';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Platform, Pressable, TextInput, View } from 'react-native';
import { Redirect, router } from 'expo-router';
import { randomUUID } from 'expo-crypto';
import { useApp } from '../lib/state';
import { useAppLanguage } from '../lib/app-language';
import { languageNames } from '../lib/language-names';
import { api, supabase } from '../lib/supabase';
import { useRegistrationQuota } from '../lib/registration-quota';
import { Button, Label, Panel, Screen, styles, usePalette } from './ui';
import { HoldToRecord } from './hold-to-record';
import { Icon } from './icon';
import { RegistrationLimitPanel } from './registration-limit';
import { LaunchScreen } from './launch-screen';
import { OnboardingFrame, OnboardingTitle } from './onboarding-frame';
import type { Preview } from '../../../../packages/contracts';
import { streakProgress } from '../../../../packages/domain/progress';
type Starter = { step: number; total: number; prompt: string; example: string };

export function SentenceCreation({ starter }: { starter?: Starter }) {
  const { profile, ready, cards, daily, today, refresh, setReviewAfterRegistration } = useApp(); const c = usePalette();
  const { t } = useAppLanguage();
  const registration = useRegistrationQuota();
  const { quota, remaining, reload } = registration;
  const quotaLoading = quota === undefined;
  const quotaExhausted = remaining === 0;
  const [source, setSource] = useState(() => starter ? '' : getCreationInput()); const [preview, setPreview] = useState<Preview | null>(null);
  const [selectedAnswerIndex, setSelectedAnswerIndex] = useState(0);
  const [showManualInput, setShowManualInput] = useState(false);
  const [busy, setBusy] = useState(false); const [message, setMessage] = useState('');
  const [requestId, setRequestId] = useState(randomUUID);
  const submitting = useRef(false);
  const recordOnEntry = useRef(false);
  useEffect(() => {
    if (starter) return;
    clearCreationInput();
    recordOnEntry.current = consumeCreationRecording();
  }, [starter]);
  const consumeAutoStart = useCallback(() => {
    if (quotaLoading || quotaExhausted) return false;
    const requested = recordOnEntry.current;
    recordOnEntry.current = false;
    return requested;
  }, [quotaLoading, quotaExhausted]);
  function showError(text: string) {
    setMessage(text);
    if (text === registrationLimitReached) void reload();
  }
  if (!ready) return <LaunchScreen />;
  if (!profile) return <Redirect href="/" />;
  const canFinishStarter = Boolean(starter && starter.step > 0 && cards.length > 0);
  const sourceLanguage = t(languageNames[profile.source_language]);
  const targetLanguage = t(languageNames[profile.target_language]);
  const { current: streakDays } = streakProgress(daily.map(day => day.day), today);
  const answers = preview ? [preview.answer, ...(preview.alternatives ?? [])] : [];
  const feedback = quotaExhausted ? registrationLimitReached
    : message === registrationLimitReached && remaining ? '' : message;
  async function translate(text: string) {
    const expression = text.trim();
    if (!expression || submitting.current || quotaLoading || quotaExhausted) return;
    submitting.current = true;
    setSource(expression);
    setBusy(true); setMessage('');
    try {
      const result = await api<Preview | { clarification: string }>({ action: 'preview', source: expression });
      if ('clarification' in result) {
        setShowManualInput(true);
        setMessage(result.clarification);
        return;
      }
      setSelectedAnswerIndex(0);
      setPreview(result); setRequestId(randomUUID());
    } catch (e) {
      const code = e instanceof Error ? e.message : '';
      if (code === 'source_language_mismatch') {
        setShowManualInput(true);
        setMessage(t('원문을 {language}로 입력해 주세요.', { language: sourceLanguage }));
        return;
      }
      showError(code === 'quota_exhausted' ? registrationLimitReached : t(code === 'fixture_phrase_only' ? '로컬 고정 예시: 커피 한 잔 주세요.' : '문장을 번역하지 못했어요. 잠시 후 다시 시도해 주세요.'));
    }
    finally { submitting.current = false; setBusy(false); }
  }
  async function save() {
    if (!preview || submitting.current) return;
    submitting.current = true;
    setBusy(true); setMessage('');
    try {
      const result = starter ? await supabase.rpc('save_starter_card', {
        p_step: starter.step, p_preview: preview.token, p_request: requestId, p_answer_index: selectedAnswerIndex,
      }) : await supabase.rpc('save_card', {
        p_preview: preview.token, p_request: requestId,
        ...(selectedAnswerIndex > 0 ? { p_answer_index: selectedAnswerIndex } : {}),
      });
      if (result.error) {
        if (result.error.message === 'starter_step_changed') { await refresh(); return; }
        showError(result.error.message === 'quota_exhausted' ? registrationLimitReached : t('저장하지 못했어요. 다시 시도해 주세요.'));
        return;
      }
      await refresh();
      if (starter) return;
      if (typeof result.data === 'string' && !cards.some(card => card.id === result.data)) setReviewAfterRegistration(result.data);
      router.replace('/(tabs)/cards');
    } catch { setMessage(t('연결을 확인한 후 다시 시도해 주세요.')); }
    finally { submitting.current = false; setBusy(false); }
  }
  async function finishStarter() {
    if (!starter || !canFinishStarter || submitting.current) return;
    submitting.current = true; setBusy(true); setMessage('');
    try {
      const result = await supabase.rpc('advance_starter', { p_step: starter.step, p_finish: true });
      if (result.error) throw result.error;
      await refresh();
    } catch { setMessage(t('연결을 확인한 후 다시 시도해 주세요.')); }
    finally { submitting.current = false; setBusy(false); }
  }
  const form = <>
      {!preview && !quotaExhausted && <View style={{ gap: 12 }}>
        <HoldToRecord mode="toggle" consumeAutoStart={consumeAutoStart} suspended={showManualInput}
          disabled={busy || quotaLoading} onText={text => void translate(text)} onError={showError} />
        <View style={{ gap: 8 }}>
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ expanded: showManualInput, disabled: busy || quotaLoading }}
            disabled={busy || quotaLoading}
            onPress={() => setShowManualInput(open => !open)}
            style={({ pressed }) => ({ alignSelf: 'center', minHeight: 44, justifyContent: 'center', paddingHorizontal: 12, opacity: pressed || busy ? 0.5 : 1 })}
          >
            <Label style={{ color: c.muted, fontSize: 14, textDecorationLine: 'underline' }}>
              {t(showManualInput ? '입력창 접기' : '직접 입력')}
            </Label>
          </Pressable>
          {showManualInput && <>
            <TextInput
              accessibilityLabel={t('원문 입력')}
              autoFocus
              editable={!busy && !quotaLoading}
              multiline
              blurOnSubmit
              submitBehavior="blurAndSubmit"
              returnKeyType="done"
              value={source}
              onChangeText={setSource}
              onSubmitEditing={({ nativeEvent }) => void translate(nativeEvent.text)}
              maxLength={500}
              placeholder={starter ? starter.example : t('예: 커피 한 잔 주세요.')}
              placeholderTextColor={c.muted}
              style={[styles.input, { color: c.ink, borderColor: c.border }]}
            />
            <Label style={styles.subtitle}>
              {t(Platform.OS === 'web' ? 'Enter를 누르면 번역을 볼 수 있어요.' : '완료를 누르면 번역을 볼 수 있어요.')}
            </Label>
          </>}
        </View>
        {busy && <Label accessibilityLiveRegion="polite" style={styles.subtitle}>{t('학습할 언어로 바꾸고 있어요…')}</Label>}
      </View>}
      {preview && <>
        <Panel>
          <Label style={styles.subtitle}>{t('원문')} · {sourceLanguage}</Label>
          <Label>{preview.source}</Label>
          <Label style={styles.subtitle}>{t('학습할 문장')} · {targetLanguage}</Label>
          {answers.length === 1 ? <Label style={{ fontSize: 26, lineHeight: 36, fontWeight: '600' }}>{preview.answer}</Label>
            : <View accessibilityRole="radiogroup" accessibilityLabel={t('학습할 문장 선택')} style={{ gap: 8 }}>
              {answers.map((answer, index) => {
                const selected = index === selectedAnswerIndex;
                return <Pressable key={answer} accessibilityRole="radio" accessibilityLabel={index === 0 ? t('추천 문장. {answer}', { answer }) : answer}
                  aria-checked={selected} disabled={busy} onPress={() => setSelectedAnswerIndex(index)}
                  style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 52,
                    paddingHorizontal: 12, paddingVertical: 10, borderWidth: 1, borderRadius: 14,
                    borderColor: selected ? c.ink : c.border, backgroundColor: selected ? c.background : c.card,
                    opacity: pressed ? 0.7 : 1 })}>
                  <View style={{ width: 20, height: 20, borderRadius: 10, borderWidth: 1,
                    borderColor: selected ? c.ink : c.muted, backgroundColor: selected ? c.ink : c.card,
                    alignItems: 'center', justifyContent: 'center' }}>
                    {selected && <Icon name="check" size={13} color={c.background} />}
                  </View>
                  <View style={{ flex: 1, gap: 2 }}>
                    {index === 0 && <Label style={{ color: c.muted, fontSize: 12, lineHeight: 16 }}>{t('추천')}</Label>}
                    <Label style={{ fontSize: 18, lineHeight: 26, fontWeight: selected ? '600' : '400' }}>{answer}</Label>
                  </View>
                </Pressable>;
              })}
            </View>}
          {!!preview.note && <Label style={styles.subtitle}>{preview.note}</Label>}
        </Panel>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
          <View style={{ flexBasis: 128, flexGrow: 1 }}>
            <Button title={t('원문 수정')} secondary disabled={busy} onPress={() => { setShowManualInput(true); setPreview(null); setMessage(''); }} />
          </View>
          <View style={{ flexBasis: 128, flexGrow: 1 }}>
            <Button title={t(busy ? '저장 중…' : '문장 저장')} disabled={busy} onPress={() => void save()} />
          </View>
        </View>
      </>}
      {!!feedback && <Label accessibilityRole="alert">{feedback === registrationLimitReached ? t(registrationLimitReached) : feedback}</Label>}
  </>;

  if (starter) return <OnboardingFrame progress={{ label: t('오늘 쓴 말 등록'), step: starter.step + 1, total: starter.total }} footer={
    canFinishStarter && <Button title={t(starter.step + 1 === starter.total ? '등록 마치기' : '나중에 등록하기')} secondary disabled={busy}
      onPress={() => void finishStarter()} />
  }>
    <View style={{ gap: 6 }}>
      <OnboardingTitle>{starter.prompt}</OnboardingTitle>
      <Label style={styles.subtitle}>{starter.example}</Label>
    </View>
    {form}
  </OnboardingFrame>;

  return (
    <Screen onBack={() => router.canGoBack() ? router.back() : router.replace('/(tabs)/cards')} backDisabled={busy}>
      <Label style={styles.title}>{t('오늘 어떤 말을 하셨나요?')}</Label>
      <RegistrationLimitPanel {...registration} streakDays={streakDays} />
      {form}
      {quotaExhausted && <Button title={t('친구 초대')} icon="user" secondary onPress={() => router.push('/friend-invite')} />}
    </Screen>
  );
}
