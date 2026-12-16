import { consumeCreationRecording, registrationLimitReached } from '../lib/creation-input';
import { useCallback, useRef, useState } from 'react';
import { Keyboard, Platform, Pressable, StyleSheet, TextInput, View } from 'react-native';
import { Redirect, router, useFocusEffect, useNavigation } from 'expo-router';
import { randomUUID } from 'expo-crypto';
import { useApp } from '../lib/state';
import { useAiConsent } from '../lib/ai-consent';
import { useAppLanguage } from '../lib/app-language';
import { languageNames } from '../lib/language-names';
import { api, supabase } from '../lib/supabase';
import { useRegistrationQuota } from '../lib/registration-quota';
import { Button, Label, Screen, styles, usePalette } from './ui';
import { useDailyExpressions } from './daily-expressions';
import { SpeechRecorder } from './speech-recorder';
import { TranslationChoices } from './translation-choices';
import { RegistrationLimitPanel } from './registration-limit';
import { LaunchScreen } from './launch-screen';
import { OnboardingFrame, OnboardingTitle } from './onboarding-frame';
import type { Preview } from '../../../../packages/contracts';
import { streakProgress } from '../../../../packages/domain/progress';
type Starter = { step: number; total: number; prompt: string; example: string };

function TextAction({ title, disabled, onPress, centered = false }: {
  title: string; disabled: boolean; onPress(): void; centered?: boolean;
}) {
  const c = usePalette();
  return <Pressable accessibilityRole="button" accessibilityState={{ disabled }} disabled={disabled} onPress={onPress}
    style={({ pressed }) => [
      creationStyles.textAction,
      centered && creationStyles.footerAction,
      { opacity: disabled ? 0.4 : pressed ? 0.65 : 1 },
    ]}>
    <Label style={[creationStyles.actionLabel, centered && creationStyles.footerActionLabel, { color: c.muted }]}>{title}</Label>
  </Pressable>;
}

