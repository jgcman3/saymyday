import { getCreationInput, clearCreationInput } from '../lib/creation-input';
import { useEffect, useState } from 'react';
import { TextInput } from 'react-native';
import { Redirect, router } from 'expo-router';
import { randomUUID } from 'expo-crypto';
import { useApp } from '../lib/state';
import { api, supabase } from '../lib/supabase';
import { Button, Label, Panel, Screen, styles, usePalette } from '../components/ui';
import { HoldToRecord } from '../components/hold-to-record';
import type { Preview } from '../../../../packages/contracts';
export default function Create() {
  const { profile, refresh } = useApp(); const c = usePalette();
  const [source, setSource] = useState(getCreationInput); const [preview, setPreview] = useState<Preview | null>(null);
  const [recordingBusy, setRecordingBusy] = useState(false);
  const [busy, setBusy] = useState(false); const [message, setMessage] = useState('');
  const [requestId, setRequestId] = useState(randomUUID);
  useEffect(() => { clearCreationInput(); }, []);
  if (!profile) return <Redirect href="/" />;
  async function translate() {
    setBusy(true); setMessage('');
    try {
      const result = await api<Preview | { clarification: string }>({ action: 'preview', source });
      if ('clarification' in result) { setMessage(result.clarification); return; }
      setPreview(result); setRequestId(randomUUID());
    } catch (e) {
      const code = e instanceof Error ? e.message : '';
      setMessage(code === 'quota_exhausted' ? '오늘 담을 수 있는 표현을 모두 담았어요. 내일 이어가요.' : code === 'fixture_phrase_only' ? '로컬 고정 예시: 커피 한 잔 주세요.' : '표현을 만들지 못했어요. 잠시 후 다시 시도해 주세요.');
    }
    finally { setBusy(false); }
  }
  async function save() {
    if (!preview) return;
    setBusy(true); setMessage('');
    try {
      const result = await supabase.rpc('save_card', { p_preview: preview.token, p_request: requestId });
      if (result.error) { setMessage(result.error.message.includes('quota_exhausted') ? '오늘 담을 수 있는 표현을 모두 담았어요. 내일 이어가요.' : '저장하지 못했어요. 다시 시도해 주세요.'); return; }
      await refresh(); router.replace('/(tabs)/cards');
    } catch { setMessage('연결을 확인한 후 다시 시도해 주세요.'); }
    finally { setBusy(false); }
  }
  return <Screen onBack={() => router.canGoBack() ? router.back() : router.replace('/(tabs)/cards')} backDisabled={busy}><Label style={styles.title}>평소에 자주 하는 말은?</Label><Label style={styles.subtitle}>늘 쓰는 표현을 말하거나 적어 주세요. 배우고 싶은 언어로 바꿔 드릴게요.</Label>{!preview ? <><HoldToRecord disabled={busy} onText={setSource} onBusy={setRecordingBusy} onError={setMessage} /><Label style={styles.subtitle}>직접 입력하거나, 인식된 내용을 확인해 주세요.</Label><TextInput accessibilityLabel="원문 표현" editable={!busy && !recordingBusy} multiline value={source} onChangeText={setSource} maxLength={500} placeholder="예: 커피 한 잔 주세요." placeholderTextColor={c.muted} style={[styles.input, { color: c.ink, borderColor: c.border }]} /><Button title={busy ? '표현을 찾고 있어요…' : '학습할 표현 확인하기'} disabled={busy || recordingBusy || !source.trim()} onPress={() => void translate()} /></> : <><Panel><Label style={styles.subtitle}>내 표현</Label><Label>{preview.source}</Label><Label style={styles.subtitle}>학습할 표현</Label><Label style={{ fontSize: 26, lineHeight: 36, fontWeight: '600' }}>{preview.answer}</Label>{!!preview.note && <Label style={styles.subtitle}>{preview.note}</Label>}</Panel><Label style={styles.subtitle}>의미가 맞는지 확인해 주세요. 저장한 표현은 수정할 수 없어요.</Label><Button title={busy ? '저장 중…' : '확인하고 저장하기'} disabled={busy} onPress={() => void save()} /><Button title="원문 다시 입력하기" secondary disabled={busy} onPress={() => setPreview(null)} /></>}{!!message && <Label accessibilityRole="alert">{message}</Label>}</Screen>;
}
