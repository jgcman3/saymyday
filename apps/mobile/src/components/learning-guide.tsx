import { useRef, useState, type ComponentRef } from 'react';
import { Image, Pressable, ScrollView, View, type PointerEvent } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Icon } from './icon';
import { BrandMark } from './launch-screen';
import { useAppLanguage } from '../lib/app-language';
import { useApp } from '../lib/state';
import { Label, styles, usePalette } from './ui';

const pageInset = 12;
const pages = [
  {
    image: require('../../assets/guide-register.jpg'),
    title: '오늘 한 말로 배워요.',
    detail: '자주 하는 말을 배울 언어로 저장해요. 비슷한 상황에서 바로 써볼 수 있어요.',
  },
  {
    image: require('../../assets/guide-speak.jpg'),
    title: '정답 보기 전에 말해요.',
    detail: '홈에서 마이크로 먼저 말해요. 내가 직접 답할 수 있는지 확인해요.',
    example: true,
  },
  {
    image: require('../../assets/guide-review.jpg'),
    title: '다른 날 다시 떠올려요.',
    detail: '복습할 문장이 홈에 나와요. 정답을 보지 않고 한 번에 맞히면 다음 복습까지 간격이 길어져요.',
  },
  {
    image: require('../../assets/guide-conversation.jpg'),
    title: '같은 상황에서 외국어로 말해야 한다면?',
    detail: '연습해 둔 한 문장이 있으면 먼저 말을 건네고 대화를 이어 가기가 한결 편해져요.',
  },
] as const;
const exampleSentence = { ko: '커피 한 잔 주세요.', en: 'Could I have a coffee, please?', ja: 'コーヒーを一杯ください。', ar: 'أريد كوبًا من القهوة، من فضلك.' };

