import { CardHistory } from '../../components/card-history';
import { Icon } from '../../components/icon';
import { useCallback, useRef, useState, type ComponentRef } from 'react';
import { Platform, Pressable, ScrollView, TextInput, View, type KeyDownEvent } from 'react-native';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import type { Card, StoredStudyEvent } from '../../../../../packages/contracts';
import { useApp } from '../../lib/state';
import { exposeCardAnswer, supabase } from '../../lib/supabase';
import { Label, Panel, Screen, styles, usePalette } from '../../components/ui';
import { classifyCards, groupNames, inGroup } from '../../../../../packages/domain/practice';

const filters = ['all', '1-day', '3-day', '7-day', '14-day', 'remembered'] as const;
type SentenceFilter = typeof filters[number];

export default function Cards() {
  const { cards, events, today, refresh } = useApp(); const c = usePalette();
  const [query, setQuery] = useState('');
  const [movingCard, setMovingCard] = useState<string | null>(null);
  const [moveMessage, setMoveMessage] = useState('');
  const tabRefs = useRef(new Map<SentenceFilter, ComponentRef<typeof Pressable>>());
  const params = useLocalSearchParams<{ group?: string }>();
  const group = filters.find(value => value === params.group) ?? 'all';
  useFocusEffect(useCallback(() => { setQuery(''); }, []));
  const items = classifyCards(cards, events, today);
  const historyByCard = new Map<string, typeof events>();
  for (const event of events) {
    const history = historyByCard.get(event.card_id) ?? [];
    history.push(event);
    historyByCard.set(event.card_id, history);
  }
  const normalizedQuery = query.toLocaleLowerCase();
  const selected = items.filter(item => inGroup(item, group));
  const filtered = selected.filter(({ card }) => `${card.source}\n${card.answer}`.toLocaleLowerCase().includes(normalizedQuery));

  function selectGroup(value: SentenceFilter) {
    setQuery('');
    router.setParams({ group: value });
  }

  async function moveToDaily(cardId: string) {
    if (movingCard) return;
    setMovingCard(cardId);
    setMoveMessage('');
    try {
      const result = await supabase.rpc('reset_card_review', { p_card: cardId });
      if (result.error) throw result.error;
      await refresh();
      setMoveMessage('매일 그룹으로 옮겼어요.');
    } catch { setMoveMessage('문장을 옮기는 중 문제가 생겼어요. 다시 시도해 주세요.'); }
    finally { setMovingCard(null); }
  }

  function handleTabKey(event: KeyDownEvent, index: number) {
    const { key } = event.nativeEvent;
    if (key !== 'ArrowLeft' && key !== 'ArrowRight' && key !== ' ') return;
    event.preventDefault();
    const offset = key === 'ArrowRight' ? 1 : key === 'ArrowLeft' ? -1 : 0;
    const next = filters[(index + offset + filters.length) % filters.length];
    selectGroup(next);
    tabRefs.current.get(next)?.focus();
  }

  return <Screen>
    <View style={{ gap: 12 }}>
      <TextInput accessibilityLabel="문장 검색" placeholder="내 문장 검색" placeholderTextColor={c.muted} value={query} onChangeText={setQuery} style={{ paddingHorizontal: 16, minHeight: 48, borderRadius: 14, fontSize: 15, color: c.ink, backgroundColor: c.card, borderWidth: 1, borderColor: c.border }} />
      <ScrollView accessibilityRole="tablist" accessibilityLabel="복습 그룹" horizontal showsHorizontalScrollIndicator={false}
        style={{ borderBottomWidth: 1, borderBottomColor: c.border }} contentContainerStyle={{ flexGrow: 1 }}>
        {filters.map((value, index) => {
          const active = group === value;
          const count = items.filter(item => inGroup(item, value)).length;
          return <Pressable key={value} nativeID={`sentence-tab-${value}`} accessibilityRole="tab" accessibilityLabel={`${groupNames[value]} ${count}문장`}
            aria-selected={active} tabIndex={Platform.OS === 'web' && !active ? -1 : 0}
            ref={node => { if (node) tabRefs.current.set(value, node); else tabRefs.current.delete(value); }}
            onPress={() => selectGroup(value)} onKeyDown={event => handleTabKey(event, index)}
            style={({ pressed }) => ({ flexGrow: 1, flexShrink: 0, minWidth: 44, minHeight: 52, paddingHorizontal: 6,
              alignItems: 'center', justifyContent: 'center', borderBottomWidth: 2,
              borderBottomColor: active ? c.ink : 'transparent', opacity: pressed ? 0.65 : 1 })}>
            <Label style={{ fontSize: 13, lineHeight: 19, fontWeight: active ? '700' : '500', color: active ? c.ink : c.muted }}>{value === '1-day' ? '매일' : groupNames[value]}</Label>
            <Label style={{ color: c.muted, fontSize: 11, lineHeight: 15, fontVariant: ['tabular-nums'] }}>{count}</Label>
          </Pressable>;
        })}
      </ScrollView>
    </View>
    {!!moveMessage && <Label accessibilityLiveRegion="polite" style={styles.subtitle}>{moveMessage}</Label>}
    <View role="tabpanel" aria-labelledby={`sentence-tab-${group}`} style={{ gap: 12 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 44 }}>
        <Label style={{ fontSize: 12, color: c.muted }}>{query ? `검색 결과 ${filtered.length}` : `${groupNames[group]} ${selected.length}`}문장</Label>
        {!!selected.length && <Pressable accessibilityRole="button" accessibilityLabel={`${groupNames[group]} 연습하기`} onPress={() => router.push({ pathname: '/practice', params: { group } })} style={{ flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 44, paddingLeft: 12 }}>
          <Label style={{ fontSize: 13, fontWeight: '600' }}>연습하기</Label><Icon name="arrow" size={16} color={c.ink} />
        </Pressable>}
      </View>
      {filtered.map(({ card, group: cardGroup }) => <SentenceListCard key={`${today}:${card.id}`} card={card}
        history={historyByCard.get(card.id) ?? []} movingCard={movingCard}
        onMoveToDaily={cardGroup === 'remembered' ? moveToDaily : undefined} />)}
      {!filtered.length && <Label style={styles.subtitle}>{query ? '일치하는 문장이 없어요.' : cards.length ? '이 그룹에는 아직 문장이 없어요.' : '아직 저장된 문장이 없어요.'}</Label>}
    </View>
  </Screen>;
}

