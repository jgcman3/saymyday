import { useEffect, useRef, useState } from 'react';
import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { randomUUID } from 'expo-crypto';
import { useAppLanguage } from '../lib/app-language';
import { useApp } from '../lib/state';
import { api } from '../lib/supabase';
import { clearAnswerAudio } from '../lib/answer-audio';
import { Button, Label, Panel, Screen, styles } from '../components/ui';
export default function DeleteCards() {
  const { id, all } = useLocalSearchParams<{ id?: string; all?: string }>();
  const { profile, cards, refresh } = useApp();
  const { t } = useAppLanguage();
  const [busy, setBusy] = useState(false), [error, setError] = useState('');
  const request = useRef<string | null>(null), inFlight = useRef(false), mounted = useRef(true);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  const deleteAll = all === 'true' && !id;
  const card = cards.find(card => card.id === id);
  if (!profile) return <Redirect href="/" />;
  if (!deleteAll && !id) return <Redirect href="/(tabs)/cards" />;
  async function remove() {
    if (inFlight.current) return;
    inFlight.current = true; setBusy(true); setError('');
    request.current ??= randomUUID();
    try {
      await api({ action: 'delete', requestId: request.current, ...(deleteAll ? { all: true } : { cardId: id }) });
      if (profile) clearAnswerAudio(profile.id, deleteAll ? undefined : id);
      await refresh();
      if (mounted.current) router.replace('/(tabs)/cards');
    } catch {
      if (mounted.current) setError(t('삭제 결과를 확인하지 못했어요. 다시 누르면 같은 요청으로 확인해요.'));
    } finally {
      inFlight.current = false;
      if (mounted.current) setBusy(false);
    }
  }
  return <Screen onBack={() => router.canGoBack() ? router.back() : router.replace('/(tabs)/cards')} backDisabled={busy}>
    <Label style={styles.title}>{t(deleteAll ? '모든 문장을 삭제할까요?' : '이 문장을 삭제할까요?')}</Label>
    <Panel>
      <Label>{deleteAll ? t('저장된 모든 문장과 연결된 학습 기록이 삭제돼요.') : card?.source ?? t('선택한 문장')}</Label>
      <Label style={styles.subtitle}>{t('문장과 연결된 모든 번역 및 학습 기록이 영구 삭제돼요. 과거 일별 성과·연속 학습·달성 목표는 유지돼요. 삭제한 문장은 복구할 수 없어요. 이미 사용한 문장 등록 횟수는 돌아오지 않아요.')}</Label>
    </Panel>
    <Button title={t(busy ? '삭제 중…' : deleteAll ? '전체 영구 삭제' : '문장 영구 삭제')} disabled={busy} onPress={() => void remove()} />
    {!!error && <Label accessibilityRole="alert">{error}</Label>}
  </Screen>;
}
