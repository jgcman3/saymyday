import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { HoldToRecord } from './hold-to-record';
import { useHomeGuideAnchors } from './first-home-guide';
import { reviewControlTones, StudyControlButton } from './study-control-button';
import { languageNames } from '../lib/language-names';
import { canStartReviewSwipe, swipeReview, swipeReviewDistance } from '../lib/swipe-review';
import { Icon } from './icon';
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { ActivityIndicator, Animated, PanResponder, Platform, Pressable, StyleSheet, useColorScheme, useWindowDimensions, View } from 'react-native';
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
import { Button, Label, Panel, Screen, ScreenBottomInset, FloatingBack, sentenceTypography, usePalette } from './ui';

const speechPreviewMs = 2000;
const nativeCardAnimation = Platform.OS !== 'web';
const reviewActions = {
  failure: { color: reviewControlTones.failure.base, icon: 'retry', label: '다시 연습', hint: '왼쪽으로 밀어도 선택할 수 있어요.' },
  success: { color: reviewControlTones.success.base, icon: 'check', label: '기억함', hint: '오른쪽으로 밀어도 선택할 수 있어요.' },
} as const;
const speechRetryMessages = {
  unclear_audio: '음성이 또렷하지 않아요. 다시 말해 주세요.',
  unclear_language: '말한 언어를 확인하기 어려워요. 학습 언어로 다시 말해 주세요.',
  unclear_transcript: '인식된 문장의 뜻이 분명하지 않아요. 확인하고 다시 말해 주세요.',
  unconfirmed_meaning: '자동 판정을 확정하지 못했어요. 인식된 문장을 보고 직접 선택하거나 다시 말해 주세요.',
  unavailable: '음성 판정에 연결하지 못했어요. 다시 시도해 주세요.',
} as const;
const cardFaceStyle = { minHeight: 114, minWidth: 0, paddingHorizontal: 10, paddingVertical: 4, justifyContent: 'center' } as const;
const sentenceFaceStyle = { width: '100%', minWidth: 0, flexShrink: 0, justifyContent: 'center' } as const;
const cardTextHeight = cardFaceStyle.minHeight - 2 * cardFaceStyle.paddingVertical;
const cardControlSize = 44;
const cardInfoStyle = { fontSize: 13, lineHeight: 18 } as const;
const cardControlStyle = { width: cardControlSize, height: cardControlSize, alignItems: 'center', justifyContent: 'center' } as const;
const cardDepth = {
  light: { edge: '#DEDDD6', shadow: 'rgba(32,32,30,0.13)', sheen: 'rgba(255,255,255,0.70)' },
  dark: { edge: '#302F2D', shadow: 'rgba(0,0,0,0.36)', sheen: 'rgba(255,255,255,0.08)' },
} as const;
const cardFontSize = 30;
const minimumCardFontSize = 16;
type GradedSpeech = Exclude<SpeechReview, { result: 'retry' }>;

function speechResultLabel(review: GradedSpeech, t: ReturnType<typeof useAppLanguage>['t']): string {
  if (review.result === 'success') return review.acceptedWord
    ? t('정답이에요. ‘{word}’ 발음으로 이해했어요.', { word: review.acceptedWord }) : t('정답이에요.');
  if (review.reason === 'grammar') return t('문법을 다시 확인해 주세요.');
  if (review.reason === 'usage') return t('회화 표현을 다시 확인해 주세요.');
  return t('정답과 뜻이 달라요.');
}

function CardSentence({ text, selectable = false }: { text: string; selectable?: boolean }) {
  const [fontSize, setFontSize] = useState(cardFontSize);
  return <Label selectable={selectable}
    style={[sentenceTypography, { width: '100%', minWidth: 0, flexShrink: 0, fontSize, lineHeight: Math.round(fontSize * 1.4), textAlign: 'center' }]}
    onLayout={({ nativeEvent: { layout: { height } } }) => {
      if (height <= cardTextHeight || fontSize <= minimumCardFontSize) return;
      // Keep very long sentences readable by letting the card grow once it reaches the minimum size.
      const estimatedSize = Math.floor(fontSize * Math.sqrt(cardTextHeight / height));
      setFontSize(Math.max(minimumCardFontSize, estimatedSize));
    }}>{text}</Label>;
}

