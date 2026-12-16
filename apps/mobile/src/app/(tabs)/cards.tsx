import { CardHistory } from '../../components/card-history';
import { AnswerToggle } from '../../components/sentence-answer';
import { Icon } from '../../components/icon';
import { memo, useCallback, useContext, useDeferredValue, useLayoutEffect, useMemo, useRef, useState, type ComponentRef } from 'react';
import { FlatList, Platform, Pressable, ScrollView, TextInput, useWindowDimensions, View, type KeyDownEvent, type ListRenderItem } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BottomMenuInsetContext } from '../../lib/bottom-menu-layout';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import type { Card, StoredStudyEvent } from '../../../../../packages/contracts';
import { useAppLanguage } from '../../lib/app-language';
import { useApp } from '../../lib/state';
import { exposeCardAnswer, supabase } from '../../lib/supabase';
import { emptyStudyHistory } from '../../lib/study-library';
import { fitSentenceFontSize, Label, Panel, sentenceTypography, styles, usePalette } from '../../components/ui';
import { rememberedReviewDays, reviewDays } from '../../../../../packages/domain';
import { groupNames, type ClassifiedCard } from '../../../../../packages/domain/practice';

const filters = ['all', '1-day', '3-day', '7-day', '14-day', 'remembered'] as const;
const reviewGroupDays = {
  '3-day': reviewDays[1],
  '7-day': reviewDays[2],
  '14-day': reviewDays[3],
} as const;
type SentenceFilter = typeof filters[number];
type SentenceItem = ClassifiedCard<Card>;
const sentenceKey = (item: SentenceItem) => item.card.id;
const SentenceSeparator = () => <View style={{ height: 8 }} />;

