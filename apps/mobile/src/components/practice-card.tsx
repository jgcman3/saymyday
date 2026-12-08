import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { HoldToRecord } from './hold-to-record';
import { swipeReview } from '../lib/swipe-review';
import { Icon } from './icon';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ActivityIndicator, Animated, PanResponder, Pressable, View } from 'react-native';
import { Redirect, router } from 'expo-router';
import { randomUUID } from 'expo-crypto';
import { useAudioPlayer } from 'expo-audio';
import { useApp } from '../lib/state';
import { api, supabase } from '../lib/supabase';
import { Button, Label, Panel, Screen, ScreenBottomInset, FloatingBack, usePalette } from './ui';
export function PracticeCard({ id, onComplete, header, onExit }: { id: string; header?: ReactNode; onExit?(): void; onComplete(success: boolean): void }) {
  const { cards, profile, refresh } = useApp(); const c = usePalette(); const player = useAudioPlayer(null);
  const insets = useSafeAreaInsets();
  const dockBottom = Math.max(16, insets.bottom + 8);
  const dockRight = Math.max(20, insets.right + 12) + 68;
  const card = cards.find(card => card.id === id);
  const [back, setBack] = useState(false); const [busy, setBusy] = useState(false); const [message, setMessage] = useState('');
  const [evaluation, setEvaluation] = useState<{ id: string; success: boolean } | null>(null);
  const mounted = useRef(true);
  const [dragX] = useState(() => new Animated.Value(0));
  const cardWidth = useRef(320);
  const lastDrag = useRef(0);
  const saving = useRef(false);
  const [voiceBusy, setVoiceBusy] = useState(false);
  const voiceActive = useRef(false);
  const locked = busy || voiceBusy;
  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; dragX.stopAnimation(); };
  }, [dragX]);
  if (!profile) return <Redirect href="/" />;
  if (!card) return <Screen><Label>카드를 불러올 수 없어요.</Label><Button title="내 카드로 돌아가기" onPress={() => router.replace('/(tabs)/cards')} /></Screen>;
  async function flip() {
    if (busy || voiceActive.current || saving.current || Date.now() - lastDrag.current < 350) return;
    if (back) { player.pause(); setBack(false); return; }
    setBusy(true); setMessage('');
    try { const result = await supabase.rpc('expose_answer', { p_card: id }); if (result.error) throw result.error; setBack(true); }
    catch { setMessage('연결을 확인하고 다시 눌러 주세요.'); }
    finally { setBusy(false); }
  }
  async function evaluate(success: boolean, fromVoice = false) {
    if (busy || (voiceActive.current && !fromVoice) || saving.current || (evaluation && evaluation.success !== success)) return;
    saving.current = true;
    setBusy(true); setMessage(''); player.pause();
    const attempt = evaluation ?? { id: randomUUID(), success }; setEvaluation(attempt);
    try {
      const result = await supabase.rpc('record_study', { p_card: id, p_event: attempt.id, p_success: attempt.success });
      if (result.error) throw result.error;
      await refresh();
      if (!mounted.current) return;
      // Every input method finishes through the same saved-result animation.
      dragX.stopAnimation();
      const finished = await new Promise<boolean>(resolve => {
        Animated.timing(dragX, {
          toValue: (attempt.success ? 1 : -1) * (cardWidth.current + 80),
          duration: 420, useNativeDriver: false,
        }).start(result => resolve(result.finished));
      });
      if (finished && mounted.current) onComplete(attempt.success);
    } catch {
      if (mounted.current) { resetDrag(); setMessage('결과를 저장하지 못했어요. 같은 결과로 다시 시도해 주세요.'); }
    }
    finally { saving.current = false; setBusy(false); }
  }
  async function listen() {
    setBusy(true); setMessage('');
    try {
      const result = await api<{ pending?: boolean; url?: string }>({ action: 'listen', cardId: id });
      if (!mounted.current) return;
      if (result.pending) { setMessage('음성을 준비하고 있어요. 잠시 후 다시 눌러 주세요.'); return; }
      if (!result.url) throw new Error('missing_audio');
      player.replace(result.url); player.play();
    } catch { setMessage('음성을 준비하지 못했어요. 잠시 후 다시 시도해 주세요.'); }
    finally { setBusy(false); }
  }
  function resetDrag() {
    Animated.spring(dragX, { toValue: 0, useNativeDriver: false, tension: 100, friction: 12 }).start();
  }
  // PanResponder.create registers callbacks; ref access and timestamps run only during gestures.
  /* eslint-disable react-hooks/refs, react-hooks/purity */
  const pan = PanResponder.create({
    onMoveShouldSetPanResponderCapture: (_, gesture) => !locked && !voiceActive.current && !saving.current && gesture.numberActiveTouches === 1 && Math.abs(gesture.dx) > 12 && Math.abs(gesture.dx) > Math.abs(gesture.dy) * 1.5,
    onPanResponderGrant: () => { dragX.stopAnimation(); lastDrag.current = Date.now(); },
    onPanResponderMove: (_, gesture) => { lastDrag.current = Date.now(); dragX.setValue(Math.max(-180, Math.min(180, gesture.dx))); },
    onPanResponderRelease: (_, gesture) => {
      lastDrag.current = Date.now();
      const result = swipeReview(gesture.dx, gesture.dy, cardWidth.current);
      if (result !== null) void evaluate(result);
      else resetDrag();
    },
    onPanResponderTerminationRequest: () => true,
    onPanResponderTerminate: () => { lastDrag.current = Date.now(); resetDrag(); },
  });
  /* eslint-enable react-hooks/refs, react-hooks/purity */
  return <View style={{ flex: 1, backgroundColor: c.background }}><ScreenBottomInset.Provider value={dockBottom + 116}><Screen>
    {header}
    <View onLayout={event => { cardWidth.current = event.nativeEvent.layout.width; }} style={{ marginVertical: 16 }}>
      <View style={{ position: 'absolute', inset: 0, backgroundColor: c.border, borderRadius: 24, transform: [{ rotate: '-3deg' }] }} />
      <Animated.View {...pan.panHandlers} style={{ opacity: dragX.interpolate({ inputRange: [-400, -180, 0, 180, 400], outputRange: [0, 1, 1, 1, 0], extrapolate: 'clamp' }), transform: [{ translateX: dragX }, { rotate: dragX.interpolate({ inputRange: [-180, 0, 180], outputRange: ['-6deg', '0deg', '6deg'], extrapolate: 'clamp' }) }] }}>
      <Panel style={{ padding: 16, gap: 0 }}>
        <Animated.View pointerEvents="none" style={{ position: 'absolute', inset: 0, borderRadius: 22, backgroundColor: '#DDEDE4', opacity: dragX.interpolate({ inputRange: [0, 140], outputRange: [0, 0.4], extrapolate: 'clamp' }) }} />
        <Animated.View pointerEvents="none" style={{ position: 'absolute', inset: 0, borderRadius: 22, backgroundColor: '#F2AD8D', opacity: dragX.interpolate({ inputRange: [-140, 0], outputRange: [0.4, 0], extrapolate: 'clamp' }) }} />
        <View pointerEvents="none" style={{ position: 'absolute', top: 12, left: 16, right: 16, flexDirection: 'row', justifyContent: 'space-between' }}>
          <Animated.View style={{ opacity: dragX.interpolate({ inputRange: [-100, 0], outputRange: [1, 0], extrapolate: 'clamp' }) }}><Icon name="retry" size={28} color={c.ink} /></Animated.View>
          <Animated.View style={{ opacity: dragX.interpolate({ inputRange: [0, 100], outputRange: [0, 1], extrapolate: 'clamp' }) }}><Icon name="check" size={28} color={c.ink} /></Animated.View>
        </View>
        <Pressable accessibilityRole="button" accessibilityLabel={back ? '원문 보기' : '카드 뒤집기'} accessibilityState={{ disabled: locked }} disabled={locked} onPress={() => void flip()} style={{ minHeight: 240, justifyContent: 'center', padding: 12 }}>
          <Label style={{ fontSize: 30, lineHeight: 42, fontWeight: '600', textAlign: 'center' }}>{back ? card.answer : card.source}</Label>
        </Pressable>
        <View style={{ flexDirection: 'row', justifyContent: 'flex-end', gap: 8 }}>
          {back && <Pressable accessibilityRole="button" accessibilityLabel={busy ? '음성 준비 중' : '정답 음성 듣기'} accessibilityState={{ disabled: locked }} disabled={locked} onPress={() => void listen()} style={{ width: 48, height: 48, borderRadius: 24, backgroundColor: c.background, alignItems: 'center', justifyContent: 'center' }}>
            {busy ? <ActivityIndicator size="small" color={c.ink} /> : <Icon name="speaker" color={c.ink} size={22} />}
          </Pressable>}
          <Pressable accessibilityRole="button" accessibilityLabel={back ? '카드 앞면으로 뒤집기' : '카드 뒷면으로 뒤집기'} accessibilityState={{ disabled: locked }} disabled={locked} onPress={() => void flip()} style={{ width: 48, height: 48, alignItems: 'center', justifyContent: 'center', opacity: locked ? 0.4 : 1 }}>
            <Icon name="flip" color={c.muted} size={22} />
          </Pressable>
        </View>
      </Panel>
      </Animated.View>
    </View>
    <View style={{ flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 36 }}>
      <Pressable accessibilityRole="button" accessibilityLabel="다시 연습" accessibilityHint="카드를 왼쪽으로 밀어도 선택할 수 있어요." accessibilityState={{ disabled: locked || evaluation?.success === true }} disabled={locked || evaluation?.success === true} onPress={() => void evaluate(false)} style={({ pressed }) => ({ width: 56, height: 56, borderRadius: 28, borderWidth: 1, borderColor: c.border, backgroundColor: c.card, alignItems: 'center', justifyContent: 'center', opacity: locked || evaluation?.success === true ? 0.4 : pressed ? 0.6 : 1 })}>
        <Icon name="retry" color={c.ink} size={24} />
      </Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel="기억함" accessibilityHint="카드를 오른쪽으로 밀어도 선택할 수 있어요." accessibilityState={{ disabled: locked || evaluation?.success === false }} disabled={locked || evaluation?.success === false} onPress={() => void evaluate(true)} style={({ pressed }) => ({ width: 56, height: 56, borderRadius: 28, backgroundColor: c.ink, alignItems: 'center', justifyContent: 'center', opacity: locked || evaluation?.success === false ? 0.4 : pressed ? 0.6 : 1 })}>
        <Icon name="check" color={c.background} size={24} />
      </Pressable>
    </View>
    {!!message && <Label accessibilityRole="alert">{message}</Label>}
  </Screen></ScreenBottomInset.Provider>
    <View style={{ position: 'absolute', right: dockRight, bottom: dockBottom }}>
      <HoldToRecord minimal floating disabled={back || busy || !!evaluation} reviewCardId={id} onText={() => {}}
        onBusy={value => { voiceActive.current = value; setVoiceBusy(value); }} onError={setMessage}
        onReview={async result => {
          if (!mounted.current) return;
          if (result === 'retry') { setMessage('다시 말해 주세요. 결과는 기록하지 않았어요.'); return; }
          await evaluate(result === 'success', true);
        }} />
    </View>
    {onExit && <FloatingBack onPress={onExit} />}
  </View>;
}
