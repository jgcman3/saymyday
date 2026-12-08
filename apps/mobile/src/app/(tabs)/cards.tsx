import { CardHistory } from '../../components/card-history';
import { Icon } from '../../components/icon';
import { useCallback, useState } from 'react';
import { Pressable, ScrollView, TextInput, View } from 'react-native';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useApp } from '../../lib/state';
import { Label, Panel, Screen, styles, usePalette } from '../../components/ui';
import { localDay } from '../../../../../packages/domain';
import { classifyCards, groupNames, inGroup, type PracticeGroup } from '../../../../../packages/domain/practice';
export default function Cards() {
  const { cards, events, profile } = useApp(); const c = usePalette();
  const [query, setQuery] = useState('');
  const params = useLocalSearchParams<{ group?: string }>();
  const group: PracticeGroup = (Object.keys(groupNames) as PracticeGroup[]).find(value => value === params.group) ?? 'all';
  useFocusEffect(useCallback(() => { setQuery(''); }, []));
  const today = localDay(new Date(), profile?.timezone ?? 'UTC');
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
  return <Screen>
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
      <Label style={styles.title}>내 카드</Label>
    </View>
    <View style={{ gap: 12 }}>
      <TextInput accessibilityLabel="카드 검색" placeholder="내 표현 검색" placeholderTextColor={c.muted} value={query} onChangeText={setQuery} style={{ paddingHorizontal: 16, minHeight: 48, borderRadius: 14, fontSize: 15, color: c.ink, backgroundColor: c.card, borderWidth: 1, borderColor: c.border }} />
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 18 }}>
        {(Object.keys(groupNames) as PracticeGroup[]).map(value => <Pressable key={value} accessibilityRole="button" accessibilityState={{ selected: group === value }} onPress={() => { setQuery(''); router.setParams({ group: value }); }} style={{ minHeight: 44, justifyContent: 'center', borderBottomWidth: 2, borderBottomColor: group === value ? c.ink : 'transparent' }}>
          <Label style={{ fontSize: 13, fontWeight: group === value ? '700' : '400', color: group === value ? c.ink : c.muted }}>{groupNames[value]} {items.filter(item => inGroup(item, value)).length}</Label>
        </Pressable>)}
      </ScrollView>
    </View>
    <View style={{ gap: 12 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 44 }}>
        <Label style={{ fontSize: 12, color: c.muted }}>{query ? `검색 결과 ${filtered.length}` : `${groupNames[group]} ${selected.length}`}문장</Label>
        {!!selected.length && <Pressable accessibilityRole="button" accessibilityLabel={`${groupNames[group]} 연습하기`} onPress={() => router.push({ pathname: '/practice', params: { group } })} style={{ flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 44, paddingLeft: 12 }}>
          <Label style={{ fontSize: 13, fontWeight: '600' }}>연습하기</Label><Icon name="arrow" size={16} color={c.ink} />
        </Pressable>}
      </View>
      {filtered.map(({ card }) => <Panel key={card.id} style={{ padding: 18, borderRadius: 18, gap: 10 }}>
        <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 8 }}>
          <Pressable accessibilityRole="button" accessibilityLabel={`${card.source}, 카드 연습`} onPress={() => router.push({ pathname: '/card/[id]', params: { id: card.id } })} style={{ flex: 1, minHeight: 44, justifyContent: 'center' }}>
            <Label style={{ fontSize: 18, lineHeight: 27, fontWeight: '600' }}>{card.source}</Label>
          </Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel={`${card.source} 카드 삭제`} onPress={() => router.push({ pathname: '/delete-cards', params: { id: card.id } })} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
            <Icon name="trash" color={c.muted} size={16} />
          </Pressable>
        </View>
        <CardHistory events={historyByCard.get(card.id) ?? []} today={today} />
      </Panel>)}
      {!filtered.length && <Label style={styles.subtitle}>{query ? '일치하는 표현이 없어요.' : cards.length ? '이 그룹에는 아직 카드가 없어요.' : '아직 저장된 표현이 없어요.'}</Label>}
    </View>
  </Screen>;
}
