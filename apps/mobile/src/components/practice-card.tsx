import { SpeechRecorder } from './speech-recorder';
import { AnswerToggleLabel } from './sentence-answer';
import { useHomeGuideAnchors } from './first-home-guide';
import { StudyControlButton } from './study-control-button';
import { languageNames } from '../lib/language-names';
import { canStartReviewSwipe, swipeReview, swipeReviewDistance } from '../lib/swipe-review';
import { Icon } from './icon';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ComponentRef, type ReactNode } from 'react';
import { ActivityIndicator, Animated, PanResponder, Platform, Pressable, ScrollView, StyleSheet, useColorScheme, useWindowDimensions, View, type KeyDownEvent } from 'react-native';
import { Redirect, router } from 'expo-router';
import { randomUUID } from 'expo-crypto';
import { setAudioModeAsync, useAudioPlayer } from 'expo-audio';
import type { SpeechReview } from '../../../../packages/contracts';
import { projectStudy } from '../../../../packages/domain';
import { reviewStageLabel, type ReviewSpeech } from '../../../../packages/domain/practice';
import { useAppLanguage } from '../lib/app-language';
import { useApp } from '../lib/state';
import { api, cardAudioUrl, exposeCardAnswer } from '../lib/supabase';
import { emptyStudyHistory } from '../lib/study-library';
import { Button, Label, Panel, Screen, fitSentenceFontSize, sentenceTypography, usePalette } from './ui';

const speechPreviewMs = 2000;
const nativeCardAnimation = Platform.OS !== 'web';
const reviewActions = {
  failure: { color: '#B34D55', icon: 'retry', label: '다시 연습', hint: '왼쪽으로 밀어도 선택할 수 있어요.' },
  success: { color: '#37815B', icon: 'check', label: '기억함', hint: '오른쪽으로 밀어도 선택할 수 있어요.' },
} as const;
const manualResults = ['failure', 'success'] as const;
const speechRetryMessages = {
  unclear_audio: '음성이 또렷하지 않아요. 다시 말해 주세요.',
  unclear_language: '말한 언어를 확인하기 어려워요. 학습 언어로 다시 말해 주세요.',
  unclear_transcript: '인식된 문장의 뜻이 분명하지 않아요. 확인하고 다시 말해 주세요.',
  unconfirmed_meaning: '자동 판정을 확정하지 못했어요. 인식된 문장을 보고 직접 선택하거나 다시 말해 주세요.',
  unavailable: '음성 판정에 연결하지 못했어요. 다시 시도해 주세요.',
} as const;
const cardSentenceStyle = { minWidth: 0, paddingHorizontal: 10, paddingVertical: 12, gap: 6 } as const;
const sourceTextHeight = 88;
const cardControlSize = 44;
const cardAudioSize = 32;
const cardInfoStyle = { fontSize: 13, lineHeight: 18 } as const;
const transcriptLineHeight = 24;
const cardControlStyle = { width: cardControlSize, height: cardControlSize, alignItems: 'center', justifyContent: 'center' } as const;
const answerHintStyle = { minHeight: cardControlSize, minWidth: 0, flexShrink: 1, paddingHorizontal: 8,
  flexDirection: 'row', alignItems: 'center', gap: 6 } as const;
const cardDepth = {
  light: { edge: '#DEDDD6', shadow: 'rgba(32,32,30,0.13)', sheen: 'rgba(255,255,255,0.70)' },
  dark: { edge: '#302F2D', shadow: 'rgba(0,0,0,0.36)', sheen: 'rgba(255,255,255,0.08)' },
} as const;
type GradedSpeech = Exclude<SpeechReview, { result: 'retry' }>;

function speechResultLabel(review: GradedSpeech, t: ReturnType<typeof useAppLanguage>['t']): string {
  if (review.result === 'success') return review.acceptedWord
    ? t('정답이에요. ‘{word}’ 발음으로 이해했어요.', { word: review.acceptedWord }) : t('정답이에요.');
  if (review.reason === 'grammar') return t('문법을 다시 확인해 주세요.');
  if (review.reason === 'usage') return t('회화 표현을 다시 확인해 주세요.');
  return t('정답과 뜻이 달라요.');
}

