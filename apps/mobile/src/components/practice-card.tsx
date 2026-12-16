import { DayLandscape } from './day-landscape';
import { SpeechRecorder } from './speech-recorder';
import { AnswerToggleLabel, AnswerUsage } from './sentence-answer';
import { useHomeGuideAnchors } from './first-home-guide';
import { StudyControlButton } from './study-control-button';
import { languageNames } from '../lib/language-names';
import { canStartReviewSwipe, swipeReview, swipeReviewDistance } from '../lib/swipe-review';
import { Icon } from './icon';
import { useCallback, useLayoutEffect, useMemo, useRef, useState, type ComponentRef, type ReactNode } from 'react';
import { ActivityIndicator, Animated, PanResponder, Platform, Pressable, ScrollView, StyleSheet, useWindowDimensions, View, type KeyDownEvent } from 'react-native';
import { Redirect, router, useFocusEffect } from 'expo-router';
import { randomUUID } from 'expo-crypto';
import { setAudioModeAsync, useAudioPlayer } from 'expo-audio';
import type { ExpressionUsage, SpeechReview } from '../../../../packages/contracts';
import { projectStudy } from '../../../../packages/domain';
import { reviewStageLabel, type ReviewSpeech } from '../../../../packages/domain/practice';
import { useAiConsent } from '../lib/ai-consent';
import { useAppLanguage } from '../lib/app-language';
import { useApp } from '../lib/state';
import { answerAudio } from '../lib/answer-audio';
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
const sourceTextHeight = 80;
// Share space with the landscape without moving the source or the controls.
const answerExtraSpace = 44;
const cardControlSize = 44;
const cardInfoStyle = { fontSize: 13, lineHeight: 18 } as const;
const transcriptLineHeight = 24;
const pill = { minHeight: cardControlSize, minWidth: 44, borderRadius: 24, paddingHorizontal: 13,
  flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 } as const;
type GradedSpeech = Exclude<SpeechReview, { result: 'retry' }>;

function speechResultLabel(review: GradedSpeech, t: ReturnType<typeof useAppLanguage>['t']): string {
  if (review.result === 'success') return review.acceptedWord
    ? t('정답이에요. ‘{word}’ 발음으로 이해했어요.', { word: review.acceptedWord }) : t('정답이에요.');
  if (review.reason === 'grammar') return t('문법을 다시 확인해 주세요.');
  if (review.reason === 'usage') return t('회화 표현을 다시 확인해 주세요.');
  return t('정답과 뜻이 달라요.');
}

