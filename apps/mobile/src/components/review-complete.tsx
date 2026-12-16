import { useContext, useMemo, useState, type ReactNode } from 'react';
import { Pressable, SectionList, useColorScheme, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { Card } from '../../../../packages/contracts';
import { reviewNoteCards, type ReviewNote, type ReviewSpeech } from '../../../../packages/domain/practice';
import { useAppLanguage } from '../lib/app-language';
import { BottomMenuInsetContext } from '../lib/bottom-menu-layout';
import { useApp } from '../lib/state';
import { Icon, type IconName } from './icon';
import { BackHeader, Label, Panel, styles, usePalette } from './ui';

export function ReviewComplete({ title, ordinal, header, footer, topPadding, onBack, onRestart, onCards, onPrevious, sentences, successes, failures, mistakes, acceptedAlternatives }: {
  title: string; ordinal?: number | null; header?: ReactNode; footer?: ReactNode; topPadding?: number;
  onBack?(): void; onRestart?(): void; onCards(): void; onPrevious?(): void;
  sentences: number; successes: number; failures: number; mistakes: ReviewNote | null; acceptedAlternatives: ReviewNote | null;
}) {
  const c = usePalette();
  const tones = useColorScheme() === 'dark' ? noteTones.dark : noteTones.light;
  const { t } = useAppLanguage();
  const insets = useSafeAreaInsets();
  const menuInset = useContext(BottomMenuInsetContext);
  const { cardById } = useApp();
  const [noteOpen, setNoteOpen] = useState(false);
  const sections = useMemo(() => {
    const cardsFor = (notes: ReviewNote | null) => reviewNoteCards(notes).flatMap(({ cardId, speech }) => {
      const card = cardById.get(cardId);
      return card ? [{ card, speech }] : [];
    });
    const notes: NoteSection[] = [
      { key: 'mistakes', title: t('오답'), data: cardsFor(mistakes) },
      { key: 'accepted', title: t('정답으로 인정한 답변'), data: cardsFor(acceptedAlternatives) },
    ];
    return notes.filter(section => section.data.length > 0);
  }, [cardById, mistakes, acceptedAlternatives, t]);
  const entryCount = sections.reduce((total, section) => total + section.data.length, 0);
  const hasAccepted = sections.some(section => section.key === 'accepted');
  const countLabel = t(hasAccepted ? '{count}개' : '{count}문장', { count: entryCount });
  const actions: { title: string; label: string; icon: IconName; onPress(): void }[] = [
    { title: t('내 문장'), label: t('내 문장 목록으로 이동'), icon: 'cards', onPress: onCards },
  ];
  if (onRestart) actions.unshift({ title: t('다시 연습'), label: t('문장을 처음부터 다시 연습하기'), icon: 'retry', onPress: onRestart });
  if (onPrevious) actions.unshift({ title: t('이전 문장'), label: t('이전 문장 다시 연습'), icon: 'back', onPress: onPrevious });
  const summary = <View style={{ alignItems: 'center', gap: 14, paddingTop: 12, paddingBottom: noteOpen ? 8 : 24 }}>
    <View style={{ backgroundColor: c.selected, paddingVertical: 12, paddingHorizontal: 22, borderRadius: 26 }}>
      <Label accessibilityRole="header" style={{ fontSize: 20, lineHeight: 28, fontWeight: '700', textAlign: 'center' }}>{title}</Label>
    </View>
    {ordinal !== undefined && <Label style={{ fontSize: 14, color: c.muted }}>{ordinal === null ? t('이번 복습') : t('오늘 {count}번째 복습', { count: ordinal })}</Label>}
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 20, width: '100%' }}>
      {[
        { icon: 'cards' as const, value: sentences, label: t('연습한 문장 {count}개', { count: sentences }) },
        { icon: 'check' as const, value: successes, label: t('기억함 {count}회', { count: successes }) },
        { icon: 'retry' as const, value: failures, label: t('모름 {count}회', { count: failures }) },
      ].map(stat => <View key={stat.icon} accessible accessibilityLabel={stat.label} style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexShrink: 1 }}>
        <Icon name={stat.icon} size={22} color={c.muted} />
        <Label style={{ fontSize: 24, lineHeight: 32, fontWeight: '600', fontVariant: ['tabular-nums'] }}>{stat.value}</Label>
      </View>)}
    </View>
    <View style={{ flexDirection: 'row', justifyContent: 'center', flexWrap: 'wrap', gap: onPrevious ? 16 : 32, paddingTop: 12 }}>
      {actions.map(action => <Pressable key={action.title} accessibilityRole="button" accessibilityLabel={action.label} onPress={action.onPress} style={({ pressed }) => ({ minWidth: 76, minHeight: 88, alignItems: 'center', gap: 10, opacity: pressed ? 0.6 : 1 })}>
        <View style={{ width: 56, height: 56, borderRadius: 28, backgroundColor: c.control, alignItems: 'center', justifyContent: 'center' }}><Icon name={action.icon} color={c.ink} size={24} /></View>
        <Label style={{ fontSize: 12, color: c.muted }}>{action.title}</Label>
      </Pressable>)}
    </View>
    {entryCount > 0 && <Pressable accessibilityRole="button" accessibilityLabel={`${t('오답 노트')}, ${countLabel}`}
      aria-expanded={noteOpen} onPress={() => setNoteOpen(open => !open)} style={({ pressed }) => ({ width: '100%', minHeight: 54, paddingHorizontal: 16,
        flexDirection: 'row', alignItems: 'center', gap: 10, borderRadius: 16,
        backgroundColor: noteOpen ? c.selected : c.card, opacity: pressed ? 0.7 : 1 })}>
      <Icon name="openBook" size={20} color={c.ink} />
      <Label style={{ flex: 1, fontWeight: '600' }}>{t('오답 노트')}</Label>
      <Label style={{ fontSize: 13, color: c.muted }}>{countLabel}</Label>
      <View style={{ transform: [{ rotate: noteOpen ? '-90deg' : '90deg' }] }}><Icon name="chevron" size={16} color={c.muted} /></View>
    </Pressable>}
  </View>;

  return <View style={{ flex: 1, backgroundColor: c.background }}>
    {onBack && <BackHeader onPress={onBack} />}
    <SectionList<NoteCard, NoteSection> sections={noteOpen ? sections : emptySections} keyExtractor={noteKey}
      style={{ flex: 1 }}
      ItemSeparatorComponent={NoteSeparator} stickySectionHeadersEnabled={false}
      initialNumToRender={8} maxToRenderPerBatch={8} windowSize={7}
      ListHeaderComponent={<View style={{ gap: styles.screen.gap }}>{header}{summary}</View>}
      ListFooterComponent={footer == null ? undefined : <>{footer}</>} ListFooterComponentStyle={{ flexGrow: 1 }}
      contentContainerStyle={[styles.screen, { gap: 0, paddingTop: topPadding ?? (onBack ? 4 : Math.max(28, insets.top + 12)),
        paddingBottom: (onBack ? Math.max(36, insets.bottom + 12) : 36) + menuInset }]}
      renderSectionHeader={({ section }) => hasAccepted ?
        <Label accessibilityRole="header" style={{ marginTop: section.key === 'accepted' && sections.length > 1 ? 20 : 0,
          marginBottom: 8, fontSize: 14, fontWeight: '700', color: c.muted }}>{section.title}</Label> : null}
      renderItem={({ item: { card, speech }, section }) => {
        const accepted = section.key === 'accepted';
        const tone = tones[section.key];
        const status = accepted
          ? t(speech?.acceptedWord ? '발음 보정 후 정답' : '다른 표현도 정답')
          : t(speech ? '틀린 문장' : '다시 연습할 문장');
        return <Panel style={{ padding: 18, gap: 12, borderRadius: 18, backgroundColor: c.card }}>
          <View style={{ alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 6,
            paddingHorizontal: 10, paddingVertical: 4, borderRadius: 16, backgroundColor: tone.background }}>
            <Icon name={accepted ? 'check' : 'cross'} size={16} color={tone.ink} />
            <Label style={{ flexShrink: 1, fontSize: 13, lineHeight: 20, fontWeight: '700', color: tone.ink }}>{status}</Label>
          </View>
          <Label style={{ fontSize: 17, fontWeight: '600' }}>{card.source}</Label>
          {accepted && speech ? <>
            <NoteLine label={t('기준 문장')} value={card.answer} />
            <NoteLine label={t(speech.acceptedWord ? '채택한 문장' : '인식된 답변')} value={speech.transcript} />
            <NoteLine label={t('인정한 이유')} value={speech.acceptedWord
              ? t('비슷한 발음을 ‘{word}’으로 이해했어요.', { word: speech.acceptedWord })
              : t('같은 뜻을 전달한 표현이에요.')} />
          </> : <>
            <NoteLine label={t('정답')} value={card.answer} />
            <NoteLine label={t('오답')} value={speech?.transcript ?? t('입력한 답이 없어요.')} />
            <NoteLine label={t('틀린 이유')} value={speech
              ? speech.explanation ?? t('정답과 전달한 뜻이 달라요.')
              : t('직접 다시 연습할 문장으로 표시했어요.')} />
          </>}
        </Panel>;
      }} />
  </View>;
}

type NoteCard = { card: Card; speech?: ReviewSpeech };
type NoteSection = { key: 'mistakes' | 'accepted'; title: string; data: NoteCard[] };
const noteTones = {
  light: {
    mistakes: { ink: '#783611', background: '#FBE8DA' },
    accepted: { ink: '#20633E', background: '#E4F3E9' },
  },
  dark: {
    mistakes: { ink: '#FFD0AD', background: '#482D23' },
    accepted: { ink: '#A9EBBD', background: '#1F392B' },
  },
};
const emptySections: readonly NoteSection[] = [];
const noteKey = (item: NoteCard) => item.card.id;
const NoteSeparator = () => <View style={{ height: 12 }} />;

function NoteLine({ label, value }: { label: string; value: string }) {
  const c = usePalette();
  return <View style={{ gap: 2 }}>
    <Label style={{ fontSize: 12, lineHeight: 18, color: c.muted, fontWeight: '600' }}>{label}</Label>
    <Label selectable style={{ fontSize: 15, lineHeight: 22 }}>{value}</Label>
  </View>;
}