function ReviewActionButton({ result, progress, disabled, flipping, onPress }: {
  result: keyof typeof reviewActions;
  progress: Animated.AnimatedInterpolation<number>;
  disabled: boolean;
  flipping: boolean;
  onPress(): void;
}) {
  const { t } = useAppLanguage();
  const { color, icon, label, hint } = reviewActions[result];
  return <StudyControlButton tone={result} icon={icon} accessibilityLabel={t(label)} accessibilityHint={t(hint)}
    disabled={disabled} locked={flipping} onPress={onPress}>
    <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { opacity: Animated.multiply(progress, 0.24), backgroundColor: color }]} />
  </StudyControlButton>;
}

const controlStyles = StyleSheet.create({
  row: { flexDirection: 'row', alignSelf: 'center', justifyContent: 'center', alignItems: 'center', gap: 24 },
});

export function PracticeCard({ id, mode, title, onComplete, header, footer, onExit, onPrevious, position }: {
  id: string; mode: 'practice' | 'review'; title?: string; header?: ReactNode; footer?: ReactNode; onExit?(): void; onPrevious?(): void;
  onComplete(success: boolean, speech?: ReviewSpeech): void;
  position?: { current: number; total: number };
}) {
  const { cardById, history, profile, recordStudy, today } = useApp(); const c = usePalette(); const player = useAudioPlayer(null);
  const { t } = useAppLanguage();
  const depth = cardDepth[useColorScheme() === 'dark' ? 'dark' : 'light'];
  const insets = useSafeAreaInsets();
  const guide = useHomeGuideAnchors();
  const { width, fontScale } = useWindowDimensions();
  const textLayoutKey = `${width}:${fontScale}`;
  const bottomInset = Math.max(16, insets.bottom + 8) + 72;
  const card = cardById.get(id);
  const isReview = mode === 'review';
  // Keep the stage of this attempt visible while its result refreshes the study history.
  const [stageLabel] = useState(() => {
    if (!card) return null;
    return reviewStageLabel(projectStudy({ createdDay: card.created_day, restartDay: card.review_restart_day }, history.get(id) ?? emptyStudyHistory, today));
  });
  const [back, setBack] = useState(false);
  const [pendingAction, setPendingAction] = useState<'flip' | 'save' | 'listen' | null>(null);
  const [message, setMessage] = useState('');
  const [evaluation, setEvaluation] = useState<{ id: string; success: boolean; spoken: boolean; saved: boolean } | null>(null);
  const [speechReview, setSpeechReview] = useState<SpeechReview | null>(null);
  const [showSpeechResult, setShowSpeechResult] = useState(false);
  const cancelSpeechPreview = useRef<(() => void) | null>(null);
  const mounted = useRef(true);
  const [dragX] = useState(() => new Animated.Value(0));
  const [dragging, setDragging] = useState(false);
  const [cardWidth, setCardWidth] = useState(320);
  const exitDistance = cardWidth + 80;
  const exitProgress = dragX.interpolate({ inputRange: [-exitDistance, 0, exitDistance], outputRange: [1, 0, 1], extrapolate: 'clamp' });
  const arcLift = Animated.multiply(Animated.multiply(exitProgress, Animated.subtract(1, exitProgress)), -64);
  const tilt = dragX.interpolate({ inputRange: [-exitDistance, 0, exitDistance], outputRange: ['-10deg', '0deg', '10deg'], extrapolate: 'clamp' });
  const threshold = swipeReviewDistance(cardWidth);
  const failureProgress = dragX.interpolate({ inputRange: [-threshold, 0], outputRange: [1, 0], extrapolate: 'clamp' });
  const successProgress = dragX.interpolate({ inputRange: [0, threshold], outputRange: [0, 1], extrapolate: 'clamp' });
  const failureFeedback = evaluation ? Number(!evaluation.success) : failureProgress;
  const successFeedback = evaluation ? Number(evaluation.success) : successProgress;
  const lastDrag = useRef(0);
  const cardMoved = useRef(false);
  const exposing = useRef(false);
  const saving = useRef(false);
  const [voiceBusy, setVoiceBusy] = useState(false);
  const voiceActive = useRef(false);
  const speechGraded = speechReview !== null && speechReview.result !== 'retry';
  const busy = pendingAction !== null;
  const flipping = pendingAction === 'flip';
  const actionsDisabled = (busy && !flipping) || voiceBusy || speechGraded;
  const locked = actionsDisabled || flipping;
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      cancelSpeechPreview.current?.();
      dragX.stopAnimation();
    };
  }, [dragX]);
  async function flip() {
    if (locked || exposing.current || voiceActive.current || saving.current || Date.now() - lastDrag.current < 350) return;
    if (back) { player.pause(); setBack(false); return; }
    if (!isReview) { setMessage(''); setBack(true); return; }
    exposing.current = true;
    setPendingAction('flip'); setMessage('');
    try {
      await exposeCardAnswer(id);
      if (mounted.current) setBack(true);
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
      if (!mounted.current) return;
      if (preview) {
        await preview;
        if (!mounted.current) return;
        setShowSpeechResult(true);
      }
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
      if (!result.url) throw new Error('missing_audio');
      const source = cardAudioUrl(result.url);
      await setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true });
      if (!mounted.current) return;
      player.replace(source); player.play();
    } catch { setMessage(t('음성을 준비하지 못했어요. 잠시 후 다시 시도해 주세요.')); }
    finally { setPendingAction(null); }
  }
  function resetDrag() {
    Animated.spring(dragX, { toValue: 0, useNativeDriver: nativeCardAnimation, tension: 100, friction: 12, overshootClamping: true }).start();
  }
  const swipe = useRef({ locked, cardWidth, evaluate });
  useLayoutEffect(() => { swipe.current = { locked, cardWidth, evaluate }; });

  // Keep the same responder when locking the surrounding scroll view triggers a render.
  const [pan] = useState(() => PanResponder.create({
    onMoveShouldSetPanResponderCapture: (_, gesture) => {
      if (gesture.numberActiveTouches !== 1) return false;
      const { dx, dy } = gesture;
      if (Math.max(Math.abs(dx), Math.abs(dy)) > 10) cardMoved.current = true;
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
      if (result !== null) void swipe.current.evaluate(result);
      else resetDrag();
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
  const faceText = back ? card.answer : card.source;
  const microphone = <HoldToRecord disabled={back || busy || !!evaluation} reviewCardId={id} onText={() => {}}
    onBusy={value => { voiceActive.current = value; setVoiceBusy(value); if (value) setSpeechReview(null); }} onError={setMessage}
    onReview={review => {
      if (!mounted.current) return;
      setSpeechReview(review);
      if (review.result !== 'retry') void evaluate(review.result === 'success', review);
    }} />;
  return <View style={{ flex: 1, backgroundColor: c.background }}><ScreenBottomInset.Provider value={bottomInset}><Screen footer={footer} scroll={guide?.scroll} scrollEnabled={!dragging} bounces={false}>
    {header}
    <View {...pan.panHandlers} onLayout={event => setCardWidth(event.nativeEvent.layout.width)} style={{ marginVertical: 8 }}>
      <View pointerEvents="none" style={{ position: 'absolute', inset: 0, backgroundColor: c.border, borderRadius: 24, transform: [{ rotate: '-3deg' }] }} />
      <Animated.View style={{
        opacity: dragX.interpolate({ inputRange: [-400, -180, 0, 180, 400], outputRange: [0, 1, 1, 1, 0], extrapolate: 'clamp' }),
        transform: [{ translateX: dragX }, { translateY: arcLift }, { rotate: tilt }],
      }}>
      <View pointerEvents="none" style={[StyleSheet.absoluteFill, { borderRadius: 22, backgroundColor: depth.edge,
        transform: [{ translateY: 4 }], boxShadow: `0px 5px 16px ${depth.shadow}` }]} />
      <Panel style={{ paddingHorizontal: 14, paddingVertical: 8, gap: 0,
        boxShadow: `inset 0px 2px 3px ${depth.sheen}` }}>
        <Animated.View pointerEvents="none" style={{ position: 'absolute', inset: 0, borderRadius: 22, backgroundColor: reviewActions.success.color,
          opacity: Animated.multiply(successFeedback, 0.18) }} />
        <Animated.View pointerEvents="none" style={{ position: 'absolute', inset: 0, borderRadius: 22, backgroundColor: reviewActions.failure.color,
          opacity: Animated.multiply(failureFeedback, 0.18) }} />
        <View pointerEvents="none" style={{ position: 'absolute', top: 12, left: 16, right: 16, flexDirection: 'row', justifyContent: 'space-between' }}>
          <Animated.View style={{ opacity: failureFeedback }}><Icon name={reviewActions.failure.icon} size={28} color={reviewActions.failure.color} /></Animated.View>
          <Animated.View style={{ opacity: successFeedback }}><Icon name={reviewActions.success.icon} size={28} color={reviewActions.success.color} /></Animated.View>
        </View>
        {/* Matching the control row's height keeps the sentence centered in the card. */}
        <View ref={guide?.card} collapsable={guide ? false : undefined} style={{ minHeight: cardControlSize, paddingHorizontal: 36 }}>
          {title && !speechGraded && <Label accessibilityRole="header" style={[cardInfoStyle, { fontWeight: '600', textAlign: 'center' }]}>{title}</Label>}
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', alignItems: 'center', gap: 10 }}>
            {stageLabel && <Label style={[cardInfoStyle, { color: c.muted, fontWeight: '600' }]}>{t(stageLabel)}</Label>}
            {position && <Label accessibilityLabel={t('{total}개 문장 중 {current}번째', position)} accessibilityLiveRegion="polite"
              style={[cardInfoStyle, { color: c.muted, fontVariant: ['tabular-nums'] }]}>
              {position.current}/{position.total}
            </Label>}
          </View>
          {speechGraded && <Label accessibilityLiveRegion="polite" style={{ fontSize: 14, lineHeight: 20, fontWeight: '600', color: showSpeechResult ? c.ink : c.muted, textAlign: 'center' }}>
            {showSpeechResult ? speechResultLabel(speechReview, t) : t('이렇게 들었어요')}
          </Label>}
        </View>
        {speechGraded ? <View accessibilityLiveRegion="polite" style={cardFaceStyle}>
          <CardSentence key={`${textLayoutKey}:${speechReview.transcript}`} text={speechReview.transcript} selectable />
        </View> : <Pressable accessibilityRole="button" accessibilityLabel={faceText}
          accessibilityLanguage={back ? card.target_language : profile.source_language}
          accessibilityHint={t(back ? '원문 보기' : '정답 보기')} accessibilityState={{ disabled: locked }} disabled={locked}
          onPressIn={() => { cardMoved.current = false; }} onPress={() => { if (!cardMoved.current) void flip(); }} style={cardFaceStyle}>
          {/* Both faces contribute to one layout, and only the active face is visible. */}
          <View pointerEvents="none" style={{ flexDirection: 'row' }}>
            <View style={[sentenceFaceStyle, { opacity: back ? 0 : 1 }]} aria-hidden={back}
              accessibilityElementsHidden={back} importantForAccessibility={back ? 'no-hide-descendants' : 'auto'}>
              <CardSentence key={`${textLayoutKey}:${card.source}`} text={card.source} />
            </View>
            <View style={[sentenceFaceStyle, { marginStart: '-100%', opacity: back ? 1 : 0 }]} aria-hidden={!back}
              accessibilityElementsHidden={!back} importantForAccessibility={back ? 'auto' : 'no-hide-descendants'}>
              <CardSentence key={`${textLayoutKey}:${card.answer}`} text={card.answer} />
            </View>
          </View>
        </Pressable>}
        <View style={{ minHeight: cardControlSize, flexDirection: 'row', justifyContent: 'flex-end', alignItems: 'center', gap: 8 }}>
          {onPrevious && <Pressable accessibilityRole="button" accessibilityLabel={t('이전 문장 다시 연습')}
            accessibilityState={{ disabled: locked }} disabled={locked}
            onPress={() => { if (!locked && !voiceActive.current && !saving.current) onPrevious(); }}
            style={({ pressed }) => ({ marginRight: 'auto', minHeight: cardControlSize, flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 8, opacity: locked || pressed ? 0.4 : 1 })}>
            <Icon name="back" size={18} color={c.muted} />
            <Label style={{ color: c.muted, fontSize: 14 }}>{t('이전 문장')}</Label>
          </Pressable>}
          {back && <Pressable accessibilityRole="button" accessibilityLabel={t(busy ? '음성 준비 중' : '정답 음성 듣기')} accessibilityState={{ disabled: locked }} disabled={locked} onPress={() => void listen()} style={[cardControlStyle, { borderRadius: cardControlSize / 2, backgroundColor: c.background }]}>
            {busy ? <ActivityIndicator size="small" color={c.ink} /> : <Icon name="speaker" color={c.ink} size={22} />}
          </Pressable>}
          <Pressable accessibilityRole="button" accessibilityLabel={t(back ? '원문으로 뒤집기' : '정답으로 뒤집기')} accessibilityState={{ disabled: locked }} disabled={locked} onPress={() => void flip()} style={[cardControlStyle, { opacity: locked ? 0.4 : 1 }]}>
            <Icon name="flip" color={c.muted} size={22} />
          </Pressable>
        </View>
      </Panel>
      </Animated.View>
    </View>
    {isReview && speechGraded && !busy && !evaluation?.saved && !!message && <Button title={t('결과 다시 저장')}
      disabled={voiceBusy} onPress={() => void evaluate(speechReview.result === 'success', speechReview)} />}
    <View ref={guide?.practice} collapsable={guide ? false : undefined} style={controlStyles.row}>
      {!speechGraded && <ReviewActionButton result="failure" progress={failureProgress} flipping={flipping}
        disabled={actionsDisabled || evaluation?.success === true} onPress={() => void evaluate(false)} />}
      {microphone}
      {!speechGraded && <ReviewActionButton result="success" progress={successProgress} flipping={flipping}
        disabled={actionsDisabled || evaluation?.success === false} onPress={() => void evaluate(true)} />}
    </View>
    {speechReview?.result === 'retry' && <Panel>
      {!!speechReview.transcript && <View style={{ gap: 4 }}>
        <Label style={{ fontSize: 13, color: c.muted }}>{t('이렇게 들었어요')}</Label>
        <Label selectable>{speechReview.transcript}</Label>
      </View>}
      <Label accessibilityLiveRegion="polite">{speechReview.reason === 'wrong_language'
        ? t('{language}로 인식되지 않았어요. 다시 말해 주세요.', { language: t(languageNames[profile.target_language]) })
        : t(speechReview.reason ? speechRetryMessages[speechReview.reason] : '답의 뜻을 판단하기 어려워요. 다시 말해 주세요.')}</Label>
    </Panel>}
    {!!message && <Label accessibilityRole="alert">{message}</Label>}
  </Screen></ScreenBottomInset.Provider>
    {onExit && <FloatingBack onPress={onExit} />}
  </View>;
}