export function LearningGuide({ actionLabel, exitLabel, onAction }: { actionLabel: string; exitLabel: string; onAction(): void }) {
  const c = usePalette();
  const { language, t } = useAppLanguage();
  const { profile } = useApp();
  const exampleSource = exampleSentence[language];
  const exampleAnswer = exampleSentence[profile?.target_language ?? (language === 'en' ? 'ja' : 'en')];
  const insets = useSafeAreaInsets();
  const pager = useRef<ComponentRef<typeof ScrollView>>(null);
  const mouseStart = useRef<{ x: number; y: number } | null>(null);
  const [width, setWidth] = useState(0);
  const [index, setIndex] = useState(0);
  const [revealed, setRevealed] = useState(false);
  const lastPage = index === pages.length - 1;
  const imageWidth = width - pageInset * 2;

  function goToPage(page: number) {
    if (page < 0 || page >= pages.length || page === index) return;
    pager.current?.scrollTo({ x: width * page, animated: true });
  }

  function startMouseDrag({ nativeEvent }: PointerEvent) {
    if (nativeEvent.pointerType === 'mouse' && nativeEvent.button === 0) {
      mouseStart.current = { x: nativeEvent.clientX, y: nativeEvent.clientY };
    }
  }

  function endMouseDrag({ nativeEvent }: PointerEvent) {
    const start = mouseStart.current;
    mouseStart.current = null;
    if (!start || nativeEvent.pointerType !== 'mouse') return;
    const dx = nativeEvent.clientX - start.x;
    const dy = nativeEvent.clientY - start.y;
    if (Math.abs(dx) >= 54 && Math.abs(dx) > Math.abs(dy) * 1.5) goToPage(index + (dx < 0 ? 1 : -1));
  }

  function cancelMouseDrag() { mouseStart.current = null; }

  return <View style={{ flex: 1, backgroundColor: c.background }}>
    <View style={{ flex: 1, width: '100%', maxWidth: 528, alignSelf: 'center', paddingHorizontal: 24,
      paddingTop: Math.max(16, insets.top + 8), paddingBottom: Math.max(24, insets.bottom + 8), gap: 12 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <BrandMark size={36} />
          <Label style={{ fontSize: 16, fontWeight: '700' }}>SayMyDay</Label>
        </View>
        <Pressable accessibilityRole="button" onPress={onAction}
          style={({ pressed }) => ({ minHeight: 44, paddingHorizontal: lastPage ? 14 : 0, justifyContent: 'center',
            borderRadius: 14, backgroundColor: lastPage ? c.ink : 'transparent', opacity: pressed ? 0.65 : 1 })}>
          <Label style={{ fontSize: 14, color: lastPage ? c.background : c.muted, fontWeight: lastPage ? '600' : '400' }}>
            {lastPage ? actionLabel : exitLabel}
          </Label>
        </Pressable>
      </View>

      <ScrollView ref={pager} accessibilityLabel={t('가이드 페이지')} horizontal pagingEnabled style={{ marginHorizontal: -pageInset }}
        contentContainerStyle={{ minHeight: '100%' }}
        showsHorizontalScrollIndicator={false} bounces={false} overScrollMode="never" scrollEventThrottle={32}
        onLayout={({ nativeEvent }) => setWidth(nativeEvent.layout.width)}
        onContentSizeChange={() => pager.current?.scrollTo({ x: width * index, animated: false })}
        onScroll={({ nativeEvent }) => {
          if (!nativeEvent.layoutMeasurement.width) return;
          const page = Math.round(nativeEvent.contentOffset.x / nativeEvent.layoutMeasurement.width);
          setIndex(Math.max(0, Math.min(page, pages.length - 1)));
        }}>
        {width > 0 && pages.map((page, position) => {
          const active = position === index;
          return <View key={page.title} style={{ width }} aria-hidden={!active} accessibilityElementsHidden={!active}
            importantForAccessibility={active ? 'auto' : 'no-hide-descendants'}>
            <ScrollView nestedScrollEnabled contentContainerStyle={{ flexGrow: 1, justifyContent: 'center',
              paddingHorizontal: pageInset, paddingVertical: 8, gap: 18 }}>
              <View onPointerDown={startMouseDrag} onPointerUp={endMouseDrag} onPointerLeave={cancelMouseDrag} onPointerCancel={cancelMouseDrag}>
                <Image accessible={false} source={page.image} style={{ width: imageWidth, height: imageWidth * 0.75, borderRadius: 24 }} resizeMode="cover" />
              </View>
              <View style={{ gap: 8 }}>
                <Label accessibilityRole="header" style={styles.title}>{t(page.title)}</Label>
                <Label style={{ fontSize: 15, color: c.muted }}>{t(page.detail)}</Label>
              </View>
              {'example' in page && <Pressable accessibilityRole="button" accessibilityState={{ expanded: revealed }}
                accessibilityLabel={`${revealed ? exampleAnswer : exampleSource} ${t(revealed ? '정답 가리기' : '정답 보기')}`}
                tabIndex={active ? 0 : -1} onPress={() => setRevealed(!revealed)} style={({ pressed }) => [styles.panel, {
                  borderColor: c.border, backgroundColor: c.card, padding: 14, gap: 4, opacity: pressed ? 0.75 : 1,
                }]}>
                <Label style={{ fontSize: 18, fontWeight: '600' }}>{exampleSource}</Label>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <Icon name="flip" color={c.muted} size={17} />
                  <Label style={{ flex: 1, fontSize: 14, color: revealed ? c.ink : c.muted }}>
                    {revealed ? exampleAnswer : t('답을 떠올린 뒤 눌러 보세요')}
                  </Label>
                </View>
              </Pressable>}
            </ScrollView>
          </View>;
        })}
      </ScrollView>

      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center' }}>
        {pages.map((page, position) => {
          const selected = position === index;
          return <Pressable key={page.title} accessibilityRole="button"
            accessibilityLabel={`${t('{page}/{total}쪽', { page: position + 1, total: pages.length })}${selected ? `, ${t('현재 장')}` : ''}`}
            accessibilityState={{ selected }} disabled={width === 0} onPress={() => goToPage(position)}
            style={({ pressed }) => ({ width: 44, height: 44, alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.6 : 1 })}>
            <View style={{ width: selected ? 20 : 7, height: 7, borderRadius: 4, backgroundColor: selected ? c.ink : c.muted,
              opacity: selected ? 1 : 0.4 }} />
          </Pressable>;
        })}
      </View>
    </View>
  </View>;
}