function CardSentence({ text, language, height, answer = false, visible = true, onPress }: {
  text: string; language: string; height: number; answer?: boolean; visible?: boolean; onPress?: () => void;
}) {
  const c = usePalette();
  const [fontSize, setFontSize] = useState(answer ? 15 : 30);
  const [scrollable, setScrollable] = useState(false);
  const content = useRef<ComponentRef<typeof View>>(null);
  const minimum = answer ? 12 : 16;
  const fit = useCallback((textHeight: number) => {
    const next = fitSentenceFontSize(fontSize, minimum, textHeight, height);
    if (next !== fontSize) setFontSize(next);
    else setScrollable(textHeight > height);
  }, [fontSize, minimum, height]);

  useLayoutEffect(() => {
    if (Platform.OS !== 'web') return;
    let current = true;
    content.current?.measure((_x, _y, _width, textHeight) => {
      if (current) fit(textHeight);
    });
    return () => { current = false; };
  }, [fit]);

  const canScroll = visible && scrollable;
  return <ScrollView aria-hidden={!visible} accessibilityElementsHidden={!visible}
    importantForAccessibility={visible ? 'auto' : 'no-hide-descendants'} pointerEvents={canScroll ? 'auto' : 'none'}
    style={[StyleSheet.absoluteFill, { opacity: visible ? 1 : 0 }]} contentContainerStyle={{ flexGrow: 1 }}
    scrollEnabled={canScroll} showsVerticalScrollIndicator={canScroll} bounces={false} nestedScrollEnabled>
    <Pressable accessible={false} focusable={false} tabIndex={-1} onPress={onPress}
      style={{ flexGrow: 1, justifyContent: answer ? 'flex-start' : 'flex-end' }}>
      <View collapsable={false} ref={content} onLayout={event => fit(event.nativeEvent.layout.height)}>
        <Label accessibilityLanguage={language} accessibilityLiveRegion={answer && visible ? 'polite' : undefined}
          style={[sentenceTypography, { fontSize, lineHeight: Math.round(fontSize * 1.4), textAlign: 'center', color: answer ? c.muted : c.ink }]}>
          {text}
        </Label>
      </View>
    </Pressable>
  </ScrollView>;
}

function ReviewActionButton({ result, progress, disabled, locked, onPress }: {
  result: keyof typeof reviewActions;
  progress: Animated.AnimatedInterpolation<number>;
  disabled: boolean;
  locked: boolean;
  onPress(): void;
}) {
  const { t } = useAppLanguage();
  const { icon, label, hint } = reviewActions[result];
  return <StudyControlButton tone={result} icon={icon} progress={progress} accessibilityLabel={t(label)} accessibilityHint={t(hint)}
    disabled={disabled} locked={locked} onPress={onPress} />;
}

const controlStyles = StyleSheet.create({
  speechControls: { gap: 6 },
  row: { flexDirection: 'row', alignSelf: 'center', alignItems: 'center', width: '100%', maxWidth: 404, gap: 10 },
  retryMessage: { alignSelf: 'center', textAlign: 'center', fontSize: 12, lineHeight: 18 },
});

