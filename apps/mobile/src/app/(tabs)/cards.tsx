import { useState } from 'react';
import { Pressable, TextInput } from 'react-native';
import { router } from 'expo-router';
import { useApp } from '../../lib/state';
import { Button, Label, Panel, Screen, styles, usePalette } from '../../components/ui';
export default function Cards() {
  const { cards } = useApp(); const c = usePalette(); const [query, setQuery] = useState('');
  const normalizedQuery = query.toLocaleLowerCase();
  const filtered = cards.filter(card => `${card.source}\n${card.answer}`.toLocaleLowerCase().includes(normalizedQuery));
  return <Screen><Label style={styles.title}>내 카드</Label><Button title="+ 표현 추가하기" onPress={() => router.push('/create')} /><TextInput accessibilityLabel="카드 검색" placeholder="내 표현 검색" placeholderTextColor={c.muted} value={query} onChangeText={setQuery} style={[styles.input, { minHeight: 52, color: c.ink, borderColor: c.border }]} />{filtered.map(card => <Pressable key={card.id} accessibilityRole="button" onPress={() => router.push({ pathname: '/card/[id]', params: { id: card.id } })}><Panel><Label style={{ fontSize: 20, fontWeight: '600' }}>{card.source}</Label><Label style={styles.subtitle}>눌러서 연습하기 →</Label></Panel></Pressable>)}{!filtered.length && <Label style={styles.subtitle}>{query ? '일치하는 표현이 없어요.' : '아직 저장된 표현이 없어요.'}</Label>}</Screen>;
}
