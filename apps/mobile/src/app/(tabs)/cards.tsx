import { useState } from 'react';
import { Pressable, TextInput, View } from 'react-native';
import { router } from 'expo-router';
import { useApp } from '../../lib/state';
import { Button, Label, Panel, Screen, styles, usePalette } from '../../components/ui';
import { localDay } from '../../../../../packages/domain';
import { classifyCards, groupNames, inGroup, type PracticeGroup } from '../../../../../packages/domain/practice';
export default function Cards() {
  const { cards, events, profile } = useApp(); const c = usePalette();
  const [query, setQuery] = useState('');
  const [group, setGroup] = useState<PracticeGroup>('all');
  const items = classifyCards(cards, events, localDay(new Date(), profile?.timezone ?? 'UTC'));
  const normalizedQuery = query.toLocaleLowerCase();
  const selected = items.filter(item => inGroup(item, group));
  const filtered = selected.filter(({ card }) => `${card.source}\n${card.answer}`.toLocaleLowerCase().includes(normalizedQuery));
  return <Screen>
    <Label style={styles.title}>내 카드</Label>
    <Button title="+ 표현 추가하기" onPress={() => router.push('/create')} />
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
      {(Object.keys(groupNames) as PracticeGroup[]).map(value => <Button key={value} secondary={group !== value} title={`${groupNames[value]} ${items.filter(item => inGroup(item, value)).length}`} onPress={() => setGroup(value)} />)}
    </View>
    {!!selected.length && <Button title={`${groupNames[group]} 연습하기`} onPress={() => router.push({ pathname: '/practice', params: { group } })} />}
    <TextInput accessibilityLabel="카드 검색" placeholder="내 표현 검색" placeholderTextColor={c.muted} value={query} onChangeText={setQuery} style={[styles.input, { minHeight: 52, color: c.ink, borderColor: c.border }]} />
    {filtered.map(({ card, group: status, due }) => <Panel key={card.id}><Pressable accessibilityRole="button" onPress={() => router.push({ pathname: '/card/[id]', params: { id: card.id } })}><Label style={styles.subtitle}>{groupNames[status]}{due ? ' · 복습 필요' : ''}</Label><Label style={{ fontSize: 20, fontWeight: '600' }}>{card.source}</Label><Label style={styles.subtitle}>눌러서 연습하기 →</Label></Pressable><Button secondary title="카드 삭제" onPress={() => router.push({ pathname: "/delete-cards", params: { id: card.id } })} /></Panel>)}
    {!filtered.length && <Label style={styles.subtitle}>{query ? '일치하는 표현이 없어요.' : cards.length ? '이 그룹에는 아직 카드가 없어요.' : '아직 저장된 표현이 없어요.'}</Label>}
  </Screen>;
}