export function PracticeCard({ id, mode, title, onComplete, header, footer, onExit, onPrevious, position, topPadding }: {
  id: string; mode: 'practice' | 'review'; title?: string; header?: ReactNode; footer?: ReactNode; onExit?(): void; onPrevious?(): void;
  topPadding?: number;
  onComplete(success: boolean, speech?: ReviewSpeech): void;
  position?: { current: number; total: number };
}) {
  const { cardById, history, profile, recordStudy, today } = useApp(); const c = usePalette(); const player = useAudioPlayer(null);
  const { t } = useAppLanguage();
  const depth = cardDepth[useColorScheme() === 'dark' ? 'dark' : 'light'];
  const guide = useHomeGuideAnchors();
  const { width, fontScale } = useWindowDimensions();
  const textLayoutKey = `${width}:${fontScale}`;
  const textScale = Math.max(1, fontScale);
  const sourceHeight = Math.ceil(sourceTextHeight * textScale);
  const answerHeight = Math.ceil((cardInfoStyle.lineHeight + transcriptLineHeight * 2) * textScale);
  const cardRowHeight = Math.ceil(cardControlSize * textScale);
  const card = cardById.get(id);
  const isReview = mode === 'review';
  // Keep the stage of this attempt visible while its result refreshes the study history.
  const [stageLabel] = useState(() => {
    if (!card) return null;
    return reviewStageLabel(projectStudy({ createdDay: card.created_day, restartDay: card.review_restart_day }, history.get(id) ?? emptyStudyHistory, today));
  });
  const [answerVisible, setAnswerVisible] = useState(false);
  const [pendingAction, setPendingAction] = useState<'reveal' | 'save' | 'listen' | null>(null);
  const [message, setMessage] = useState('');
  const [evaluation, setEvaluation] = useState<{ id: string; success: boolean; spoken: boolean; saved: boolean } | null>(null);
  const [speechReview, setSpeechReview] = useState<SpeechReview | null>(null);
  const cancelSpeechPreview = useRef<(() => void) | null>(null);
  const mounted = useRef(true);
  const [dragX] = useState(() => new Animated.Value(0));
  const [dragging, setDragging] = useState(false);
  const [cardWidth, setCardWidth] = useState(320);
  const exitDistance = cardWidth + 80;
  const threshold = swipeReviewDistance(cardWidth);
  const { cardMotion, failureProgress, successProgress, failureTint, successTint } = useMemo(() => {
    const exitProgress = dragX.interpolate({ inputRange: [-exitDistance, 0, exitDistance], outputRange: [1, 0, 1], extrapolate: 'clamp' });
    const arcLift = Animated.multiply(Animated.multiply(exitProgress, Animated.subtract(1, exitProgress)), -64);
    const tilt = dragX.interpolate({ inputRange: [-exitDistance, 0, exitDistance], outputRange: ['-10deg', '0deg', '10deg'], extrapolate: 'clamp' });
    const failureProgress = dragX.interpolate({ inputRange: [-threshold, 0], outputRange: [1, 0], extrapolate: 'clamp' });
    const successProgress = dragX.interpolate({ inputRange: [0, threshold], outputRange: [0, 1], extrapolate: 'clamp' });
    return {
      cardMotion: {
        opacity: dragX.interpolate({ inputRange: [-400, -180, 0, 180, 400], outputRange: [0, 1, 1, 1, 0], extrapolate: 'clamp' }),
        transform: [{ translateX: dragX }, { translateY: arcLift }, { rotate: tilt }],
      },
      failureProgress, successProgress,
      failureTint: Animated.multiply(failureProgress, 0.18),
      successTint: Animated.multiply(successProgress, 0.18),
    };
  }, [dragX, exitDistance, threshold]);
  const failureFeedback = evaluation ? Number(!evaluation.success) : failureProgress;
  const successFeedback = evaluation ? Number(evaluation.success) : successProgress;
  const lastDrag = useRef(0);
  const exposing = useRef(false);
  const saving = useRef(false);
  const [voiceBusy, setVoiceBusy] = useState(false);
  const voiceActive = useRef(false);
  const speechGraded = speechReview !== null && speechReview.result !== 'retry';
  const transcript = answerVisible ? undefined : speechReview?.transcript;
  const busy = pendingAction !== null;
  const revealing = pendingAction === 'reveal';
  const actionsDisabled = (busy && !revealing) || voiceBusy || speechGraded;
  const locked = actionsDisabled || revealing;
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      cancelSpeechPreview.current?.();
      dragX.stopAnimation();
    };
  }, [dragX]);
  async function toggleAnswer() {
    if (locked || exposing.current || voiceActive.current || saving.current || Date.now() - lastDrag.current < 350) return;
    if (answerVisible) { player.pause(); setAnswerVisible(false); return; }
    if (!isReview) { setMessage(''); setAnswerVisible(true); return; }
    exposing.current = true;
    setPendingAction('reveal'); setMessage('');
    try {
      await exposeCardAnswer(id);
      if (mounted.current) setAnswerVisible(true);
    } catch { if (mounted.current) setMessage(t('연결을 확인하고 다시 눌러 주세요.')); }
    finally { exposing.current = false; if (mounted.current) setPendingAction(null); }
  }
  async function evaluate(success: boolean, speech?: GradedSpeech) {
    const fromSpeech = !!speech;
    if (busy || exposing.current || (voiceActive.current && !fromSpeech) || saving.current || (evaluation && evaluation.success !== success)) return;
    saving.current = true;
    setPendingAction('save'); setMessage('');
    const attempt = evaluation ?? { id: randomUUID(), success, spoken: fromSpeech, saved: false }; setEvaluation(attempt);
    try {
      player.pause();
      const preview = fromSpeech ? new Promise<void>(resolve => {
        const timer = setTimeout(resolve, speechPreviewMs);
        cancelSpeechPreview.current = () => { clearTimeout(timer); resolve(); };
      }) : null;
      if (isReview && !attempt.saved) {
        await recordStudy(id, attempt);
        if (!mounted.current) return;
        setEvaluation({ ...attempt, saved: true });
      }
      if (preview) await preview;
      if (!mounted.current) return;
      // Every input method finishes through the same card animation.
      dragX.stopAnimation();
      const finished = await new Promise<boolean>(resolve => {
        Animated.timing(dragX, {
          toValue: (attempt.success ? 1 : -1) * exitDistance,
          duration: 240, useNativeDriver: nativeCardAnimation,
        }).start(result => resolve(result.finished));
      });
      if (mounted.current && (finished || fromSpeech)) {
        const note = speech?.result === 'failure' ? { transcript: speech.transcript, explanation: speech.explanation }
          : speech?.acceptedAs ? { transcript: speech.transcript, acceptedWord: speech.acceptedWord } : undefined;
        onComplete(attempt.success, note);
      }
    } catch {
      if (mounted.current) {
        resetDrag();
        setMessage(t(isReview ? '결과를 저장하지 못했어요. 같은 결과로 다시 시도해 주세요.' : '다시 시도해 주세요.'));
      }
    }
    finally {
      cancelSpeechPreview.current?.();
      cancelSpeechPreview.current = null;
      saving.current = false;
      if (mounted.current) setPendingAction(null);
    }
  }
  async function listen() {
    setPendingAction('listen'); setMessage('');
    try {
      const result = await api<{ pending?: boolean; url?: string }>({ action: 'listen', cardId: id, trackExposure: isReview });
      if (!mounted.current) return;
      if (result.pending) { setMessage(t('음성을 준비하고 있어요. 잠시 후 다시 눌러 주세요.')); return; }
      if (!result.url) return;
      const source = cardAudioUrl(result.url);
      await setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true });
      if (!mounted.current) return;
      player.replace(source); player.play();
    } catch {
      // Let the user try playback again once the loading state clears.
    } finally {
      if (mounted.current) setPendingAction(null);
    }
  }
  function resetDrag() {
    Animated.spring(dragX, { toValue: 0, useNativeDriver: nativeCardAnimation, tension: 100, friction: 12, overshootClamping: true }).start();
  }
  function canChooseResult(success: boolean) {
    return !locked && !guide && !voiceActive.current && !saving.current && (!evaluation || evaluation.success === success);
  }
  function chooseResult(success: boolean) {
    if (!canChooseResult(success)) return false;
    void evaluate(success);
    return true;
  }
  function handleCardKey(event: KeyDownEvent) {
    const { key, altKey, ctrlKey, metaKey, repeat } = event.nativeEvent;
    if (event.target !== event.currentTarget || dragging || altKey || ctrlKey || metaKey || repeat) return;
    if (key !== 'ArrowLeft' && key !== 'ArrowRight') return;
    if (chooseResult(key === 'ArrowRight')) event.preventDefault();
  }
  const swipeLocked = locked || !!guide;
  const swipe = useRef({ locked: swipeLocked, cardWidth, chooseResult });
  useLayoutEffect(() => { swipe.current = { locked: swipeLocked, cardWidth, chooseResult }; });

  // Keep the same responder when locking the surrounding scroll view triggers a render.
  const [pan] = useState(() => PanResponder.create({
    onMoveShouldSetPanResponderCapture: (_, gesture) => {
      if (gesture.numberActiveTouches !== 1) return false;
      const { dx, dy } = gesture;
      return !swipe.current.locked && !voiceActive.current && !saving.current && canStartReviewSwipe(dx, dy);
    },
    onPanResponderGrant: () => {
      dragX.stopAnimation();
      lastDrag.current = Date.now();
      setDragging(true);
    },
    onPanResponderMove: (_, gesture) => { lastDrag.current = Date.now(); dragX.setValue(Math.max(-180, Math.min(180, gesture.dx))); },
    onPanResponderRelease: (_, gesture) => {
      setDragging(false);
      lastDrag.current = Date.now();
      const result = swipeReview(gesture.dx, swipe.current.cardWidth);
      if (result === null || !swipe.current.chooseResult(result)) resetDrag();
    },
    onPanResponderTerminationRequest: () => false,
    onPanResponderTerminate: () => {
      setDragging(false);
      lastDrag.current = Date.now();
      resetDrag();
    },
  }));

  if (!profile) return <Redirect href="/" />;
  if (!card) return <Screen><Label>{t('문장을 불러올 수 없어요.')}</Label><Button title={t('내 문장으로 돌아가기')} onPress={() => router.replace('/(tabs)/cards')} /></Screen>;
  const answerLabel = t(answerVisible ? '정답 가리기' : '정답 보기');
  const answerDisabled = locked || dragging;
  const onAnswerPress = () => void toggleAnswer();
  const keyboardReview = isReview && Platform.OS === 'web' && !guide;
  const resultActions = isReview && !dragging
    ? manualResults.filter(result => canChooseResult(result === 'success'))
      .map(name => ({ name, label: t(reviewActions[name].label) }))
    : undefined;
  const microphone = <SpeechRecorder inControlRow disabled={(busy && !revealing) || !!evaluation}
    locked={revealing || dragging} reviewCardId={id}
    onBusy={value => {
      voiceActive.current = value;
      setVoiceBusy(value);
      if (value) {
        player.pause();
        setSpeechReview(null);
      }
    }} onError={setMessage}
    onReview={review => {
      if (!mounted.current) return;
      if (review.transcript) setAnswerVisible(false);
      setSpeechReview(review);
      if (review.result !== 'retry') void evaluate(review.result === 'success', review);
    }} />;
  return <Screen onBack={onExit} footer={footer} topPadding={topPadding} scroll={guide?.scroll} scrollEnabled={!dragging} bounces={false}>
    {header}
    <View {...pan.panHandlers} ref={guide?.card} collapsable={guide ? false : undefined}
      role={keyboardReview ? 'group' : undefined} accessibilityLabel={keyboardReview ? title : undefined}
      tabIndex={keyboardReview ? 0 : undefined} onKeyDown={keyboardReview ? handleCardKey : undefined}
      onLayout={event => { setCardWidth(event.nativeEvent.layout.width); guide?.onLayoutChange(); }} style={{ marginVertical: 8 }}>
      <View pointerEvents="none" style={{ position: 'absolute', inset: 0, backgroundColor: c.border, borderRadius: 24, transform: [{ rotate: '-3deg' }] }} />
      <Animated.View style={cardMotion}>
      <View pointerEvents="none" style={[StyleSheet.absoluteFill, { borderRadius: 22, backgroundColor: depth.edge,
        transform: [{ translateY: 4 }], boxShadow: `0px 5px 16px ${depth.shadow}` }]} />
      <Panel style={{ paddingHorizontal: 14, paddingVertical: 8, gap: 0,
        boxShadow: `inset 0px 2px 3px ${depth.sheen}` }}>
        <Animated.View pointerEvents="none" style={{ position: 'absolute', inset: 0, borderRadius: 22, backgroundColor: reviewActions.success.color,
          opacity: evaluation ? Number(evaluation.success) * 0.18 : successTint }} />
        <Animated.View pointerEvents="none" style={{ position: 'absolute', inset: 0, borderRadius: 22, backgroundColor: reviewActions.failure.color,
          opacity: evaluation ? Number(!evaluation.success) * 0.18 : failureTint }} />
        <View pointerEvents="none" style={{ position: 'absolute', top: cardRowHeight, left: 24, right: 24, flexDirection: 'row', justifyContent: 'space-between' }}>
          <Animated.View style={{ opacity: failureFeedback }}><Icon name={reviewActions.failure.icon} size={20} color={reviewActions.failure.color} /></Animated.View>
          <Animated.View style={{ opacity: successFeedback }}><Icon name={reviewActions.success.icon} size={20} color={reviewActions.success.color} /></Animated.View>
        </View>
        <Pressable accessibilityRole="button" accessibilityLabel={answerLabel}
          accessibilityState={{ expanded: answerVisible, disabled: answerDisabled, busy: revealing }}
          disabled={answerDisabled} onPress={onAnswerPress}
          style={[StyleSheet.absoluteFill, { borderRadius: 22 }]} />
        {/* Matching the control row's height keeps the sentences centered in the card. */}
        <View pointerEvents="none" style={{ height: cardRowHeight, paddingHorizontal: 10, flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          {title && <Label numberOfLines={1} accessibilityRole="header" accessible={isReview || undefined} accessibilityActions={resultActions}
            onAccessibilityAction={resultActions?.length ? ({ nativeEvent: { actionName } }) => {
              if (actionName === 'failure' || actionName === 'success') chooseResult(actionName === 'success');
            } : undefined}
            style={[cardInfoStyle, { minWidth: 0, flexShrink: 1, fontWeight: '600' }]}>{title}</Label>}
          <View style={{ marginStart: 'auto', minWidth: 0, flexShrink: 1, flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            {stageLabel && <Label numberOfLines={1} style={[cardInfoStyle, { minWidth: 0, flexShrink: 1, color: c.muted, fontWeight: '600' }]}>{t(stageLabel)}</Label>}
            {position && <Label numberOfLines={1} accessibilityLabel={t('{total}개 문장 중 {current}번째', position)} accessibilityLiveRegion="polite"
              style={[cardInfoStyle, { flexShrink: 0, color: c.muted, fontVariant: ['tabular-nums'] }]}>
              {position.current}/{position.total}
            </Label>}
          </View>
        </View>
        <View pointerEvents="box-none" style={cardSentenceStyle}>
          <View pointerEvents="box-none" style={{ height: sourceHeight }}>
            <CardSentence key={`${textLayoutKey}:${card.source}`} text={card.source} language={profile.source_language}
              height={sourceHeight} onPress={answerDisabled ? undefined : onAnswerPress} />
          </View>
          {/* Reserve the same area for the answer and recording feedback. */}
          <View pointerEvents="box-none" style={{ height: answerHeight }}>
            <CardSentence key={`${textLayoutKey}:${card.answer}`} text={card.answer} language={card.target_language}
              height={answerHeight} answer visible={answerVisible} onPress={answerDisabled ? undefined : onAnswerPress} />
            {!!transcript && <View accessibilityLiveRegion="polite" style={StyleSheet.absoluteFill}>
              <Label style={[cardInfoStyle, { color: c.muted, textAlign: 'center' }]}>{t('이렇게 들었어요')}</Label>
              <ScrollView style={{ flex: 1 }} nestedScrollEnabled>
                <Label accessibilityLanguage={card.target_language} selectable
                  style={[sentenceTypography, { lineHeight: transcriptLineHeight, textAlign: 'center' }]}>{transcript}</Label>
              </ScrollView>
            </View>}
          </View>
        </View>
        <View pointerEvents="box-none"
          style={{ height: cardRowHeight, flexDirection: 'row', justifyContent: 'flex-end', alignItems: 'center', gap: 4 }}>
          {onPrevious && <Pressable accessibilityRole="button" accessibilityLabel={t('이전 문장 다시 연습')}
            accessibilityState={{ disabled: locked }} disabled={locked}
            onPress={() => { if (!locked && !voiceActive.current && !saving.current) onPrevious(); }}
            style={({ pressed }) => ({ marginRight: 'auto', minHeight: cardControlSize, flexShrink: 1, flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 8, opacity: locked || pressed ? 0.4 : 1 })}>
            <Icon name="back" size={18} color={c.muted} />
            <Label numberOfLines={1} style={{ flexShrink: 1, color: c.muted, fontSize: 14 }}>{t('이전 문장')}</Label>
          </Pressable>}
          <View pointerEvents="box-none" style={cardControlStyle}>
            {(isReview || answerVisible) && <Pressable accessibilityRole="button"
              accessibilityLabel={t(pendingAction === 'listen' ? '음성 준비 중' : '정답 음성 듣기')}
              accessibilityState={{ disabled: answerDisabled }} disabled={answerDisabled} onPress={() => void listen()} style={cardControlStyle}>
              <View style={[cardControlStyle, { width: cardAudioSize, height: cardAudioSize, borderRadius: cardAudioSize / 2, backgroundColor: c.background }]}>
                {pendingAction === 'listen' ? <ActivityIndicator size="small" color={c.ink} /> : <Icon name="speaker" color={c.ink} size={17} />}
              </View>
            </Pressable>}
          </View>
          <View pointerEvents="none" aria-hidden style={[answerHintStyle, { opacity: answerDisabled && !revealing ? 0.55 : 1 }]}>
            <AnswerToggleLabel label={answerLabel} expanded={answerVisible} pending={revealing} />
          </View>
        </View>
      </Panel>
      </Animated.View>
    </View>
    {isReview && evaluation && !busy && !evaluation.saved && !!message && <Button title={t('결과 다시 저장')}
      disabled={voiceBusy} onPress={() => void evaluate(evaluation.success, speechGraded ? speechReview : undefined)} />}
    <View style={controlStyles.speechControls}>
      <View ref={guide?.practice} collapsable={guide ? false : undefined} onLayout={guide?.onLayoutChange} style={controlStyles.row}>
        {microphone}
        <ReviewActionButton result="failure" progress={failureProgress} locked={revealing || dragging || !!guide}
          disabled={actionsDisabled || evaluation?.success === true} onPress={() => { chooseResult(false); }} />
        <ReviewActionButton result="success" progress={successProgress} locked={revealing || dragging || !!guide}
          disabled={actionsDisabled || evaluation?.success === false} onPress={() => { chooseResult(true); }} />
      </View>
      {speechReview?.result === 'retry' && <Label accessibilityLiveRegion="polite" style={[controlStyles.retryMessage, { color: c.muted }]}>
        {speechReview.reason === 'wrong_language'
          ? t('{language}로 인식되지 않았어요. 다시 말해 주세요.', { language: t(languageNames[profile.target_language]) })
          : t(speechReview.reason ? speechRetryMessages[speechReview.reason] : '답의 뜻을 판단하기 어려워요. 다시 말해 주세요.')}
      </Label>}
    </View>
    {speechGraded && <Label accessibilityLiveRegion="polite" style={{ fontSize: 14, lineHeight: 20, fontWeight: '600', textAlign: 'center' }}>
      {speechResultLabel(speechReview, t)}
    </Label>}
    {!!message && <Label accessibilityRole="alert">{message}</Label>}
  </Screen>;
}
