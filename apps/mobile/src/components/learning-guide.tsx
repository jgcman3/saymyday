import { useRef, useState, type ComponentRef } from 'react';
import { Image, Platform, Pressable, ScrollView, View, type PointerEvent } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AnswerToggle, SentenceAnswer } from './sentence-answer';
import { BrandMark } from './launch-screen';
import { useAppLanguage } from '../lib/app-language';
import { useApp } from '../lib/state';
import { Button, Label, styles, usePalette } from './ui';

const pageInset = 12;
const pages = [
  {
    image: require('../../assets/guide-register.jpg'),
    title: '오늘 친구에게 뭐라고 했나요?',
    detail: '평소에 잘 안 쓰는 말은 외국인에게도 사용할 기회가 드물어요. 오늘 친구에게 한 말 중 하나를 앱에 남겨 보세요.',
  },
  {
    image: require('../../assets/guide-speak.jpg'),
    title: '그 말, 외국어로 해 볼까요?',
    detail: '남긴 말을 배우고 싶은 언어로 바꿔 드려요. 아래 문장을 어떻게 말할지 떠올려 보고, ‘정답 보기’를 눌러 보세요.',
    example: true,
  },
  {
    image: require('../../assets/guide-review.jpg'),
    title: '다른 날 한 번 더 말해 봐요',
    detail: '전에 남긴 표현을 익숙해진 정도에 따라 반복해서 학습시켜요. ‘말하기’를 눌러 한 번 더 소리 내어 말해 보세요.',
  },
  {
    image: require('../../assets/guide-conversation.jpg'),
    title: '다음엔 먼저 말을 걸어 봐요',
    detail: '다른 언어로 대화할 때도 주말 얘기를 하고 약속을 잡아요. 친구에게 늘 하던 말을 연습해 두면 처음 만난 외국인에게도 말을 걸기가 한결 편해요.',
  },
] as const;
const exampleSentence = {
  ko: '이번 주말에 뭐 해?',
  en: 'What are you doing this weekend?',
  ja: '今週末は何する？',
  ar: 'ما خططك لعطلة نهاية هذا الأسبوع؟',
  zh: '这周末你打算做什么？',
};

export function LearningGuide({ actionLabel, closeLabel, onAction }: { actionLabel: string; closeLabel?: string; onAction(): void }) {
  const c = usePalette();
  const { language, t } = useAppLanguage();
  const { profile } = useApp();
  const exampleSource = exampleSentence[language];
  const exampleLanguage = profile?.target_language ?? (language === 'en' ? 'ja' : 'en');
  const exampleAnswer = exampleSentence[exampleLanguage];
  const insets = useSafeAreaInsets();
  const pager = useRef<ComponentRef<typeof ScrollView>>(null);
  const mouseStart = useRef<{ x: number; y: number } | null>(null);
  const [width, setWidth] = useState(0);
  const [index, setIndex] = useState(0);
  const [revealed, setRevealed] = useState(false);
  const lastPage = index === pages.length - 1;
  const footerLabel = lastPage ? actionLabel : closeLabel;
  const imageWidth = width - pageInset * 2;
  // React Native Web doesn't implement adjustsFontSizeToFit.
  const firstTitleSize = Platform.OS === 'web'
    ? Math.min(29, imageWidth / ({ ko: 13, en: 18, ja: 16, ar: 12, zh: 12 }[language]))
    : 29;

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
    <View style={{ flex: 1, width: '100%', maxWidth: 528, alignSelf: 'center', paddingHorizontal: 20,
      paddingTop: Math.max(16, insets.top + 8), paddingBottom: Math.max(24, insets.bottom + 8), gap: 12 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 44 }}>
        <BrandMark size={32} />
        <Label accessibilityRole="header" style={{ flex: 1, textAlign: 'center', fontSize: 16, fontWeight: '700' }}>{t('학습 가이드')}</Label>
        <Label style={{ color: c.muted, fontSize: 13 }}>{index + 1} / {pages.length}</Label>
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
            <ScrollView nestedScrollEnabled contentContainerStyle={{ flexGrow: 1,
              paddingHorizontal: pageInset, paddingTop: 16, paddingBottom: 10, gap: 24 }}>
              <View onPointerDown={startMouseDrag} onPointerUp={endMouseDrag} onPointerLeave={cancelMouseDrag} onPointerCancel={cancelMouseDrag}>
                <Image accessible={false} source={page.image} style={{ width: imageWidth, height: imageWidth * 0.75, borderRadius: 24 }} resizeMode="cover" />
              </View>
              <View style={{ gap: 8 }}>
                <Label accessibilityRole="header" lineBreakStrategyIOS="hangul-word"
                  numberOfLines={position === 0 ? 1 : undefined} adjustsFontSizeToFit={position === 0}
                  style={[styles.title, { fontSize: position === 0 ? firstTitleSize : 29, lineHeight: 39 }]}>
                  {t(page.title)}
                </Label>
                <Label style={{ fontSize: 16, lineHeight: 26, color: c.muted }} lineBreakStrategyIOS="hangul-word">{t(page.detail)}</Label>
              </View>
              {'example' in page && <View style={[styles.panel, { backgroundColor: c.card, padding: 14, gap: 4 }]}>
                <Label style={{ fontSize: 18, fontWeight: '600' }}>{exampleSource}</Label>
                <SentenceAnswer text={exampleAnswer} language={exampleLanguage} visible={revealed} />
                <AnswerToggle expanded={revealed} tabIndex={active ? 0 : -1} onPress={() => setRevealed(!revealed)} />
              </View>}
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
      <View style={{ minHeight: 52 }}>
        {footerLabel && <Button title={footerLabel} secondary={!lastPage} onPress={onAction} />}
      </View>
    </View>
  </View>;
}