export default function Cards() {
  const { catalog, history, today, refresh } = useApp(); const c = usePalette();
  const { t } = useAppLanguage();
  const insets = useSafeAreaInsets();
  const menuInset = useContext(BottomMenuInsetContext);
  const { width, fontScale } = useWindowDimensions();
  const textLayoutKey = `${width}:${fontScale}`;
  const [query, setQuery] = useState('');
  const deferredQuery = useDeferredValue(query);
  const [shownAnswers, setShownAnswers] = useState<{ day: string; ids: ReadonlySet<string> }>();
  const [movingCard, setMovingCard] = useState<string | null>(null);
  const [moveMessage, setMoveMessage] = useState('');
  const tabRefs = useRef(new Map<SentenceFilter, ComponentRef<typeof Pressable>>());
  const params = useLocalSearchParams<{ group?: string }>();
  const group = filters.find(value => value === params.group) ?? 'all';
  useFocusEffect(useCallback(() => { setQuery(''); }, []));
  const normalizedQuery = query ? deferredQuery.toLocaleLowerCase() : '';
  const selected = catalog.groups[group];
  const filtered = useMemo(() => normalizedQuery
    ? selected.filter(({ card }) => `${card.source}\n${card.answer}`.toLocaleLowerCase().includes(normalizedQuery))
    : selected, [normalizedQuery, selected]);
  const groupDescription = group === 'all' ? t('모든 복습 단계')
    : group === '1-day' ? t('매일 홈에 나와요')
    : group === 'remembered' ? t('{days}일마다 복습해요', { days: rememberedReviewDays })
    : t('{days}일 간격으로 복습해요', { days: reviewGroupDays[group] });

  function selectGroup(value: SentenceFilter) {
    setQuery('');
    router.setParams({ group: value });
  }

  const moveToDaily = useCallback(async (cardId: string) => {
    if (movingCard) return;
    setMovingCard(cardId);
    setMoveMessage('');
    try {
      const result = await supabase.rpc('reset_card_review', { p_card: cardId });
      if (result.error) throw result.error;
      await refresh();
      setMoveMessage(t('매일 그룹으로 옮겼어요.'));
    } catch { setMoveMessage(t('문장을 옮기는 중 문제가 생겼어요. 다시 시도해 주세요.')); }
    finally { setMovingCard(null); }
  }, [movingCard, refresh, t]);

  const setAnswerVisible = useCallback((cardId: string, visible: boolean) => {
    setShownAnswers(previous => {
      const ids = new Set(previous?.day === today ? previous.ids : undefined);
      if (visible) ids.add(cardId);
      else ids.delete(cardId);
      return { day: today, ids };
    });
  }, [today]);

  const renderItem = useCallback<ListRenderItem<SentenceItem>>(({ item: { card, group } }) => (
    <SentenceListCard card={card} history={history.get(card.id) ?? emptyStudyHistory} textLayoutKey={textLayoutKey}
      answerVisible={shownAnswers?.day === today && shownAnswers.ids.has(card.id)} onAnswerVisibilityChange={setAnswerVisible}
      movingCard={group === 'remembered' ? movingCard : null} onMoveToDaily={group === 'remembered' ? moveToDaily : undefined} />
  ), [history, moveToDaily, movingCard, setAnswerVisible, shownAnswers, textLayoutKey, today]);

  function handleTabKey(event: KeyDownEvent, index: number) {
    const { key } = event.nativeEvent;
    if (key !== 'ArrowLeft' && key !== 'ArrowRight' && key !== ' ') return;
    event.preventDefault();
    const offset = key === 'ArrowRight' ? 1 : key === 'ArrowLeft' ? -1 : 0;
    const next = filters[(index + offset + filters.length) % filters.length];
    selectGroup(next);
    tabRefs.current.get(next)?.focus();
  }

  return <View style={{ flex: 1, backgroundColor: c.background }}>
    <View style={[styles.screen, { flexGrow: 0, gap: 12, paddingTop: Math.max(28, insets.top + 12), paddingBottom: 12 }]}>
      <TextInput accessibilityLabel={t('문장 검색')} placeholder={t('내 문장 검색')} placeholderTextColor={c.muted}
        value={query} onChangeText={setQuery}
        style={{ paddingHorizontal: 16, minHeight: 48, borderRadius: 14, fontSize: 15, color: c.ink, backgroundColor: c.control }} />
      <ScrollView accessibilityRole="tablist" accessibilityLabel={t('복습 그룹')} horizontal showsHorizontalScrollIndicator={false}
        contentContainerStyle={{ flexGrow: 1, gap: 4 }}>
        {filters.map((value, index) => {
          const active = group === value;
          const count = catalog.groups[value].length;
          return <Pressable key={value} nativeID={`sentence-tab-${value}`} accessibilityRole="tab" accessibilityLabel={`${t(groupNames[value])} ${t('{count}문장', { count })}`}
            aria-selected={active} tabIndex={Platform.OS === 'web' && !active ? -1 : 0}
            ref={node => { if (node) tabRefs.current.set(value, node); else tabRefs.current.delete(value); }}
            onPress={() => selectGroup(value)} onKeyDown={event => handleTabKey(event, index)}
            style={({ pressed }) => ({ flexGrow: 1, flexShrink: 0, minWidth: 44, minHeight: 52, paddingHorizontal: 6,
              alignItems: 'center', justifyContent: 'center', borderRadius: 14,
              backgroundColor: active ? c.selected : 'transparent', opacity: pressed ? 0.65 : 1 })}>
            <Label style={{ fontSize: 13, lineHeight: 19, fontWeight: active ? '700' : '500', color: active ? c.ink : c.muted }}>{t(value === '1-day' ? '매일' : groupNames[value])}</Label>
            <Label style={{ color: c.muted, fontSize: 11, lineHeight: 15, fontVariant: ['tabular-nums'] }}>{count}</Label>
          </Pressable>;
        })}
      </ScrollView>
      {!!moveMessage && <Label accessibilityLiveRegion="polite" style={styles.subtitle}>{moveMessage}</Label>}
    </View>
    <FlatList key={group} data={filtered} renderItem={renderItem} keyExtractor={sentenceKey} ItemSeparatorComponent={SentenceSeparator}
      role="tabpanel" aria-labelledby={`sentence-tab-${group}`} style={{ flex: 1 }}
      contentContainerStyle={[styles.screen, { gap: 0, paddingTop: 0, paddingBottom: 16 + menuInset }]}
      keyboardShouldPersistTaps="handled" initialNumToRender={8} maxToRenderPerBatch={8} windowSize={7}
      ListHeaderComponent={
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 8, minHeight: 44 }}>
        <Label numberOfLines={1} style={{ maxWidth: '100%', fontSize: 12, color: c.muted }}>
          <Label style={{ fontSize: 12, fontWeight: '600' }}>
            {normalizedQuery ? t('검색 결과 {count}문장', { count: filtered.length }) : `${t(groupNames[group])} ${t('{count}문장', { count: selected.length })}`}
          </Label>
          {` · ${groupDescription}`}
        </Label>
        {!!selected.length && <Pressable accessibilityRole="button" accessibilityLabel={`${t(groupNames[group])}, ${t('연습하기')}`} onPress={() => router.push({ pathname: '/practice', params: { group } })} style={{ flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 44, marginStart: 'auto', paddingHorizontal: 4 }}>
          <Label style={{ fontSize: 13, fontWeight: '600' }}>{t('연습하기')}</Label><Icon name="arrow" size={16} color={c.ink} />
        </Pressable>}
      </View>
      }
      ListEmptyComponent={<Label style={styles.subtitle}>{t(normalizedQuery ? '일치하는 문장이 없어요.' : catalog.groups.all.length ? '이 그룹에는 아직 문장이 없어요.' : '아직 저장된 문장이 없어요.')}</Label>} />
  </View>;
}

