import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Platform, StyleSheet, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { RecordingPresets, requestRecordingPermissionsAsync, setAudioModeAsync, useAudioRecorder } from 'expo-audio';
import { File } from 'expo-file-system';
import type { SpeechReview } from '../../../../packages/contracts';
import { api } from '../lib/supabase';
import { startBrowserRecording } from '../lib/browser-recording';
import { registrationLimitReached } from '../lib/creation-input';
import { useAiConsent } from '../lib/ai-consent';
import { useAppLanguage } from '../lib/app-language';
import type { MessageKey } from '../lib/translation';
import { StudyControlButton } from './study-control-button';
import { Label } from './ui';

type Phase = 'idle' | 'preparing' | 'recording' | 'processing';
type Capture = { cancelled: boolean; started: number; stopping: boolean; stop?: () => Promise<{ uri: string; blob?: Blob }>; timer?: ReturnType<typeof setTimeout> };
const options = { ...RecordingPresets.HIGH_QUALITY, numberOfChannels: 1, bitRate: 64000 };
const recordingLimitMs = 30_000;
const instruction = '버튼을 누르면 녹음이 시작돼요. 다 말하면 다시 눌러 주세요.';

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

export function SpeechRecorder({
  disabled, locked = false, onText, onBusy, onError, reviewCardId, onReview,
  consumeAutoStart, showHint = false, suspended = false, guideText, inControlRow = false,
}: {
  reviewCardId?: string; onReview?(review: SpeechReview): void;
  disabled: boolean; locked?: boolean; onText?(text: string): void; onBusy?(busy: boolean): void; onError(message: string): void;
  consumeAutoStart?(): boolean; showHint?: boolean; suspended?: boolean; guideText?: string; inControlRow?: boolean;
}) {
  const { t } = useAppLanguage();
  const { request } = useAiConsent();
  const blocked = disabled || locked || suspended;
  const recorder = useAudioRecorder(options);
  const current = useRef<Capture | null>(null);
  const [phase, setPhase] = useState<Phase>('idle');
  const callbacks = useRef({ onText, onBusy, onError, onReview, blocked, t, request });
  useEffect(() => { callbacks.current = { onText, onBusy, onError, onReview, blocked, t, request }; }, [onText, onBusy, onError, onReview, blocked, t, request]);

  const finish = useCallback(async (capture: Capture) => {
    if (!capture.stop || capture.stopping) return;
    capture.stopping = true;
    clearTimeout(capture.timer);
    const duration = Math.min(recordingLimitMs, Date.now() - capture.started);
    if (!capture.cancelled) setPhase('processing');
    let uri: string | undefined;
    let uploading = false;
    try {
      const result = await capture.stop();
      uri = result.uri;
      if (capture.cancelled) return;
      if (duration < 300) {
        callbacks.current.onError(callbacks.current.t('녹음이 너무 짧아요. 다시 말해 주세요.'));
        return;
      }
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
        if (!capture.cancelled && !callbacks.current.blocked) callbacks.current.onText?.(resultText.source);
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
    capture.cancelled = true;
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

  const start = useCallback(async () => {
    if (callbacks.current.blocked || current.current) return;
    const capture: Capture = { cancelled: false, started: 0, stopping: false };
    current.current = capture;
    setPhase('preparing'); callbacks.current.onBusy?.(true); callbacks.current.onError('');
    try {
      if (!await callbacks.current.request() || capture.cancelled) return;
      if (Platform.OS === 'web') {
        if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') throw new Error('unavailable');
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        if (capture.cancelled) { stream.getTracks().forEach(track => track.stop()); return; }
        capture.stop = startBrowserRecording(stream, () => { void finish(capture); }).stop;
      } else {
        const permission = await requestRecordingPermissionsAsync();
        if (!permission.granted) throw new Error('permission_denied');
        if (capture.cancelled) return;
        await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
        if (capture.cancelled) return;
        await recorder.prepareToRecordAsync();
        capture.stop = async () => { await recorder.stop(); if (!recorder.uri) throw new Error('recording_failed'); return { uri: recorder.uri }; };
        if (capture.cancelled) { await finish(capture); return; }
        recorder.record();
        if (!recorder.isRecording) throw new Error('recording_failed');
      }
      capture.started = Date.now();
      setPhase('recording');
      capture.timer = setTimeout(() => { void finish(capture); }, recordingLimitMs);
    } catch {
      if (!capture.cancelled) callbacks.current.onError(callbacks.current.t(reviewCardId ? '마이크 권한과 연결을 확인해 주세요.' : '마이크 권한과 연결을 확인해 주세요. 직접 입력할 수도 있어요.'));
      capture.cancelled = true;
      await finish(capture);
    } finally {
      if (!capture.stop && current.current === capture) {
        if (Platform.OS !== 'web') await setAudioModeAsync({ allowsRecording: false }).catch(() => {});
        current.current = null; setPhase('idle'); callbacks.current.onBusy?.(false);
      }
    }
  }, [finish, recorder, reviewCardId]);

  useFocusEffect(useCallback(() => cancel, [cancel]));
  useFocusEffect(useCallback(() => {
    if (!consumeAutoStart) return;
    const timer = setTimeout(() => {
      if (consumeAutoStart()) void start();
    }, 0);
    return () => clearTimeout(timer);
  }, [consumeAutoStart, start]));

  function toggleRecording() {
    const capture = current.current;
    if (capture) void finish(capture);
    else void start();
  }

  const recording = phase === 'recording';
  const processing = phase === 'processing';
  const addingSentence = !reviewCardId;
  const buttonLabel = t(recording ? '듣고 있어요... 멈추기' : processing ? '확인 중…' : '말하기');

  return <View style={[styles.recorder, inControlRow ? styles.rowRecorder : styles.centeredRecorder, addingSentence && styles.creationRecorder]}>
    {guideText && phase === 'idle' && !suspended && <View style={styles.guide}>
      <View aria-hidden pointerEvents="none" style={styles.guideTail} />
      <Label style={styles.guideText}>{guideText}</Label>
    </View>}
    <StudyControlButton tone="mic" circular={addingSentence} compact={inControlRow} processing={processing}
      recordingDurationMs={recording ? recordingLimitMs : undefined}
      accessibilityLabel={buttonLabel}
      accessibilityHint={phase === 'idle' ? guideText ?? t(instruction) : undefined}
      disabled={disabled || suspended || phase === 'preparing' || processing} locked={locked} onPress={toggleRecording} />
    {showHint && !suspended && <Label accessibilityLiveRegion="polite" style={styles.hint}>
      {recording || processing ? buttonLabel : t('한 번 눌러 시작하고, 다시 눌러 마쳐요.')}
    </Label>}
  </View>;
}

const styles = StyleSheet.create({
  recorder: { alignItems: 'center', maxWidth: 280, gap: 8 },
  centeredRecorder: { alignSelf: 'center', width: '82%' },
  rowRecorder: { flex: 1, minWidth: 0 },
  creationRecorder: { paddingVertical: 8, gap: 16 },
  hint: { fontSize: 13, lineHeight: 20, opacity: 0.75, textAlign: 'center' },
  guide: { width: '100%', maxWidth: 290, paddingHorizontal: 14, paddingVertical: 10, marginBottom: 5,
    borderRadius: 14, borderWidth: 1, borderColor: '#A85A3D', backgroundColor: '#FFF2EA' },
  guideTail: { position: 'absolute', bottom: -6, left: '50%', marginLeft: -5, width: 10, height: 10,
    backgroundColor: '#FFF2EA', borderRightWidth: 1, borderBottomWidth: 1, borderColor: '#A85A3D', transform: [{ rotate: '45deg' }] },
  guideText: { textAlign: 'center', color: '#4F2B1E', fontSize: 14, lineHeight: 21, fontWeight: '600' },
});
