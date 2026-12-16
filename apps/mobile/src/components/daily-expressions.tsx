import { useFocusEffect, useNavigation } from 'expo-router';
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ComponentRef } from 'react';
import { ActivityIndicator, Platform, Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import type { DailyExpressionOffer } from '../../../../packages/contracts';
import { useAppLanguage } from '../lib/app-language';
import { useApp } from '../lib/state';
import { supabase } from '../lib/supabase';
import { Icon } from './icon';
import { fitSentenceFontSize, Label, Panel, sentenceTypography, usePalette } from './ui';

type Expression = DailyExpressionOffer['expressions'][number];
const expressionFontSize = 14;
const minimumExpressionFontSize = 9;

export function DailyExpressions({ onSaved }: { onSaved(): void }) {
  const { refresh } = useApp();
  const { t } = useAppLanguage();
  const c = usePalette();
  const tone = c.home.daily;
  const navigation = useNavigation();
  const { fontScale } = useWindowDimensions();
  const [expanded, setExpanded] = useState(false);
  const [offer, setOffer] = useState<DailyExpressionOffer | null>();
  const [selectedId, setSelectedId] = useState<number>();
  const [answerId, setAnswerId] = useState<number>();
  const [savingId, setSavingId] = useState<number>();
  const [message, setMessage] = useState<'추천 표현이 바뀌었어요.' | '표현을 저장하지 못했어요. 다시 시도해 주세요.'>();
  const latestLoad = useRef(0);
  const savePending = useRef(false);

  useEffect(() => navigation.addListener('blur', () => setExpanded(false)), [navigation]);

  const load = useCallback(() => {
    const request = ++latestLoad.current;
    const finish = (next: DailyExpressionOffer | null) => {
      if (request === latestLoad.current) setOffer(previous => next ?? previous ?? null);
    };
    void supabase.rpc('today_expressions').then(
      ({ data, error }) => finish(error ? null : data as DailyExpressionOffer | null),
      () => finish(null),
    );
  }, []);
  useFocusEffect(useCallback(() => {
    if (!expanded) return;
    load();
    return () => { latestLoad.current++; };
  }, [expanded, load]));

  function reload() {
    setOffer(undefined);
    load();
  }

  async function save(expression: Expression) {
    if (!offer || expression.status !== 'available' || savePending.current) return;
    const id = expression.id;
    savePending.current = true;
    setSavingId(id);
    setMessage(undefined);
    try {
      const { data, error } = await supabase.rpc('save_daily_expressions', {
        p_day: offer.day, p_target_language: offer.targetLanguage, p_ids: [id],
      });
      if (error) throw error;
      if (!data) throw new Error('missing_expression_offer');
      latestLoad.current++;
      setOffer(data as DailyExpressionOffer);
      onSaved();
      void refresh().catch(() => {});
    } catch (error) {
      const changed = typeof error === 'object' && error !== null && 'message' in error && error.message === 'daily_expressions_changed';
      setMessage(changed ? '추천 표현이 바뀌었어요.' : '표현을 저장하지 못했어요. 다시 시도해 주세요.');
      if (changed) reload();
    } finally {
      savePending.current = false;
      setSavingId(undefined);
    }
  }

  const expressions = offer?.expressions ?? [];
  const expression = expressions.find(item => item.id === selectedId) ?? expressions[0];

  function showNext() {
    setSelectedId(previous => {
      const index = Math.max(0, expressions.findIndex(item => item.id === previous));
      return expressions[(index + 1) % expressions.length].id;
    });
    setAnswerId(undefined);
    setMessage(undefined);
  }

  const openHeight = 174 + Math.ceil(Math.max(0, fontScale - 1) * 56);
  const toggle = () => setExpanded(value => !value);
  return <Panel style={{ ...layout.panel, height: expanded ? openHeight : undefined, paddingVertical: expanded ? 10 : 8,
    justifyContent: expanded ? 'flex-start' : 'center', backgroundColor: tone.surface }}>
    <View style={layout.summary}>
      <Pressable accessibilityRole="button" aria-expanded={expanded} hitSlop={7} onPress={toggle}
        style={({ pressed }) => [layout.heading, { opacity: pressed ? 0.65 : 1 }]}>
        <Label style={[layout.title, { color: tone.ink }]}>{t('오늘의 표현')}</Label>
      </Pressable>
      {expanded && expressions.length > 1 && <Pressable accessibilityRole="button" accessibilityLabel={t('다른 추천 표현 보기')} hitSlop={7}
        onPress={showNext}
        style={({ pressed }) => [layout.refresh, { backgroundColor: c.card, opacity: pressed ? 0.65 : 1 }]}>
        <Icon name="retry" size={15} color={tone.muted} />
      </Pressable>}
      <Pressable accessible={false} focusable={false} aria-hidden onPress={toggle}
        hitSlop={{ top: 7, right: 7, bottom: 7, left: 2 }}
        style={({ pressed }) => [layout.fold, { opacity: pressed ? 0.65 : 1 }]}>
        <View style={{ transform: [{ rotate: expanded ? '-90deg' : '90deg' }] }}>
          <Icon name="chevron" size={13} color={tone.muted} />
        </View>
      </Pressable>
    </View>
    {expanded && (offer === undefined ? <ActivityIndicator style={layout.centered} accessibilityLabel={t('불러오는 중')} color={tone.muted} />
      : !offer ? <View style={layout.centered}>
        <Label accessibilityRole="alert" style={[layout.caption, { color: tone.muted }]}>{t('추천 표현을 불러오지 못했어요.')}</Label>
        <Pressable accessibilityRole="button" onPress={reload}
          style={({ pressed }) => [layout.retry, { opacity: pressed ? 0.65 : 1 }]}>
          <Label style={[layout.actionLabel, { color: tone.ink }]}>{t('다시 시도')}</Label>
        </Pressable>
      </View> : expression ? <ExpressionBody expression={expression} flipped={answerId === expression.id} fontScale={fontScale}
        note={message ? t(message) : undefined} busy={savingId === expression.id} saving={savingId !== undefined}
        onFlip={() => {
          setAnswerId(previous => previous === expression.id ? undefined : expression.id);
          setMessage(undefined);
        }} onAdd={() => void save(expression)} />
        : <Label style={[layout.caption, { color: tone.muted }]}>{t('오늘 추천할 표현이 없어요.')}</Label>)}
  </Panel>;
}

function ExpressionBody({ expression, flipped, fontScale, note, busy, saving, onFlip, onAdd }: {
  expression: Expression; flipped: boolean; fontScale: number; note?: string; busy: boolean; saving: boolean;
  onFlip(): void; onAdd(): void;
}) {
  const { t } = useAppLanguage();
  const c = usePalette();
  const tone = c.home.daily;
  const [slot, setSlot] = useState({ width: 0, height: 0 });
  const visibleText = note ?? (flipped ? expression.answer : expression.source);
  const flipLabel = t(flipped ? '원문 보기' : '정답 보기');
  const saved = expression.status === 'saved';
  const removed = expression.status === 'removed';

  return <View style={layout.body}>
    <Pressable accessibilityRole="button" accessibilityLabel={`${visibleText}, ${flipLabel}`} onPress={onFlip}
      style={({ pressed }) => [layout.flip, { opacity: pressed ? 0.65 : 1 }]}>
      <View style={layout.sentenceSlot} onLayout={({ nativeEvent: { layout: { width, height } } }) => {
        setSlot(previous => previous.width === width && previous.height === height ? previous : { width, height });
      }}>
        {slot.height > 0 && slot.width > 0 && <FittedExpression
          key={`${slot.width}:${slot.height}:${fontScale}:${visibleText}`}
          text={visibleText} height={slot.height} isNote={!!note} />}
      </View>
      <View style={[layout.footer, !removed && layout.withSave]}>
        <Label style={[layout.actionLabel, { color: tone.muted }]}>{flipLabel}</Label>
        {removed && <Label style={[layout.removed, { color: tone.muted }]}>{t('내 문장에서 삭제됨')}</Label>}
      </View>
    </Pressable>
    {!removed && <Pressable accessibilityRole="button" disabled={saving || saved} hitSlop={6}
      accessibilityLabel={saved ? t('저장됨') : t('{sentence} 내 문장에 추가', { sentence: expression.source })}
      onPress={onAdd} style={({ pressed }) => [layout.add, { opacity: pressed ? 0.65 : 1 }]}>
      <View style={[layout.addFace, { backgroundColor: saved ? c.ink : c.card }]}>
        {busy ? <ActivityIndicator size="small" color={tone.muted} />
          : <Icon name={saved ? 'check' : 'plus'} size={14} color={saved ? c.background : tone.ink} />}
      </View>
    </Pressable>}
  </View>;
}

function FittedExpression({ text, height, isNote }: { text: string; height: number; isNote: boolean }) {
  const { home: { daily: tone } } = usePalette();
  const [fontSize, setFontSize] = useState(expressionFontSize);
  const [scrollable, setScrollable] = useState(false);
  const content = useRef<ComponentRef<typeof View>>(null);
  const fit = useCallback((textHeight: number) => {
    const next = fitSentenceFontSize(fontSize, minimumExpressionFontSize, textHeight, height);
    if (next !== fontSize) setFontSize(next);
    else setScrollable(textHeight > height);
  }, [fontSize, height]);

  useLayoutEffect(() => {
    if (Platform.OS !== 'web') return;
    let current = true;
    content.current?.measure((_x, _y, _width, textHeight) => {
      if (current) fit(textHeight);
    });
    return () => { current = false; };
  }, [fit]);

  return <ScrollView style={StyleSheet.absoluteFill} contentContainerStyle={layout.sentenceContent}
    scrollEnabled={scrollable} showsVerticalScrollIndicator={scrollable} nestedScrollEnabled>
    <View collapsable={false} ref={content} onLayout={event => fit(event.nativeEvent.layout.height)}>
      <Label accessibilityLiveRegion={isNote ? 'polite' : undefined}
        style={[layout.expression, { color: isNote ? tone.muted : tone.ink, fontSize, lineHeight: Math.round(fontSize * 1.4) }]}>{text}</Label>
    </View>
  </ScrollView>;
}

const layout = StyleSheet.create({
  panel: { minWidth: 0, minHeight: 48, paddingHorizontal: 13, gap: 8, borderRadius: 18 },
  summary: { minHeight: 30, flexDirection: 'row', alignItems: 'center', gap: 6 },
  heading: { flex: 1, minWidth: 0, minHeight: 30, justifyContent: 'center' },
  title: { fontSize: 13.5, lineHeight: 19, fontWeight: '700', letterSpacing: -0.35 },
  fold: { width: 16, minHeight: 30, alignItems: 'center', justifyContent: 'center' },
  refresh: { width: 30, height: 30, alignItems: 'center', justifyContent: 'center', borderRadius: 8 },
  centered: { flex: 1, justifyContent: 'center' },
  caption: { fontSize: 12, lineHeight: 17 },
  retry: { minHeight: 44, justifyContent: 'center' },
  body: { flex: 1, minHeight: 0 },
  flip: { flex: 1, minHeight: 0, gap: 4 },
  sentenceSlot: { flex: 1, minHeight: 0, overflow: 'hidden' },
  sentenceContent: { flexGrow: 1, justifyContent: 'center' },
  footer: { flexShrink: 0, minHeight: 36, flexDirection: 'row', alignItems: 'center', gap: 6 },
  withSave: { paddingRight: 38 },
  actionLabel: { flexShrink: 1, fontSize: 12, lineHeight: 17, fontWeight: '600' },
  expression: { ...sentenceTypography, flexShrink: 0, fontWeight: '600' },
  add: { position: 'absolute', right: -4, bottom: 0, width: 36, height: 36, alignItems: 'center', justifyContent: 'center' },
  addFace: { width: 26, height: 26, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
  removed: { flexShrink: 1, fontSize: 11, lineHeight: 15 },
});