function SentenceListCard({ card, history, movingCard, onMoveToDaily }: {
  card: Card; history: readonly StoredStudyEvent[]; movingCard: string | null; onMoveToDaily?(id: string): Promise<void>;
}) {
  const c = usePalette();
  const [back, setBack] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const pending = useRef(false);
  const text = back ? card.answer : card.source;

  async function flip() {
    if (pending.current) return;
    if (back) { setBack(false); return; }
    pending.current = true;
    setBusy(true); setMessage('');
    try {
      await exposeCardAnswer(card.id);
      setBack(true);
    } catch { setMessage('연결을 확인하고 다시 눌러 주세요.'); }
    finally { pending.current = false; setBusy(false); }
  }

  return <Panel style={{ padding: 18, borderRadius: 18, gap: 10 }}>
    <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 8 }}>
      <Pressable accessibilityRole="button" accessibilityLabel={`${text}, ${back ? '원문 보기' : '정답 보기'}`}
        accessibilityState={{ disabled: busy }} disabled={busy} onPress={() => void flip()}
        style={{ flex: 1, minHeight: 44, justifyContent: 'center' }}>
        <Label style={{ fontSize: 18, lineHeight: 27, fontWeight: '600' }}>{text}</Label>
      </Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel={`${card.source} 문장 삭제`}
        onPress={() => router.push({ pathname: '/delete-cards', params: { id: card.id } })}
        style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
        <Icon name="trash" color={c.muted} size={16} />
      </Pressable>
    </View>
    {!!message && <Label accessibilityRole="alert" style={styles.subtitle}>{message}</Label>}
    {onMoveToDaily && <Pressable accessibilityRole="button" accessibilityLabel={`${card.source}, 매일로 이동`}
      disabled={movingCard !== null} onPress={() => void onMoveToDaily(card.id)}
      style={({ pressed }) => ({ minHeight: 44, alignSelf: 'flex-end', flexDirection: 'row', alignItems: 'center', gap: 6,
        paddingHorizontal: 6, opacity: pressed || movingCard ? 0.5 : 1 })}>
      <Icon name="retry" size={16} color={c.ink} />
      <Label style={{ fontSize: 13, fontWeight: '600' }}>{movingCard === card.id ? '이동 중…' : '매일로 이동'}</Label>
    </Pressable>}
    <CardHistory events={history} />
  </Panel>;
}
