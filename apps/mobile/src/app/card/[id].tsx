import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { randomUUID } from 'expo-crypto';
import { useAudioPlayer } from 'expo-audio';
import { useApp } from '../../lib/state';
import { api, supabase } from '../../lib/supabase';
import { Button, Label, Panel, Screen, styles, usePalette } from '../../components/ui';
export default function CardScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <CardPractice key={id} id={id} />;
}
function CardPractice({ id }: { id: string }) {
  const { cards, profile, refresh } = useApp(); const c = usePalette(); const player = useAudioPlayer(null);
  const card = cards.find(card => card.id === id);
  const [back, setBack] = useState(false); const [busy, setBusy] = useState(false); const [message, setMessage] = useState('');
  const [evaluation, setEvaluation] = useState<{ id: string; success: boolean } | null>(null);
  if (!profile) return <Redirect href="/" />;
  if (!card) return <Screen><Label>카드를 불러올 수 없어요.</Label><Button title="내 카드로 돌아가기" onPress={() => router.replace('/(tabs)/cards')} /></Screen>;
  async function flip() {
    if (busy) return;
    if (back) { setBack(false); return; }
    setBusy(true); setMessage('');
    try { const result = await supabase.rpc('expose_answer', { p_card: id }); if (result.error) throw result.error; setBack(true); }
    catch { setMessage('연결을 확인하고 다시 눌러 주세요.'); }
    finally { setBusy(false); }
  }
  async function evaluate(success: boolean) {
    setBusy(true); setMessage(''); player.pause();
    const attempt = evaluation ?? { id: randomUUID(), success }; setEvaluation(attempt);
    try {
      const result = await supabase.rpc('record_study', { p_card: id, p_event: attempt.id, p_success: attempt.success });
      if (result.error) throw result.error;
      await refresh();
      const next = cards[cards.findIndex(card => card.id === id) + 1];
      if (next) router.replace({ pathname: '/card/[id]', params: { id: next.id } });
      else router.replace('/(tabs)');
    } catch { setMessage('결과를 저장하지 못했어요. 같은 결과로 다시 시도해 주세요.'); }
    finally { setBusy(false); }
  }
  async function listen() {
    setBusy(true); setMessage('');
    try {
      const result = await api<{ pending?: boolean; url?: string }>({ action: 'listen', cardId: id });
      if (result.pending) { setMessage('음성을 준비하고 있어요. 잠시 후 다시 눌러 주세요.'); return; }
      if (!result.url) throw new Error('missing_audio');
      player.replace(result.url); player.play();
    } catch { setMessage('음성을 준비하지 못했어요. 잠시 후 다시 시도해 주세요.'); }
    finally { setBusy(false); }
  }
  return <Screen><Label style={styles.subtitle}>{back ? '학습할 표현' : '내 표현'}</Label><View style={{ marginVertical: 16 }}><View style={{ position: 'absolute', inset: 0, backgroundColor: c.border, borderRadius: 24, transform: [{ rotate: '-3deg' }] }} /><Pressable accessibilityRole="button" accessibilityLabel={back ? '원문 보기' : '카드 뒤집기'} disabled={busy} onPress={() => void flip()}><Panel style={{ minHeight: 300, justifyContent: 'center' }}><Label style={{ fontSize: 30, lineHeight: 42, fontWeight: '600', textAlign: 'center' }}>{back ? card.answer : card.source}</Label><Label style={[styles.subtitle, { textAlign: 'center' }]}>카드를 눌러 뒤집기</Label></Panel></Pressable></View>{back && <Button title={busy ? '준비 중…' : '정답 음성 듣기'} secondary disabled={busy} onPress={() => void listen()} />}<View style={{ flexDirection: 'row', gap: 12 }}><View style={{ flex: 1 }}><Button title="실패" secondary disabled={busy || evaluation?.success === true} onPress={() => void evaluate(false)} /></View><View style={{ flex: 1 }}><Button title="성공" disabled={busy || evaluation?.success === false} onPress={() => void evaluate(true)} /></View></View>{!!message && <Label accessibilityRole="alert">{message}</Label>}</Screen>;
}
