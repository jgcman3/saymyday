import { createContext, createRef, useCallback, useContext, useEffect, useLayoutEffect, useRef, useState,
  type ComponentRef, type PropsWithChildren, type RefObject } from 'react';
import { BackHandler, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAppLanguage } from '../lib/app-language';
import { useApp } from '../lib/state';
import { supabase } from '../lib/supabase';
import { Label, usePalette } from './ui';

const steps = [
  { anchor: 'learning', title: '오늘의 학습', detail: '펼쳐서 오늘 복습과 문장 등록을 확인해요.' },
  { anchor: 'streak', title: '연속 지도', detail: '연속으로 공부한 기록을 확인해요.' },
  { anchor: 'goal', title: '목표 지도', detail: '내 레벨과 다음 목표를 확인해요.' },
  { anchor: 'card', title: '오늘의 문장', detail: '카드를 누르면 학습 언어로 어떻게 말하는지 볼 수 있어요.' },
  { anchor: 'practice', title: '말해서 정답 확인', detail: '마이크를 누른 채 말해요. 양옆에서 복습 결과를 고를 수 있어요.' },
  { anchor: 'menu', title: '오른쪽 아래 메뉴', detail: '문장 추가, 내 문장, 마이로 이동해요.' },
] as const;

const edge = 12;
const gap = 14;
const outlinePadding = 4;
type Rect = { x: number; y: number; width: number; height: number };
type Size = Pick<Rect, 'width' | 'height'>;
type GuideStep = typeof steps[number];
type ViewInstance = ComponentRef<typeof View>;

function createAnchors(onLayoutChange: () => void) {
  const scrollRef = createRef<ComponentRef<typeof ScrollView>>();
  return {
    learning: createRef<ViewInstance>(), streak: createRef<ViewInstance>(), goal: createRef<ViewInstance>(),
    card: createRef<ViewInstance>(), practice: createRef<ViewInstance>(),
    onLayoutChange,
    scroll: { ref: scrollRef, removeClippedSubviews: false, onContentSizeChange: onLayoutChange },
    returnToTop() { scrollRef.current?.scrollTo({ y: 0, animated: false }); },
  };
}

const HomeGuideAnchors = createContext<ReturnType<typeof createAnchors> | null>(null);
export function useHomeGuideAnchors() { return useContext(HomeGuideAnchors); }

function measure(view: Pick<ViewInstance, 'measureInWindow'> | null): Promise<Rect | null> {
  if (!view) return Promise.resolve(null);
  return new Promise(resolve => {
    const timeout = setTimeout(() => resolve(null), 240);
    view.measureInWindow((x, y, width, height) => {
      clearTimeout(timeout);
      resolve(width > 0 && height > 0 ? { x, y, width, height } : null);
    });
  });
}

function afterLayout() {
  return new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
}

function clamp(value: number, min: number, max: number) { return Math.min(Math.max(min, max), Math.max(min, value)); }

export function FirstHomeGuide({ active, menuRef, children }: PropsWithChildren<{
  active: boolean; menuRef: RefObject<ViewInstance | null>;
}>) {
  const { refresh } = useApp();
  const insets = useSafeAreaInsets();
  const overlay = useRef<ViewInstance>(null);
  const [revision, setRevision] = useState(0);
  const [anchors] = useState(() => createAnchors(() => setRevision(value => value + 1)));
  const [viewport, setViewport] = useState<Size>({ width: 0, height: 0 });
  const [index, setIndex] = useState(0);
  const [dismissed, setDismissed] = useState(false);
  const [spot, setSpot] = useState<{ index: number; box: Rect }>();
  const enabled = active && !dismissed;
  const box = spot?.index === index ? spot.box : undefined;
  const showing = enabled && !!box;
  const step = steps[index];
  const last = index === steps.length - 1;
  const top = insets.top + edge;
  const bottom = viewport.height - insets.bottom - edge;

  const dismiss = useCallback(async () => {
    anchors.returnToTop();
    setDismissed(true);
    try {
      const { error } = await supabase.rpc('acknowledge_home_guide');
      if (!error) await refresh();
    } catch { /* Home remains available while the acknowledgement is pending. */ }
  }, [anchors, refresh]);
  const next = useCallback(() => {
    if (last) void dismiss();
    else setIndex(index + 1);
  }, [dismiss, index, last]);

  useEffect(() => {
    if (!enabled || Platform.OS !== 'android') return;
    const listener = BackHandler.addEventListener('hardwareBackPress', () => { void dismiss(); return true; });
    return () => listener.remove();
  }, [dismiss, enabled]);

  useLayoutEffect(() => {
    if (!enabled || !revision || !viewport.width || !viewport.height) return;
    let cancelled = false;
    async function locate() {
      const target = step.anchor === 'menu' ? menuRef : anchors[step.anchor];
      const measureTarget = () => Promise.all([measure(overlay.current), measure(target.current)]);
      let [frame, rect] = await measureTarget();
      if ((!frame || !rect) && !cancelled) {
        await afterLayout();
        [frame, rect] = await measureTarget();
      }
      if (cancelled) return;
      if (!frame || !rect) { next(); return; }

      const scroller = anchors.scroll.ref.current;
      const viewportY = rect.y - frame.y;
      if (step.anchor !== 'menu' && scroller && (viewportY < top || viewportY + rect.height > bottom)) {
        const content = await measure(scroller.getInnerViewRef());
        if (cancelled) return;
        if (content) {
          scroller.scrollTo({ y: Math.max(0, rect.y - content.y - top), animated: false });
          await afterLayout();
          rect = await measure(target.current) ?? rect;
        }
      }
      if (cancelled) return;
      const left = Math.max(2, rect.x - frame.x - outlinePadding);
      const upper = Math.max(2, rect.y - frame.y - outlinePadding);
      const right = Math.min(viewport.width - 2, rect.x + rect.width - frame.x + outlinePadding);
      const lower = Math.min(viewport.height - 2, rect.y + rect.height - frame.y + outlinePadding);
      if (right <= left || lower <= upper) { next(); return; }
      setSpot({ index, box: { x: left, y: upper, width: right - left, height: lower - upper } });
    }
    void locate();
    return () => { cancelled = true; };
  }, [anchors, bottom, enabled, index, menuRef, next, revision, step.anchor, top, viewport]);

  return <HomeGuideAnchors.Provider value={enabled ? anchors : null}>
    <View style={{ flex: 1 }} aria-hidden={showing} accessibilityElementsHidden={showing}
      importantForAccessibility={showing ? 'no-hide-descendants' : 'auto'}>{children}</View>
    {enabled && <View ref={overlay} collapsable={false} pointerEvents={box ? 'auto' : 'none'} style={styles.overlay}
      onLayout={({ nativeEvent: { layout: { width, height } } }) => {
        setViewport(previous => previous.width === width && previous.height === height ? previous : { width, height });
      }}>
      {box && <GuideBubble key={step.anchor} box={box} viewport={viewport}
        step={step} last={last} onNext={next} onDismiss={dismiss} />}
    </View>}
  </HomeGuideAnchors.Provider>;
}

