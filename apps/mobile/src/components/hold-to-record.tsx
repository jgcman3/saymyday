import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Platform, Pressable, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { RecordingPresets, requestRecordingPermissionsAsync, setAudioModeAsync, useAudioRecorder } from 'expo-audio';
import { File } from 'expo-file-system';
import Svg, { Circle } from 'react-native-svg';
import type { SpeechReview } from '../../../../packages/contracts';
import { api } from '../lib/supabase';
import { startBrowserRecording } from '../lib/browser-recording';
import { registrationLimitReached } from '../lib/creation-input';
import { useAppLanguage } from '../lib/app-language';
import type { MessageKey } from '../lib/translation';
import { Icon } from './icon';
import { Label, usePalette } from './ui';

type Phase = 'idle' | 'preparing' | 'recording' | 'processing';
type Capture = { held: boolean; cancelled: boolean; started: number; stopping: boolean; stop?: () => Promise<{ uri: string; blob?: Blob }>; timer?: ReturnType<typeof setTimeout> };
const options = { ...RecordingPresets.HIGH_QUALITY, numberOfChannels: 1, bitRate: 64000 };

function recordingErrorMessage(error: unknown, uploading: boolean, reviewing: boolean): MessageKey {
  const code = error instanceof Error ? error.message : '';
  if (!uploading || code === 'invalid_audio') return '녹음 파일을 읽지 못했어요. 다시 말해 주세요.';
  if (code === 'unauthorized') return '로그인 상태를 확인하고 다시 말해 주세요.';
  if (reviewing) return '음성 판정에 연결하지 못했어요. 연결을 확인하고 다시 말해 주세요.';

  switch (code) {
    case 'stt_not_configured': return '음성 인식 서버가 아직 연결되지 않았어요. 지금은 직접 입력해 주세요.';
    case 'quota_exhausted': return registrationLimitReached;
    case 'too_many_requests': return '잠시 쉬었다가 다시 말해 주세요.';
    case 'speech_not_recognized':
    case 'invalid_expression': return '말을 인식하지 못했어요. 다시 말하거나 직접 입력해 주세요.';
    default: return '음성 인식 서비스에 연결하지 못했어요. 잠시 후 다시 시도해 주세요.';
  }
}