function CardSentence({ text, language, height, answer = false, visible = true, usage, onPress }: {
  text: string; language: string; height: number; answer?: boolean; visible?: boolean; usage?: ExpressionUsage | null; onPress?: () => void;
}) {
  const c = usePalette();
  const [fontSize, setFontSize] = useState(answer ? 18 : 25);
  const [scrollable, setScrollable] = useState(false);
  const [contentHeight, setContentHeight] = useState(0);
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

  const canScroll = visible && (usage ? contentHeight > height + answerExtraSpace : scrollable);
  return <ScrollView aria-hidden={!visible} accessibilityElementsHidden={!visible}
    importantForAccessibility={visible ? 'auto' : 'no-hide-descendants'} pointerEvents={canScroll ? 'auto' : 'none'}
    style={[StyleSheet.absoluteFill, { opacity: visible ? 1 : 0 }]} contentContainerStyle={{ flexGrow: 1 }}
    onContentSizeChange={usage ? (_, size) => setContentHeight(size) : undefined}
    scrollEnabled={canScroll} showsVerticalScrollIndicator={canScroll} bounces={false} nestedScrollEnabled>
    <Pressable accessible={false} focusable={false} tabIndex={-1} onPress={onPress}
      style={{ flexGrow: 1, justifyContent: answer ? 'flex-start' : 'flex-end' }}>
      <View collapsable={false} ref={content} onLayout={event => fit(event.nativeEvent.layout.height)}>
        <Label accessibilityLanguage={language} lineBreakStrategyIOS="hangul-word" accessibilityLiveRegion={answer && visible ? 'polite' : undefined}
          style={[sentenceTypography, { fontSize, lineHeight: Math.round(fontSize * 1.4), fontWeight: answer ? '500' : '700', letterSpacing: answer ? -0.3 : -0.8, color: answer ? c.home.deck.detail : c.ink }]}>
          {text}
        </Label>
      </View>
      {usage && <AnswerUsage usage={usage} />}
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

export function PracticeCard({ id, mode, title, onComplete, header, footer, onExit, onPrevious, position, topPadding, focused }: {
  id: string; mode: 'practice' | 'review'; title?: string; header?: ReactNode; footer?: ReactNode; onExit?(): void; onPrevious?(): void;
  topPadding?: number; focused?: boolean;
  onComplete(success: boolean, speech?: ReviewSpeech): void;
  position?: { current: number; total: number };
}) {
  const { cardById, history, profile, markAnswerSeen, recordStudy, today } = useApp(); const c = usePalette(); const player = useAudioPlayer(null);
  const { t } = useAppLanguage();
  const consent = useAiConsent();
  const deck = c.home.deck;
  const guide = useHomeGuideAnchors();
  const { width, fontScale } = useWindowDimensions();
  const textLayoutKey = `${width}:${fontScale}`;
  const textScale = Math.max(1, fontScale);
  const sourceHeight = Math.ceil(sourceTextHeight * textScale);
  const answerHeight = Math.ceil((cardInfoStyle.lineHeight + transcriptLineHeight * 2) * textScale);
  const cardRowHeight = Math.ceil(cardControlSize * textScale);
  const card = cardById.get(id);
  const extraSpace = card?.answer_usage ? answerExtraSpace : 0;
  const isReview = mode === 'review';
  // Keep the stage of this attempt visible while its result refreshes the study history.
  const [stageLabel] = useState(() => {
    if (!card) return null;
    return reviewStageLabel(projectStudy({ createdDay: card.created_day, restartDay: card.review_restart_day }, history.get(id) ?? emptyStudyHistory, today));
  });
  const [answerVisible, setAnswerVisible] = useState(false);
  const [pendingAction, setPendingAction] = useState<'save' | 'listen' | null>(null);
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
  const playback = useRef(0);
  const loadedSource = useRef<string | null>(null);
  useFocusEffect(useCallback(() => () => {
    playback.current++;
    if (mounted.current) {
      setPendingAction(action => action === 'listen' ? null : action);
      player.pause();
    }
  }, [player]));
  const saving = useRef(false);
  const [voiceBusy, setVoiceBusy] = useState(false);
  const voiceActive = useRef(false);
  const speechGraded = speechReview !== null && speechReview.result !== 'retry';
  const transcript = answerVisible ? undefined : speechReview?.transcript;
  const busy = pendingAction !== null;
  const locked = busy || voiceBusy || speechGraded;
  const answerDisabled = pendingAction === 'save' || voiceBusy || speechGraded || dragging;
  useLayoutEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      cancelSpeechPreview.current?.();
      dragX.stopAnimation();
    };
  }, [dragX]);
  function toggleAnswer() {
    if (answerDisabled || voiceActive.current || saving.current || Date.now() - lastDrag.current < 350) return;
    if (answerVisible) {
      playback.current++;
      setPendingAction(null);
      player.pause();
    } else if (isReview) markAnswerSeen(id);
    setMessage('');
    setAnswerVisible(!answerVisible);
  }
  async function evaluate(success: boolean, speech?: GradedSpeech) {
    const fromSpeech = !!speech;
    if (busy || (voiceActive.current && !fromSpeech) || saving.current || (evaluation && evaluation.success !== success)) return;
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
    if (!profile || locked || voiceActive.current || saving.current) return;
    const token = ++playback.current;
    const active = () => mounted.current && playback.current === token;
    setPendingAction('listen'); setMessage('');
    try {
      if (!await consent.request() || !active()) return;
      const [source] = await Promise.all([
        answerAudio(profile.id, id),
        setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true }),
      ]);
      if (!active()) return;
      if (!source) { setMessage(t('음성을 준비하고 있어요. 잠시 후 다시 눌러 주세요.')); return; }
      if (loadedSource.current === source && player.isLoaded) {
        await player.seekTo(0);
        if (!active()) return;
      } else {
        player.replace(source);
        loadedSource.current = source;
      }
      if (isReview) markAnswerSeen(id);
      player.play();
    } catch {
      loadedSource.current = null;
    } finally {
      if (active()) setPendingAction(null);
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
  const listenDisabled = locked || dragging;
  const keyboardReview = isReview && Platform.OS === 'web' && !guide;
  const resultActions = isReview && !dragging
    ? manualResults.filter(result => canChooseResult(result === 'success'))
      .map(name => ({ name, label: t(reviewActions[name].label) }))
    : undefined;
  const microphone = <SpeechRecorder inControlRow disabled={busy || !!evaluation}
    locked={dragging} reviewCardId={id}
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
      onLayout={event => { setCardWidth(event.nativeEvent.layout.width); guide?.onLayoutChange(); }} style={{ marginBottom: 4 }}>
      <Animated.View style={cardMotion}>
      <Panel style={{ paddingHorizontal: 20, paddingTop: 12, paddingBottom: 18, gap: 0, borderRadius: 29,
        backgroundColor: deck.bottom, overflow: 'hidden', boxShadow: '0px 9px 22px rgba(100,54,25,0.06)' }}>
        <DayLandscape showScene={!focused} width={cardWidth} index={(position?.current ?? 1) - 1} />
        <Animated.View pointerEvents="none" style={{ position: 'absolute', inset: 0, borderRadius: 29, backgroundColor: reviewActions.success.color,
          opacity: evaluation ? Number(evaluation.success) * 0.18 : successTint }} />
        <Animated.View pointerEvents="none" style={{ position: 'absolute', inset: 0, borderRadius: 29, backgroundColor: reviewActions.failure.color,
          opacity: evaluation ? Number(!evaluation.success) * 0.18 : failureTint }} />
        <View pointerEvents="none" style={{ position: 'absolute', top: cardRowHeight + 6, left: 24, right: 24, flexDirection: 'row', justifyContent: 'space-between' }}>
          <Animated.View style={{ opacity: failureFeedback }}><Icon name={reviewActions.failure.icon} size={20} color={reviewActions.failure.color} /></Animated.View>
          <Animated.View style={{ opacity: successFeedback }}><Icon name={reviewActions.success.icon} size={20} color={reviewActions.success.color} /></Animated.View>
        </View>
        <Pressable accessibilityRole="button" accessibilityLabel={answerLabel}
          accessibilityState={{ expanded: answerVisible, disabled: answerDisabled }}
          disabled={answerDisabled} onPress={toggleAnswer}
          style={[StyleSheet.absoluteFill, { borderRadius: 29 }]} />

        <View pointerEvents="none" style={{ height: cardRowHeight, paddingHorizontal: 4, flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          {title && <Label numberOfLines={1} accessibilityRole="header" accessible={isReview || undefined} accessibilityActions={resultActions}
            onAccessibilityAction={resultActions?.length ? ({ nativeEvent: { actionName } }) => {
              if (actionName === 'failure' || actionName === 'success') chooseResult(actionName === 'success');
            } : undefined}
            style={[cardInfoStyle, { minWidth: 0, flexShrink: 1, color: deck.detail, fontSize: 14, fontWeight: '700' }]}>{title}</Label>}
          <View style={{ marginStart: 'auto', minWidth: 0, flexShrink: 1, flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            {stageLabel && <Label numberOfLines={1} style={[cardInfoStyle, { minWidth: 0, flexShrink: 1, color: deck.detail, fontWeight: '500' }]}>{t(stageLabel)}</Label>}
            {isReview && position && <Label numberOfLines={1} accessibilityLabel={t('{total}개 문장 중 {current}번째', position)} accessibilityLiveRegion="polite"
              style={[cardInfoStyle, { flexShrink: 0, color: deck.detail, fontVariant: ['tabular-nums'] }]}>
              {position.current}/{position.total}
            </Label>}
          </View>
        </View>
        <View pointerEvents="box-none" style={{ paddingHorizontal: 4, gap: 8, marginBottom: 70 - extraSpace }}>
          <View pointerEvents="box-none" style={{ height: sourceHeight }}>
            <CardSentence key={`${textLayoutKey}:${card.source}`} text={card.source} language={profile.source_language}
              height={sourceHeight} onPress={answerDisabled ? undefined : toggleAnswer} />
          </View>
          {/* Reserve the same area for the answer and recording feedback. */}
          <View pointerEvents="box-none" style={{ height: answerHeight + extraSpace }}>
            <CardSentence key={`${textLayoutKey}:${card.answer}`} text={card.answer} language={card.target_language}
              height={answerHeight} answer usage={card.answer_usage} visible={answerVisible} onPress={answerDisabled ? undefined : toggleAnswer} />
            {!!transcript && <View accessibilityLiveRegion="polite" style={[StyleSheet.absoluteFill, { bottom: extraSpace }]}>
              <Label style={[cardInfoStyle, { color: deck.detail }]}>{t('이렇게 들었어요')}</Label>
              <ScrollView style={{ flex: 1 }} nestedScrollEnabled>
                <Label accessibilityLanguage={card.target_language} selectable
                  style={[sentenceTypography, { lineHeight: transcriptLineHeight }]}>{transcript}</Label>
              </ScrollView>
            </View>}
          </View>
        </View>
        <View pointerEvents="box-none"
          style={{ minHeight: cardRowHeight, flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          {(isReview || answerVisible) && <Pressable accessibilityRole="button"
            accessibilityLabel={t(pendingAction === 'listen' ? '음성 준비 중' : '정답 음성 듣기')}
            accessibilityState={{ disabled: listenDisabled }} disabled={listenDisabled} onPress={() => void listen()}
            style={({ pressed }) => [pill, { backgroundColor: deck.pill, flexShrink: 1, opacity: pressed ? 0.7 : 1 }]}>
            {pendingAction === 'listen' ? <ActivityIndicator size="small" color={deck.detail} /> : <Icon name="speaker" color={deck.detail} size={18} />}
            <Label numberOfLines={1} style={{ color: deck.detail, flexShrink: 1, fontSize: 13, fontWeight: '600' }}>{t('듣기')}</Label>
          </Pressable>}
          {onPrevious && <Pressable accessibilityRole="button" accessibilityLabel={t('이전 문장 다시 연습')}
            accessibilityState={{ disabled: locked }} disabled={locked}
            onPress={() => { if (!locked && !voiceActive.current && !saving.current) onPrevious(); }}
            style={({ pressed }) => [pill, { backgroundColor: deck.pill, opacity: locked || pressed ? 0.55 : 1 }]}>
            <Icon name="back" size={18} color={deck.detail} />
          </Pressable>}
          <View pointerEvents="none" aria-hidden style={[pill, { marginStart: 'auto', flexShrink: 1, backgroundColor: deck.pill, opacity: answerDisabled ? 0.55 : 1 }]}>
            <AnswerToggleLabel label={answerLabel} expanded={answerVisible} color={deck.detail} />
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
        <ReviewActionButton result="failure" progress={failureProgress} locked={dragging || !!guide}
          disabled={locked || evaluation?.success === true} onPress={() => { chooseResult(false); }} />
        <ReviewActionButton result="success" progress={successProgress} locked={dragging || !!guide}
          disabled={locked || evaluation?.success === false} onPress={() => { chooseResult(true); }} />
      </View>
      {!speechReview && !message && <Label aria-hidden style={[controlStyles.retryMessage, { color: c.muted, marginTop: 8, opacity: focused ? 0 : 1 }]}>
        {t('왼쪽으로 밀면 다시 연습 · 오른쪽으로 밀면 기억함')}
      </Label>}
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
