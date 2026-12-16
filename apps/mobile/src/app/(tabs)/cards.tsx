import { AnswerUsage } from '../../components/sentence-answer';
import { CardHistory } from '../../components/card-history';
import { Icon } from '../../components/icon';
import { memo, useCallback, useContext, useDeferredValue, useLayoutEffect, useMemo, useRef, useState, type ComponentRef } from 'react';
import { SectionList, Platform, Pressable, ScrollView, TextInput, useWindowDimensions, View, type KeyDownEvent, type ListRenderItem } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BottomMenuInsetContext } from '../../lib/bottom-menu-layout';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import type { Card, StoredStudyEvent } from '../../../../../packages/contracts';
import { useAppLanguage } from '../../lib/app-language';
import { useApp } from '../../lib/state';
import { supabase } from '../../lib/supabase';
import { emptyStudyHistory } from '../../lib/study-library';
import { fitSentenceFontSize, Label, Panel, sentenceTypography, styles, usePalette } from '../../components/ui';
import { rememberedReviewDays, reviewDays } from '../../../../../packages/domain';
import { groupNames, type ClassifiedCard } from '../../../../../packages/domain/practice';

const stages = ['1-day', '3-day', '7-day', '14-day', 'remembered'] as const;
const filters = ['all', ...stages] as const;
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
  const { catalog, history, today, refresh, markAnswerSeen } = useApp(); const c = usePalette();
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
  const sections = useMemo(() => {
    if (!filtered.length) return [];
    if (group !== 'all') return [{ key: group, data: filtered }];
    const matches = normalizedQuery ? new Set(filtered) : undefined;
    return stages.flatMap(key => {
      const items = catalog.groups[key];
      const data = matches ? items.filter(item => matches.has(item)) : items;
      return data.length ? [{ key, data }] : [];
    });
  }, [catalog, group, filtered, normalizedQuery]);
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
    if (visible) markAnswerSeen(cardId);
    setShownAnswers(previous => {
      const ids = new Set(previous?.day === today ? previous.ids : undefined);
      if (visible) ids.add(cardId);
      else ids.delete(cardId);
      return { day: today, ids };
    });
  }, [markAnswerSeen, today]);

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
    <View style={[styles.screen, { flexGrow: 0, gap: 8, paddingTop: Math.max(20, insets.top + 6), paddingBottom: 4 }]}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <Label accessibilityRole="header" style={[styles.title, { flexShrink: 1 }]}>{t('내 문장')}</Label>
        <Label style={{ fontSize: 13, color: c.muted }}>{catalog.groups.all.length}</Label>
        {!!selected.length && <Pressable accessibilityRole="button" accessibilityLabel={`${t(groupNames[group])}, ${t('연습하기')}`}
          onPress={() => router.push({ pathname: '/practice', params: { group } })}
          style={{ marginStart: 'auto', minHeight: 44, justifyContent: 'center' }}>
          <Label style={{ backgroundColor: c.selected, borderRadius: 16, overflow: 'hidden', paddingHorizontal: 13, paddingVertical: 5,
            fontSize: 13, lineHeight: 20, fontWeight: '700' }}>{t('연습하기')}</Label>
        </Pressable>}
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 15, backgroundColor: c.card, borderRadius: 16 }}>
        <Icon name="search" size={17} color={c.muted} />
        <TextInput accessibilityLabel={t('문장 검색')} placeholder={t('내 문장 검색')} placeholderTextColor={c.muted}
          value={query} onChangeText={setQuery} clearButtonMode="while-editing"
          style={{ flex: 1, minHeight: 44, fontSize: 15, color: c.ink }} />
      </View>
      <ScrollView accessibilityRole="tablist" accessibilityLabel={t('복습 그룹')} horizontal showsHorizontalScrollIndicator={false}
        contentContainerStyle={{ flexGrow: 1, gap: 6 }}>
        {filters.map((value, index) => {
          const active = group === value;
          const count = catalog.groups[value].length;
          return <Pressable key={value} nativeID={`sentence-tab-${value}`} accessibilityRole="tab" accessibilityLabel={`${t(groupNames[value])} ${t('{count}문장', { count })}`}
            aria-selected={active} tabIndex={Platform.OS === 'web' && !active ? -1 : 0}
            ref={node => { if (node) tabRefs.current.set(value, node); else tabRefs.current.delete(value); }}
            onPress={() => selectGroup(value)} onKeyDown={event => handleTabKey(event, index)}
            style={({ pressed }) => ({ flexGrow: 1, flexShrink: 0, minWidth: 44, minHeight: 44, justifyContent: 'center', opacity: pressed ? 0.65 : 1 })}>
            <Label style={{ fontSize: 13, lineHeight: 19, fontWeight: '600', color: active ? c.background : c.ink, textAlign: 'center',
              borderRadius: 18, overflow: 'hidden', paddingHorizontal: 13, paddingVertical: 8, backgroundColor: active ? c.ink : c.card }}>
              {t(value === '1-day' ? '매일' : groupNames[value])}
            </Label>
          </Pressable>;
        })}
      </ScrollView>
      {!!moveMessage && <Label accessibilityLiveRegion="polite" style={styles.subtitle}>{moveMessage}</Label>}
    </View>
    <SectionList key={group} sections={sections} stickySectionHeadersEnabled={false}
      renderSectionHeader={({ section }) => group === 'all' ? <View style={{ flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 9 }}>
        <Label style={{ color: c.muted, fontSize: 13, lineHeight: 18, fontWeight: '600' }}>{t(section.key === '1-day' ? '매일' : groupNames[section.key])}</Label>
        <Label style={{ color: c.muted, fontSize: 13, lineHeight: 18 }}>{section.data.length}</Label>
      </View> : null}
      renderItem={renderItem} keyExtractor={sentenceKey} ItemSeparatorComponent={SentenceSeparator}
      role="tabpanel" aria-labelledby={`sentence-tab-${group}`} style={{ flex: 1 }}
      contentContainerStyle={[styles.screen, { gap: 0, paddingTop: 0, paddingBottom: 16 + menuInset }]}
      keyboardShouldPersistTaps="handled" initialNumToRender={8} maxToRenderPerBatch={8} windowSize={7}
      ListHeaderComponent={group !== 'all' || !!normalizedQuery ?
        <Label style={{ fontSize: 12, lineHeight: 18, marginVertical: 8, color: c.muted }}>
          {normalizedQuery ? t('검색 결과 {count}문장', { count: filtered.length }) : `${t(groupNames[group])} ${t('{count}문장', { count: selected.length })}`}
          {` · ${groupDescription}`}
        </Label> : undefined}
      ListEmptyComponent={<Label style={styles.subtitle}>{t(normalizedQuery ? '일치하는 문장이 없어요.' : catalog.groups.all.length ? '이 그룹에는 아직 문장이 없어요.' : '아직 저장된 문장이 없어요.')}</Label>} />
  </View>;
}