const SentenceListCard = memo(function SentenceListCard({ card, history, textLayoutKey, answerVisible, movingCard, onAnswerVisibilityChange, onMoveToDaily }: {
  card: Card; history: readonly StoredStudyEvent[]; textLayoutKey: string; answerVisible: boolean; movingCard: string | null;
  onAnswerVisibilityChange(id: string, visible: boolean): void; onMoveToDaily?(id: string): Promise<void>;
}) {
  const c = usePalette();
  const { t } = useAppLanguage();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const pending = useRef(false);
  async function toggleAnswer() {
    if (pending.current) return;
    if (answerVisible) { onAnswerVisibilityChange(card.id, false); return; }
    pending.current = true;
    setBusy(true); setMessage('');
    try {
      await exposeCardAnswer(card.id);
      onAnswerVisibilityChange(card.id, true);
    } catch { setMessage(t('연결을 확인하고 다시 눌러 주세요.')); }
    finally { pending.current = false; setBusy(false); }
  }

  const sentence = answerVisible ? card.answer : card.source;
  return <Panel style={{ paddingHorizontal: 13, paddingVertical: 8, borderRadius: 18, gap: 4,
    backgroundColor: answerVisible ? c.selected : c.card }}>
    <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 8 }}>
      <View style={{ flex: 1, minWidth: 0, minHeight: 44, justifyContent: 'center' }}>
        <ListSentence key={`${textLayoutKey}:${sentence}`} text={sentence} language={answerVisible ? card.target_language : undefined} />
      </View>
      <Pressable accessibilityRole="button" accessibilityLabel={`${card.source}, ${t('문장 삭제')}`}
        onPress={() => router.push({ pathname: '/delete-cards', params: { id: card.id } })}
        style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
        <Icon name="trash" color={c.muted} size={16} />
      </Pressable>
    </View>
    {!!message && <Label accessibilityRole="alert" style={styles.subtitle}>{message}</Label>}
    {onMoveToDaily && <Pressable accessibilityRole="button" accessibilityLabel={`${card.source}, ${t('매일로 이동')}`}
      disabled={movingCard !== null} onPress={() => void onMoveToDaily(card.id)}
      style={({ pressed }) => ({ minHeight: 44, alignSelf: 'flex-end', flexDirection: 'row', alignItems: 'center', gap: 6,
        paddingHorizontal: 6, opacity: pressed || movingCard ? 0.5 : 1 })}>
      <Icon name="retry" size={16} color={c.ink} />
      <Label style={{ fontSize: 13, fontWeight: '600' }}>{t(movingCard === card.id ? '이동 중…' : '매일로 이동')}</Label>
    </Pressable>}
    <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 8 }}>
      <View style={{ flex: 1, minWidth: 0, alignSelf: 'stretch', justifyContent: 'center' }}>
        <CardHistory events={history} />
      </View>
      <View style={{ maxWidth: '60%' }}>
        <AnswerToggle compact expanded={answerVisible} expandedLabel={t('원문 보기')} disabled={busy} pending={busy} onPress={() => void toggleAnswer()} />
      </View>
    </View>
  </Panel>;
});

function ListSentence({ text, language }: { text: string; language?: string }) {
  const [fontSize, setFontSize] = useState(15);
  const content = useRef<ComponentRef<typeof View>>(null);
  const fit = useCallback((height: number) => setFontSize(fitSentenceFontSize(fontSize, 12, height, 63)), [fontSize]);

  useLayoutEffect(() => {
    if (Platform.OS !== 'web') return;
    let current = true;
    content.current?.measure((_x, _y, _width, height) => { if (current) fit(height); });
    return () => { current = false; };
  }, [fit]);

  return <View ref={content} collapsable={false} onLayout={({ nativeEvent: { layout: { height } } }) => fit(height)}>
    <Label accessibilityLanguage={language} accessibilityLiveRegion="polite"
      style={[sentenceTypography, { fontSize, lineHeight: Math.round(fontSize * 1.4) }]}>{text}</Label>
  </View>;
}