export function SentenceCreation({ starter }: { starter?: Starter }) {
  const { profile, ready, cards, daily, today, refresh, setReviewAfterRegistration } = useApp(); const c = usePalette();
  const { t } = useAppLanguage();
  const navigation = useNavigation();
  const consent = useAiConsent();
  const [chooseExample, setChooseExample] = useState(false);
  const examples = useDailyExpressions(chooseExample, () => setChooseExample(false));
  const registration = useRegistrationQuota();
  const { quota, remaining, reload } = registration;
  const quotaLoading = quota === undefined;
  const quotaExhausted = remaining === 0;
  const [source, setSource] = useState('');
  const [preview, setPreview] = useState<Preview | null>(null);
  const [selectedAnswerIndex, setSelectedAnswerIndex] = useState(0);
  const [answerDraft, setAnswerDraft] = useState<string | null>(null);
  const [showManualInput, setShowManualInput] = useState(false);
  const [startedRecording, setStartedRecording] = useState(false);
  const [busy, setBusy] = useState(false); const [message, setMessage] = useState('');
  const [requestId, setRequestId] = useState(randomUUID);
  const submitting = useRef(false);
  const recordOnEntry = useRef(false);
  useFocusEffect(useCallback(() => {
    if (starter) return;
    recordOnEntry.current = consumeCreationRecording();
    return () => {
      recordOnEntry.current = false;
      Keyboard.dismiss();
    };
  }, [starter]));
  const hasDraft = Boolean(source || preview || showManualInput);
  const consumeAutoStart = useCallback(() => {
    if (quotaLoading || quotaExhausted) return false;
    const requested = recordOnEntry.current;
    recordOnEntry.current = false;
    return requested && !hasDraft && !submitting.current;
  }, [hasDraft, quotaLoading, quotaExhausted]);
  function showError(text: string) {
    setMessage(text);
    if (text === registrationLimitReached) void reload();
  }
  if (!ready) return <LaunchScreen />;
  if (!profile) return <Redirect href="/" />;
  const canFinishStarter = Boolean(starter && cards.length > 0);
  const sourceLanguage = t(languageNames[profile.source_language]);
  const targetLanguage = t(languageNames[profile.target_language]);
  const { current: streakDays } = streakProgress(daily.map(day => day.day), today);
  const answers = preview ? [preview.answer, ...(preview.alternatives ?? [])] : [];
  const editedAnswer = answerDraft?.trim();
  const emptyAnswer = editedAnswer === '';
  const feedback = quotaExhausted ? registrationLimitReached
    : message === registrationLimitReached && remaining ? '' : message;
  async function translate(text: string) {
    const expression = text.trim();
    if (!expression || submitting.current || quotaLoading || quotaExhausted) return;
    submitting.current = true;
    setSource(expression);
    setMessage('');
    try {
      if (!await consent.request() || !navigation.isFocused()) return;
      setBusy(true);
      const result = await api<Preview | { clarification: string }>({ action: 'preview', source: expression });
      if ('clarification' in result) {
        setShowManualInput(true);
        setMessage(result.clarification);
        return;
      }
      setSelectedAnswerIndex(0);
      setAnswerDraft(null);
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
    if (!preview || submitting.current || emptyAnswer) return;
    submitting.current = true;
    Keyboard.dismiss();
    setBusy(true); setMessage('');
    try {
      const result = starter ? await supabase.rpc('save_starter_card', {
        p_step: starter.step, p_preview: preview.token, p_request: requestId, p_answer_index: selectedAnswerIndex,
      }) : await supabase.rpc('save_card', {
        p_preview: preview.token, p_request: requestId,
        ...(selectedAnswerIndex > 0 || editedAnswer !== undefined ? { p_answer_index: selectedAnswerIndex } : {}),
        ...(editedAnswer !== undefined ? { p_edited_answer: editedAnswer } : {}),
      });
      if (result.error) {
        const code = result.error.message;
        if (code === 'starter_step_changed') { await refresh(); return; }
        if (code === 'invalid_edited_answer') { showError(t('학습할 문장을 1~500자로 입력해 주세요.')); return; }
        showError(code === 'quota_exhausted' ? registrationLimitReached : t('저장하지 못했어요. 다시 시도해 주세요.'));
        return;
      }
      await refresh();
      if (starter) return;
      if (typeof result.data === 'string' && !cards.some(card => card.id === result.data)) setReviewAfterRegistration(result.data);
      recordOnEntry.current = false;
      setPreview(null);
      setSource('');
      setAnswerDraft(null);
      setShowManualInput(false);
      if (navigation.isFocused()) router.navigate('/cards');
    } catch { setMessage(t('연결을 확인한 후 다시 시도해 주세요.')); }
    finally { submitting.current = false; setBusy(false); }
  }
  function recordAgain() {
    if (submitting.current || quotaLoading || quotaExhausted) return;
    recordOnEntry.current = true;
    setShowManualInput(false);
    setPreview(null);
    setSource('');
    setAnswerDraft(null);
    setMessage('');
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
  const progress = starter ? { label: t('오늘 쓴 말 등록'), step: starter.step + 1, total: starter.total } : undefined;
  const finish = starter && canFinishStarter && <TextAction title={t(starter.step === 0 || starter.step + 1 === starter.total ? '등록 마치기' : '나중에 등록하기')}
    centered disabled={busy} onPress={() => void finishStarter()} />;
  const error = !!feedback && <Label accessibilityRole="alert">{feedback === registrationLimitReached ? t(registrationLimitReached) : feedback}</Label>;

  if (preview) return <OnboardingFrame key="choices" progress={progress} footer={<>
    {error}
    <Button title={t(busy ? '저장 중…' : '문장 저장')} disabled={busy || emptyAnswer || quotaExhausted} onPress={() => void save()} />
    {finish}
  </>}>
    <View style={{ gap: 2 }}>
      <View style={creationStyles.previewHeader}>
        <Label style={[creationStyles.caption, { color: c.muted }]}>{t('원문')} · {sourceLanguage}</Label>
        <View style={creationStyles.sourceActions}>
          <TextAction title={t('원문 수정')} disabled={busy} onPress={() => {
            setShowManualInput(true);
            setPreview(null);
            setAnswerDraft(null);
            setMessage('');
          }} />
          <TextAction title={t('다시 녹음')} disabled={busy || quotaLoading || quotaExhausted} onPress={recordAgain} />
        </View>
      </View>
      <Label accessibilityLanguage={profile.source_language} style={creationStyles.original}>{preview.source}</Label>
    </View>
    <View style={{ gap: 4 }}>
      <View style={creationStyles.previewHeader}>
        <Label accessibilityRole="header" style={creationStyles.heading}>{t('{language} 표현', { language: targetLanguage })}</Label>
        {!starter && <TextAction title={t(answerDraft === null ? '학습 문장 수정' : '취소')} disabled={busy} onPress={() => {
          if (answerDraft !== null) Keyboard.dismiss();
          setAnswerDraft(answerDraft === null ? answers[selectedAnswerIndex] : null);
          setMessage('');
        }} />}
      </View>
      {answerDraft !== null ? <TextInput
        accessibilityLabel={t('학습할 문장')}
        accessibilityLanguage={profile.target_language}
        autoFocus
        autoCapitalize="none"
        editable={!busy}
        multiline
        returnKeyType="done"
        submitBehavior="blurAndSubmit"
        maxLength={500}
        value={answerDraft}
        onChangeText={setAnswerDraft}
        style={[creationStyles.answerInput, { color: c.ink, backgroundColor: c.card }]}
      /> : <TranslationChoices answers={answers} usage={preview.usage} language={profile.target_language}
        selectedIndex={selectedAnswerIndex} disabled={busy} onSelect={setSelectedAnswerIndex} />}
      {answerDraft === null && !!preview.note && <Label style={styles.subtitle}>{preview.note}</Label>}
    </View>
  </OnboardingFrame>;

  const form = <>
      {!quotaExhausted && <View style={starter ? { gap: 12 } : [creationStyles.recordStage, { backgroundColor: c.home.deck.stage }]}>
        {!starter && <View style={creationStyles.intro}>
          <Label accessibilityRole="header" style={[styles.title, { textAlign: 'center' }]}>{t('오늘 말한 표현을 들려주세요.')}</Label>
          <Label style={{ fontSize: 15, textAlign: 'center', color: c.muted }}>{t('{language}로 편하게 말하면 돼요.', { language: sourceLanguage })}</Label>
        </View>}
        <SpeechRecorder showHint={!starter} consumeAutoStart={consumeAutoStart} suspended={showManualInput}
          guideText={starter?.step === 0 && !startedRecording
            ? t('녹음 버튼을 누르고 {language}로 편하게 말해 주세요. 다 말하면 다시 눌러 주세요.', { language: sourceLanguage })
            : undefined}
          onBusy={starter?.step === 0 ? active => { if (active) setStartedRecording(true); } : undefined}
          disabled={busy || quotaLoading} onText={text => void translate(text)} onError={showError} />
        <View style={{ gap: 8 }}>
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ expanded: showManualInput, disabled: busy || quotaLoading }}
            disabled={busy || quotaLoading}
            onPress={() => setShowManualInput(open => !open)}
            style={({ pressed }) => ({ alignSelf: 'center', minHeight: 44, justifyContent: 'center', paddingHorizontal: 12, opacity: pressed || busy ? 0.5 : 1 })}
          >
            <Label style={{ color: c.muted, fontSize: 14, fontWeight: '600' }}>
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
              style={[styles.input, { color: c.ink, borderWidth: 0, backgroundColor: c.card }]}
            />
            <Label style={styles.subtitle}>
              {t(Platform.OS === 'web' ? 'Enter를 누르면 번역을 볼 수 있어요.' : '완료를 누르면 번역을 볼 수 있어요.')}
            </Label>
          </>}
        </View>
        {busy && <Label accessibilityLiveRegion="polite" style={styles.subtitle}>{t('학습할 언어로 바꾸고 있어요…')}</Label>}
      </View>}
      {error}
  </>;

  if (starter && chooseExample) return <OnboardingFrame footer={<Button secondary title={t('돌아가기')} onPress={() => setChooseExample(false)} />}>
    <OnboardingTitle>{t('오늘의 표현')}</OnboardingTitle>
    {examples.details}
    {examples.showNext && <TextAction centered title={t('다른 표현 보기')} disabled={false} onPress={examples.showNext} />}
  </OnboardingFrame>;

  if (starter) return <OnboardingFrame progress={progress} footer={<>
    {!canFinishStarter && !consent.allowed && <TextAction centered title={t('오늘의 표현에서 고르기')}
      disabled={busy} onPress={() => { Keyboard.dismiss(); setChooseExample(true); }} />}
    {finish}
  </>}>
    <View style={{ gap: 6 }}>
      <OnboardingTitle>{starter.prompt}</OnboardingTitle>
      <Label style={styles.subtitle}>{starter.example}</Label>
    </View>
    {form}
  </OnboardingFrame>;

  return (
    <Screen>
      {form}
      <RegistrationLimitPanel {...registration} streakDays={streakDays} />
      {quotaExhausted && <Button title={t('친구 초대')} icon="user" secondary onPress={() => router.push('/friend-invite')} />}
    </Screen>
  );
}