const SentenceListCard = memo(function SentenceListCard({ card, history, textLayoutKey, answerVisible, movingCard, onAnswerVisibilityChange, onMoveToDaily }: {
  card: Card; history: readonly StoredStudyEvent[]; textLayoutKey: string; answerVisible: boolean; movingCard: string | null;
  onAnswerVisibilityChange(id: string, visible: boolean): void; onMoveToDaily?(id: string): Promise<void>;
}) {
  const c = usePalette();
  const { t } = useAppLanguage();
  const [details, setDetails] = useState(false);

  const sentence = answerVisible ? card.answer : card.source;
  return <Panel style={{ paddingHorizontal: 16, paddingVertical: 9, borderRadius: 17, gap: 4,
    backgroundColor: answerVisible ? c.home.deck.stage : c.card }}>
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
      <Pressable accessibilityRole="button" accessibilityLabel={`${sentence}, ${t(answerVisible ? '원문 보기' : '정답 보기')}`}
        accessibilityState={{ expanded: answerVisible }} onPress={() => onAnswerVisibilityChange(card.id, !answerVisible)}
        style={{ flex: 1, flexDirection: 'row', minHeight: 44, alignItems: 'center', gap: 12 }}>
        <View style={{ flex: 1, minWidth: 0 }}>
          <ListSentence key={`${textLayoutKey}:${sentence}`} text={sentence} language={answerVisible ? card.target_language : undefined} />
        </View>
      </Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel={t('문장 관리')} accessibilityState={{ expanded: details }}
        onPress={() => setDetails(value => !value)} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
        <View style={{ width: 31, height: 31, borderRadius: 16, backgroundColor: answerVisible ? c.card : c.control,
          justifyContent: 'center', alignItems: 'center', transform: [{ rotate: details ? '90deg' : '0deg' }] }}>
          <Icon name="chevron" color={c.ink} size={15} />
        </View>
      </Pressable>
    </View>
    {details && <>
      {card.answer_usage && <AnswerUsage usage={card.answer_usage} compact />}
      <CardHistory events={history} />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 }}>
        {onMoveToDaily && <Pressable accessibilityRole="button" accessibilityLabel={`${card.source}, ${t('매일로 이동')}`}
          disabled={movingCard !== null} onPress={() => void onMoveToDaily(card.id)}
          style={({ pressed }) => ({ minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 6, opacity: pressed || movingCard ? 0.5 : 1 })}>
          <Icon name="retry" size={16} color={c.ink} />
          <Label style={{ fontSize: 13, fontWeight: '600' }}>{t(movingCard === card.id ? '이동 중…' : '매일로 이동')}</Label>
        </Pressable>}
        <Pressable accessibilityRole="button" accessibilityLabel={`${card.source}, ${t('문장 삭제')}`}
          onPress={() => router.push({ pathname: '/delete-cards', params: { id: card.id } })}
          style={{ marginStart: 'auto', minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <Icon name="trash" color={c.reviewButton.failure.ink} size={16} />
          <Label style={{ fontSize: 13, color: c.reviewButton.failure.ink }}>{t('문장 삭제')}</Label>
        </Pressable>
      </View>
    </>}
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