function GuideBubble({ box, viewport, step, last, onNext, onDismiss }: {
  box: Rect; viewport: Size; step: GuideStep; last: boolean; onNext(): void; onDismiss(): void;
}) {
  const { t } = useAppLanguage();
  const c = usePalette();
  const insets = useSafeAreaInsets();
  const [height, setHeight] = useState(0);
  const visible = height > 0;
  const minX = insets.left + edge;
  const maxX = viewport.width - insets.right - edge;
  const minY = insets.top + edge;
  const maxY = viewport.height - insets.bottom - edge;
  const width = Math.min(308, maxX - minX);
  const center = box.x + box.width / 2;
  const x = clamp(center - width / 2, minX, maxX - width);
  const roomAbove = box.y - minY - gap;
  const roomBelow = maxY - box.y - box.height - gap;
  const above = roomBelow < height && roomAbove > roomBelow;
  const y = clamp(above ? box.y - gap - height : box.y + box.height + gap, minY, maxY - height);
  const arrowX = clamp(center - x - 6, 12, width - 24);

  return <>
    <View pointerEvents="none" aria-hidden style={styles.shade} />
    <View pointerEvents="none" aria-hidden style={[styles.highlight, {
      left: box.x, top: box.y, width: box.width, height: box.height, borderColor: c.accent,
      borderRadius: step.anchor === 'menu' ? box.width / 2 : 18,
    }]} />
    <View role="dialog" accessibilityLabel={t(step.title)} accessibilityViewIsModal={visible} onAccessibilityEscape={onDismiss}
      aria-hidden={!visible} pointerEvents={visible ? 'auto' : 'none'}
      style={{ position: 'absolute', left: x, top: y, width, opacity: visible ? 1 : 0 }}>
      <View pointerEvents="none" aria-hidden style={[styles.arrow, {
        backgroundColor: c.card, borderColor: c.border, left: arrowX, top: above ? height - 7 : -7,
      }]} />
      <View onLayout={({ nativeEvent: { layout } }) => setHeight(layout.height)}
        style={[styles.bubble, { backgroundColor: c.card, borderColor: c.border }]}>
        <Label accessibilityRole="header" style={styles.title}>{t(step.title)}</Label>
        <Label accessibilityLiveRegion="polite" style={{ fontSize: 14, lineHeight: 21, color: c.ink }}>{t(step.detail)}</Label>
        <View style={styles.actions}>
          {!last && <Pressable accessibilityRole="button" onPress={onDismiss} style={styles.action}>
            <Label style={{ fontSize: 14, color: c.muted }}>{t('건너뛰기')}</Label>
          </Pressable>}
          <Pressable accessibilityRole="button" onPress={onNext} style={styles.action}>
            <Label style={{ fontSize: 15, fontWeight: '700' }}>{t(last ? '시작하기' : '다음')}</Label>
          </Pressable>
        </View>
      </View>
    </View>
  </>;
}

const styles = StyleSheet.create({
  overlay: { ...StyleSheet.absoluteFill, zIndex: 1 },
  shade: { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(0,0,0,0.14)' },
  highlight: { position: 'absolute', borderWidth: 2 },
  arrow: { position: 'absolute', width: 14, height: 14, borderWidth: 1, transform: [{ rotate: '45deg' }] },
  bubble: { borderWidth: 1, borderRadius: 16, paddingTop: 12, paddingHorizontal: 14, gap: 4 },
  title: { fontSize: 15, lineHeight: 21, fontWeight: '700' },
  actions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 4 },
  action: { minHeight: 44, minWidth: 44, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 8 },
});