const creationStyles = StyleSheet.create({
  intro: { gap: 9, alignItems: 'center' },
  recordStage: { flexGrow: 1, justifyContent: 'center', minHeight: 330, borderRadius: 29, gap: 14, paddingHorizontal: 20, paddingVertical: 32 },
  previewHeader: {
    minHeight: 44, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', columnGap: 8,
  },
  sourceActions: { flexDirection: 'row', alignItems: 'center', marginStart: 'auto', maxWidth: '100%' },
  caption: { fontSize: 13, lineHeight: 19, fontWeight: '500', flexShrink: 1 },
  original: { fontSize: 19, lineHeight: 27, fontWeight: '600' },
  heading: { fontSize: 17, lineHeight: 25, fontWeight: '700', flexShrink: 1 },
  textAction: { minHeight: 44, minWidth: 44, flexShrink: 1, justifyContent: 'center', paddingHorizontal: 8, paddingVertical: 6 },
  actionLabel: { fontSize: 13, lineHeight: 18, fontWeight: '500', textAlign: 'center' },
  footerAction: { alignSelf: 'center', paddingHorizontal: 20 },
  footerActionLabel: { fontSize: 14, lineHeight: 20, fontWeight: '400' },
  answerInput: { minHeight: 96, borderRadius: 14, paddingHorizontal: 12, paddingVertical: 10,
    fontSize: 18, lineHeight: 26, textAlign: 'left', textAlignVertical: 'top', writingDirection: 'ltr' },
});
