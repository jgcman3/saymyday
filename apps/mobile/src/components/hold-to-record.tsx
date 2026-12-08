import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Platform, Pressable, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { RecordingPresets, requestRecordingPermissionsAsync, setAudioModeAsync, useAudioRecorder } from 'expo-audio';
import Svg, { Circle, Path } from 'react-native-svg';
import { api } from '../lib/supabase';
import { startBrowserRecording } from '../lib/browser-recording';
import { Label, usePalette } from './ui';

type Phase = 'idle' | 'preparing' | 'recording' | 'processing';
type Capture = { held: boolean; cancelled: boolean; started: number; stopping: boolean; stop?: () => Promise<{ uri: string; blob?: Blob }>; timer?: ReturnType<typeof setTimeout> };
const options = { ...RecordingPresets.HIGH_QUALITY, numberOfChannels: 1, bitRate: 64000 };

export function HoldToRecord({ disabled, onText, onBusy, onError, compact = false, minimal = false, floating = false, reviewCardId, onReview }: {
  reviewCardId?: string; onReview?(result: 'success' | 'failure' | 'retry'): Promise<void>;
  floating?: boolean; minimal?: boolean; compact?: boolean; disabled: boolean; onText(text: string): void; onBusy(busy: boolean): void; onError(message: string): void;
}) {
  const c = usePalette();
  const diameter = floating ? 76 : compact ? 64 : 104;
  const recorder = useAudioRecorder(options);
  const current = useRef<Capture | null>(null);
  const [phase, setPhase] = useState<Phase>('idle');
  const [seconds, setSeconds] = useState(0);
  const callbacks = useRef({ onText, onBusy, onError, onReview });
  useEffect(() => { callbacks.current = { onText, onBusy, onError, onReview }; }, [onText, onBusy, onError, onReview]);

  const finish = useCallback(async (capture: Capture) => {
    if (!capture.stop || capture.stopping) return;
    capture.stopping = true;
    clearTimeout(capture.timer);
    const duration = Math.min(30_000, Date.now() - capture.started);
    let uri: string | undefined;
    try {
      const result = await capture.stop();
      uri = result.uri;
      if (capture.cancelled) return;
      if (duration < 300) { callbacks.current.onError('버튼을 누른 채로 표현을 말해 주세요.'); return; }
      setPhase('processing');
      const body = new FormData();
      body.append('durationMs', String(duration));
      if (result.blob) {
        const extension = result.blob.type.includes('mp4') ? 'm4a' : result.blob.type.includes('ogg') ? 'ogg' : 'webm';
        body.append('audio', result.blob, `speech.${extension}`);
      } else {
        // React Native's FormData accepts a local URI descriptor instead of a browser Blob.
        body.append('audio', { uri, name: 'speech.m4a', type: 'audio/mp4' } as unknown as Blob);
      }
      if (reviewCardId) {
        body.append('action', 'speech'); body.append('cardId', reviewCardId);
        const result = await api<{ result: 'success' | 'failure' | 'retry' }>(body);
        if (!capture.cancelled) await callbacks.current.onReview?.(result.result);
      } else {
        const resultText = await api<{ source: string }>(body);
        if (!capture.cancelled) callbacks.current.onText(resultText.source);
      }
    } catch (error) {
      if (!capture.cancelled) {
        const code = error instanceof Error ? error.message : '';
        callbacks.current.onError(reviewCardId ? '다시 말해 주세요. 결과는 기록하지 않았어요.' : code === 'stt_not_configured' ? '음성 인식 서버가 아직 연결되지 않았어요. 지금은 직접 입력해 주세요.'
          : code === 'quota_exhausted' ? '오늘 담을 수 있는 표현을 모두 담았어요. 내일 이어가요.'
          : code === 'too_many_requests' ? '잠시 쉬었다가 다시 말해 주세요.'
          : '말을 인식하지 못했어요. 다시 말하거나 직접 입력해 주세요.');
      }
    } finally {
      if (Platform.OS === 'web' && uri) URL.revokeObjectURL(uri);
      if (Platform.OS !== 'web') await setAudioModeAsync({ allowsRecording: false }).catch(() => {});
      if (current.current === capture) {
        current.current = null;
        setPhase('idle'); callbacks.current.onBusy(false);
      }
    }
  }, [reviewCardId]);

  const cancel = useCallback(() => {
    const capture = current.current;
    if (!capture) return;
    capture.cancelled = true; capture.held = false;
    void finish(capture);
  }, [finish]);
  useFocusEffect(useCallback(() => () => cancel(), [cancel]));
  useEffect(() => {
    const subscription = AppState.addEventListener('change', state => { if (state !== 'active') cancel(); });
    const hide = () => { if (document.hidden) cancel(); };
    if (Platform.OS === 'web') document.addEventListener('visibilitychange', hide);
    return () => { subscription.remove(); if (Platform.OS === 'web') document.removeEventListener('visibilitychange', hide); };
  }, [cancel]);
  useEffect(() => {
    if (phase !== 'recording') return;
    const timer = setInterval(() => setSeconds(Math.min(30, (Date.now() - (current.current?.started ?? Date.now())) / 1000)), 200);
    return () => clearInterval(timer);
  }, [phase]);

  async function start() {
    if (disabled || current.current) return;
    const capture: Capture = { held: true, cancelled: false, started: 0, stopping: false };
    current.current = capture;
    setSeconds(0); setPhase('preparing'); onBusy(true); onError('');
    try {
      if (Platform.OS === 'web') {
        if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') throw new Error('unavailable');
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        if (!capture.held || capture.cancelled) { stream.getTracks().forEach(track => track.stop()); return; }
        capture.stop = startBrowserRecording(stream, () => { void finish(capture); }).stop;
      } else {
        const permission = await requestRecordingPermissionsAsync();
        if (!permission.granted) throw new Error('permission_denied');
        if (!capture.held || capture.cancelled) return;
        await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
        await recorder.prepareToRecordAsync();
        recorder.record();
        capture.stop = async () => { await recorder.stop(); if (!recorder.uri) throw new Error('recording_failed'); return { uri: recorder.uri }; };
      }
      capture.started = Date.now();
      if (!capture.held || capture.cancelled) { capture.cancelled = true; await finish(capture); return; }
      setPhase('recording');
      capture.timer = setTimeout(() => { capture.held = false; void finish(capture); }, 30_000);
    } catch {
      if (!capture.cancelled) onError(reviewCardId ? '마이크 권한과 연결을 확인해 주세요.' : '마이크 권한과 연결을 확인해 주세요. 직접 입력할 수도 있어요.');
      capture.cancelled = true;
      await finish(capture);
    } finally {
      if (!capture.stop && current.current === capture) {
        current.current = null; setPhase('idle'); onBusy(false);
        if (Platform.OS !== 'web') void setAudioModeAsync({ allowsRecording: false }).catch(() => {});
      }
    }
  }

  return <View style={{ alignItems: 'center', gap: compact ? 2 : 14, paddingVertical: floating ? 0 : compact ? 4 : 10, ...(reviewCardId ? { width: diameter, height: floating ? diameter : 124, flexShrink: 0 } : {}) }}>
    <Pressable accessibilityRole="button" accessibilityLabel={reviewCardId ? "말해서 정답 확인" : compact ? "오늘 한 말을 담아보세요" : "누르고 말하기"} accessibilityHint="누르는 동안 녹음하고 손을 떼면 글자로 바꿉니다. 최대 30초입니다."
      accessibilityState={{ disabled: disabled || phase === 'processing' }}
      disabled={disabled || phase === 'processing'} onPressIn={() => void start()}
      onPressOut={() => { const capture = current.current; if (capture) { capture.held = false; void finish(capture); } }}
      style={{ width: diameter, height: diameter, borderRadius: diameter / 2, borderWidth: compact ? 5 : 0, borderColor: c.card, alignItems: 'center', justifyContent: 'center', backgroundColor: phase === 'recording' ? c.ink : c.accent, opacity: disabled || phase === 'processing' ? 0.5 : 1 }}>
      {phase === 'recording' && <View pointerEvents="none" style={{ position: 'absolute', inset: 0 }}>
        <Svg width="100%" height="100%" viewBox="0 0 104 104" aria-hidden>
          <Circle cx={52} cy={52} r={48} fill="none" stroke={c.border} strokeWidth={4} />
          <Circle cx={52} cy={52} r={48} fill="none" stroke={c.accent} strokeWidth={4} strokeLinecap="round" strokeDasharray={`${2 * Math.PI * 48}`} strokeDashoffset={2 * Math.PI * 48 * (1 - seconds / 30)} rotation={-90} origin="52, 52" />
        </Svg>
      </View>}
      <Svg width={compact ? 24 : 38} height={compact ? 24 : 38} viewBox="0 0 24 24" fill="none" stroke={phase === 'recording' ? c.background : '#20201E'} strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round"><Path d="M9 5a3 3 0 0 1 6 0v7a3 3 0 0 1-6 0V5ZM5 10v2a7 7 0 0 0 14 0v-2M12 19v3M8 22h8" /></Svg>
    </Pressable>
    {!reviewCardId && (!minimal || phase !== 'idle') && <Label accessibilityLiveRegion="polite" style={{ fontWeight: '600', fontSize: compact ? 11 : 16, lineHeight: compact ? 16 : 24 }}>{compact ? (phase === 'recording' ? `${Math.floor(seconds)}초` : phase === 'processing' ? '인식 중…' : phase === 'preparing' ? '준비 중…' : '오늘 한 말을 담아보세요') : phase === 'recording' ? `듣고 있어요 · ${Math.floor(seconds)} / 30초` : phase === 'preparing' ? '마이크 준비 중…' : phase === 'processing' ? (reviewCardId ? '확인 중…' : '말한 내용을 글자로 바꾸고 있어요…') : '누르고 말하기'}</Label>}
    {reviewCardId && <View pointerEvents="none" style={{ position: 'absolute', ...(floating ? { bottom: diameter + 8 } : { top: 128 }), left: (diameter - 180) / 2, width: 180, alignItems: 'center' }}>
      <Label accessibilityLiveRegion="polite" style={{ fontSize: 13, lineHeight: 20, color: c.muted, textAlign: 'center' }}>{phase === 'recording' ? `${Math.floor(seconds)} / 30초` : phase === 'preparing' ? '마이크 준비 중…' : phase === 'processing' ? '확인 중…' : ''}</Label>
    </View>}
    {!compact && !minimal && <Label style={{ fontSize: 13, color: c.muted }}>누른 채로 말하고, 끝나면 손을 떼세요.</Label>}
  </View>;
}