export function HoldToRecord({
  disabled, onText, onBusy, onError, compact = false, minimal = false, floating = false, reviewCardId, onReview,
  mode = 'hold', consumeAutoStart, suspended = false,
}: {
  reviewCardId?: string; onReview?(review: SpeechReview): void;
  floating?: boolean; minimal?: boolean; compact?: boolean; disabled: boolean; onText(text: string): void; onBusy?(busy: boolean): void; onError(message: string): void;
  mode?: 'hold' | 'toggle'; consumeAutoStart?(): boolean; suspended?: boolean;
}) {
  const c = usePalette();
  const { t } = useAppLanguage();
  const toggle = mode === 'toggle';
  const blocked = disabled || suspended;
  const diameter = floating ? 76 : compact ? 64 : 104;
  const recorder = useAudioRecorder(options);
  const current = useRef<Capture | null>(null);
  const [phase, setPhase] = useState<Phase>('idle');
  const [seconds, setSeconds] = useState(0);
  const callbacks = useRef({ onText, onBusy, onError, onReview, blocked, t });
  useEffect(() => { callbacks.current = { onText, onBusy, onError, onReview, blocked, t }; }, [onText, onBusy, onError, onReview, blocked, t]);

  const finish = useCallback(async (capture: Capture) => {
    if (!capture.stop || capture.stopping) return;
    capture.stopping = true;
    clearTimeout(capture.timer);
    const duration = Math.min(30_000, Date.now() - capture.started);
    let uri: string | undefined;
    let uploading = false;
    try {
      const result = await capture.stop();
      uri = result.uri;
      if (capture.cancelled) return;
      if (duration < 300) {
        callbacks.current.onError(callbacks.current.t(reviewCardId ? '버튼을 누른 채로 문장을 말해 주세요.' : '녹음이 너무 짧아요. 다시 말해 주세요.'));
        return;
      }
      setPhase('processing');
      const body = new FormData();
      body.append('durationMs', String(duration));
      if (result.blob) {
        const extension = result.blob.type.includes('mp4') ? 'm4a' : result.blob.type.includes('ogg') ? 'ogg' : 'webm';
        body.append('audio', result.blob, `speech.${extension}`);
      } else {
        const audio = new File(result.uri);
        if (!audio.exists || !audio.size) throw new Error('recording_failed');
        body.append('audio', audio);
      }
      uploading = true;
      if (reviewCardId) {
        body.append('action', 'speech'); body.append('cardId', reviewCardId);
        // Older function instances can still return a language mismatch as a failure.
        const review = await api<SpeechReview | { result: 'failure'; reason: 'wrong_language' }>(body);
        if (!capture.cancelled) callbacks.current.onReview?.(review.result === 'failure' && 'reason' in review && review.reason === 'wrong_language'
          ? { result: 'retry', reason: 'wrong_language' }
          : review);
      } else {
        const resultText = await api<{ source: string }>(body);
        if (!capture.cancelled && !callbacks.current.blocked) callbacks.current.onText(resultText.source);
      }
    } catch (error) {
      if (!capture.cancelled) {
        const message = recordingErrorMessage(error, uploading, Boolean(reviewCardId));
        callbacks.current.onError(message === registrationLimitReached ? message : callbacks.current.t(message));
      }
    } finally {
      if (Platform.OS === 'web' && uri) URL.revokeObjectURL(uri);
      if (Platform.OS !== 'web') await setAudioModeAsync({ allowsRecording: false }).catch(() => {});
      if (current.current === capture) {
        current.current = null;
        setPhase('idle'); callbacks.current.onBusy?.(false);
      }
    }
  }, [reviewCardId]);

  const cancel = useCallback(() => {
    const capture = current.current;
    if (!capture) return;
    capture.cancelled = true; capture.held = false;
    void finish(capture);
  }, [finish]);
  useEffect(() => { if (suspended) cancel(); }, [suspended, cancel]);
  useEffect(() => {
    const subscription = AppState.addEventListener('change', state => {
      // A permission prompt can briefly make the app inactive before recording starts.
      if (state === 'background' || (state !== 'active' && current.current?.stop)) cancel();
    });
    const hide = () => { if (document.hidden) cancel(); };
    if (Platform.OS === 'web') document.addEventListener('visibilitychange', hide);
    return () => { subscription.remove(); if (Platform.OS === 'web') document.removeEventListener('visibilitychange', hide); };
  }, [cancel]);
  useEffect(() => {
    if (phase !== 'recording') return;
    const timer = setInterval(() => setSeconds(Math.min(30, (Date.now() - (current.current?.started ?? Date.now())) / 1000)), 200);
    return () => clearInterval(timer);
  }, [phase]);

  const start = useCallback(async () => {
    if (callbacks.current.blocked || current.current) return;
    const capture: Capture = { held: true, cancelled: false, started: 0, stopping: false };
    current.current = capture;
    setSeconds(0); setPhase('preparing'); callbacks.current.onBusy?.(true); callbacks.current.onError('');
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
      if (!capture.cancelled) callbacks.current.onError(callbacks.current.t(reviewCardId ? '마이크 권한과 연결을 확인해 주세요.' : '마이크 권한과 연결을 확인해 주세요. 직접 입력할 수도 있어요.'));
      capture.cancelled = true;
      await finish(capture);
    } finally {
      if (!capture.stop && current.current === capture) {
        current.current = null; setPhase('idle'); callbacks.current.onBusy?.(false);
        if (Platform.OS !== 'web') void setAudioModeAsync({ allowsRecording: false }).catch(() => {});
      }
    }
  }, [finish, recorder, reviewCardId]);

  useFocusEffect(useCallback(() => {
    const timer = consumeAutoStart ? setTimeout(() => {
      if (consumeAutoStart()) void start();
    }, 0) : undefined;
    return () => { clearTimeout(timer); cancel(); };
  }, [cancel, consumeAutoStart, start]));

  function release() {
    const capture = current.current;
    if (capture) { capture.held = false; void finish(capture); }
  }

  const showingStop = toggle && (phase === 'recording' || phase === 'preparing');
  const buttonLabel = reviewCardId ? '말해서 정답 확인'
    : toggle ? (phase === 'recording' ? '녹음 끝내기' : phase === 'preparing' ? '녹음 취소' : '녹음 시작')
    : compact ? '오늘 한 말을 담아보세요' : '누르고 말하기';
  const elapsed = { seconds: Math.floor(seconds) };
  const durationLabel = t('{seconds} / 30초', elapsed);
  const recordingLabel = compact ? t('{seconds}초', elapsed) : `${t(toggle ? '녹음 중' : '듣고 있어요')} · ${durationLabel}`;
  const captureLabel = phase === 'recording' ? recordingLabel
    : phase === 'preparing' ? t(compact ? '준비 중…' : '마이크 준비 중…')
    : phase === 'processing' ? t(compact ? '인식 중…' : '말한 내용을 글자로 바꾸고 있어요…')
    : t(compact ? '오늘 한 말을 담아보세요' : '누르고 말하기');

  return <View style={{ alignItems: 'center', gap: compact ? 2 : 14, paddingVertical: floating ? 0 : compact ? 4 : 10, ...(reviewCardId ? { width: diameter, height: floating ? diameter : 124, flexShrink: 0 } : {}) }}>
    <Pressable accessibilityRole="button" accessibilityLabel={t(buttonLabel)}
      accessibilityHint={t(reviewCardId ? '누르는 동안 녹음하고 손을 떼면 글자로 바꿉니다. 최대 30초입니다.' : '학습할 문장을 최대 30초까지 녹음합니다.')}
      accessibilityState={{ disabled: blocked || phase === 'processing' }}
      disabled={blocked || phase === 'processing'}
      onPressIn={toggle ? undefined : () => void start()}
      onPressOut={toggle ? undefined : release}
      onPress={toggle ? () => {
        if (!current.current) void start();
        else if (phase === 'preparing') cancel();
        else release();
      } : undefined}
      style={{ width: diameter, height: diameter, borderRadius: diameter / 2, borderWidth: compact ? 5 : 0, borderColor: c.card, alignItems: 'center', justifyContent: 'center', backgroundColor: phase === 'recording' ? c.ink : c.accent, opacity: blocked || phase === 'processing' ? 0.5 : 1 }}>
      {!toggle && phase === 'recording' && <View pointerEvents="none" style={{ position: 'absolute', inset: 0 }}>
        <Svg width="100%" height="100%" viewBox="0 0 104 104" aria-hidden>
          <Circle cx={52} cy={52} r={48} fill="none" stroke={c.border} strokeWidth={4} />
          <Circle cx={52} cy={52} r={48} fill="none" stroke={c.accent} strokeWidth={4} strokeLinecap="round" strokeDasharray={`${2 * Math.PI * 48}`} strokeDashoffset={2 * Math.PI * 48 * (1 - seconds / 30)} transform="rotate(-90 52 52)" />
        </Svg>
      </View>}
      {showingStop
        ? <View style={{ width: 22, height: 22, borderRadius: 4, backgroundColor: phase === 'recording' ? c.background : '#20201E' }} />
        : <Icon name="mic" size={compact ? 24 : 38} color={phase === 'recording' ? c.background : '#20201E'} />}
    </Pressable>
    {toggle && phase === 'recording' && <View accessibilityRole="progressbar" accessibilityLabel={t('녹음 시간')}
      aria-valuemin={0} aria-valuemax={30} aria-valuenow={Math.floor(seconds)}
      style={{ width: '100%', maxWidth: 280, height: 6, borderRadius: 3, backgroundColor: c.border, overflow: 'hidden' }}>
      <View style={{ height: '100%', width: `${seconds / 30 * 100}%`, borderRadius: 3, backgroundColor: c.accent }} />
    </View>}
    {!reviewCardId && (!minimal || phase !== 'idle') && <Label accessibilityLiveRegion="polite" style={{ fontWeight: '600', fontSize: compact ? 11 : 16, lineHeight: compact ? 16 : 24 }}>{captureLabel}</Label>}
    {reviewCardId && <View pointerEvents="none" style={{ position: 'absolute', ...(floating ? { bottom: diameter + 8 } : { top: 128 }), left: (diameter - 180) / 2, width: 180, alignItems: 'center' }}>
      <Label accessibilityLiveRegion="polite" style={{ fontSize: 13, lineHeight: 20, color: c.muted, textAlign: 'center' }}>{phase === 'recording' ? durationLabel : phase === 'preparing' ? t('마이크 준비 중…') : phase === 'processing' ? t('확인 중…') : ''}</Label>
    </View>}
  </View>;
}
