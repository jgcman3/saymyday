import { createContext, createRef, useCallback, useContext, useEffect, useLayoutEffect, useRef, useState,
  type ComponentRef, type PropsWithChildren, type ReactNode, type RefObject } from 'react';
import { BackHandler, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Defs, Mask, Rect as SvgRect } from 'react-native-svg';
import { useAppLanguage } from '../lib/app-language';
import { BottomMenuInsetContext } from '../lib/bottom-menu-layout';
import { useApp } from '../lib/state';
import { supabase } from '../lib/supabase';
import type { MessageKey } from '../lib/translation';
import { Icon, type IconName } from './icon';
import { Label } from './ui';

const steps = [
  { anchor: 'learning', title: '오늘의 학습', detail: '펼쳐서 오늘 복습과 문장 등록을 확인해요.' },
  { anchor: 'expressions', title: '오늘의 표현', detail: '펼쳐서 생활 표현을 보고, 자주 쓰는 말은 내 문장에 담아요.' },
  { anchor: 'streak', title: '연속 지도', detail: '연속으로 공부한 기록을 확인해요.' },
  { anchor: 'goal', title: '목표 지도', detail: '내 레벨과 다음 목표를 확인해요.' },
  { anchor: 'focus', title: '집중모드', detail: '주변 메뉴를 숨겨 오늘의 문장에 집중해요. 같은 자리에서 종료할 수 있어요.' },
  { anchor: 'card', title: '오늘의 문장', detail: '카드를 누르면 정답을 보거나 가릴 수 있어요. 왼쪽으로 밀면 ‘다시 연습’, 오른쪽으로 밀면 ‘기억함’으로 표시해요.' },
  { anchor: 'practice', title: '말해서 정답 확인', detail: '진행 바가 보이면 말하고 ‘멈추기’를 눌러요. ‘다시 연습’과 ‘기억함’으로 직접 고를 수도 있어요.' },
  { anchor: 'menu', title: '하단 메뉴' },
] as const;

const edge = 12;
const gap = 14;
const outlinePadding = 4;
const guideColors = { surface: '#FFF2EA', border: '#A65A3A', ink: '#432A21', button: '#723921', outline: '#FFAF84' };
type Rect = { x: number; y: number; width: number; height: number };
type Size = Pick<Rect, 'width' | 'height'>;
type GuideStep = typeof steps[number];
type ViewInstance = ComponentRef<typeof View>;
type MenuGuideItem = { icon: IconName; title: MessageKey; detail: MessageKey };
export type MenuPreview = { ref: RefObject<ViewInstance | null>; onLayout(): void };

function createAnchors(onLayoutChange: () => void) {
  const scrollRef = createRef<ComponentRef<typeof ScrollView>>();
  return {
    learning: createRef<ViewInstance>(), expressions: createRef<ViewInstance>(),
    streak: createRef<ViewInstance>(), goal: createRef<ViewInstance>(), focus: createRef<ViewInstance>(),
    card: createRef<ViewInstance>(), practice: createRef<ViewInstance>(), menu: createRef<ViewInstance>(),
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

export function FirstHomeGuide({ active, menuItems, renderMenu, children }: PropsWithChildren<{
  active: boolean; menuItems: readonly MenuGuideItem[]; renderMenu(preview?: MenuPreview): ReactNode;
}>) {
  const { refresh } = useApp();
  const insets = useSafeAreaInsets();
  const menuInset = useContext(BottomMenuInsetContext);
  const overlay = useRef<ViewInstance>(null);
  const contentViewport = useRef<ViewInstance>(null);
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
      const target = anchors[step.anchor];
      const measureTarget = () => Promise.all([
        measure(overlay.current), measure(target.current), measure(step.anchor === 'menu' ? null : contentViewport.current),
      ]);
      let [frame, rect, contentFrame] = await measureTarget();
      if ((!frame || !rect) && !cancelled) {
        await afterLayout();
        [frame, rect, contentFrame] = await measureTarget();
      }
      if (cancelled) return;
      if (!frame || !rect) { next(); return; }

      const scroller = anchors.scroll.ref.current;
      const viewportY = rect.y - frame.y;
      const contentBottom = contentFrame ? contentFrame.y + contentFrame.height - frame.y - menuInset : viewport.height;
      if (step.anchor !== 'menu' && scroller &&
        (viewportY < top || viewportY + rect.height > Math.min(bottom, contentBottom - edge))) {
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
      const lower = Math.min(viewport.height - 2, contentBottom, rect.y + rect.height - frame.y + outlinePadding);
      if (right <= left || lower <= upper) { next(); return; }
      setSpot({ index, box: { x: left, y: upper, width: right - left, height: lower - upper } });
    }
    void locate();
    return () => { cancelled = true; };
  }, [anchors, bottom, enabled, index, menuInset, next, revision, step.anchor, top, viewport]);

  return <HomeGuideAnchors.Provider value={enabled ? anchors : null}>
    <View style={{ flex: 1 }} aria-hidden={showing} accessibilityElementsHidden={showing}
      importantForAccessibility={showing ? 'no-hide-descendants' : 'auto'}>
      <View ref={contentViewport} collapsable={false} style={styles.contentViewport}>{children}</View>
      {renderMenu(enabled && step.anchor === 'menu' ? { ref: anchors.menu, onLayout: anchors.onLayoutChange } : undefined)}
    </View>
    {enabled && <View ref={overlay} collapsable={false} pointerEvents={box ? 'auto' : 'none'} style={styles.overlay}
      onLayout={({ nativeEvent: { layout: { width, height } } }) => {
        setViewport(previous => previous.width === width && previous.height === height ? previous : { width, height });
      }}>
      {box && <GuideBubble key={step.anchor} box={box} viewport={viewport}
        step={step} menuItems={menuItems} last={last} onNext={next} onDismiss={dismiss} />}
    </View>}
  </HomeGuideAnchors.Provider>;
}

function GuideBubble({ box, viewport, step, menuItems, last, onNext, onDismiss }: {
  box: Rect; viewport: Size; step: GuideStep; menuItems: readonly MenuGuideItem[]; last: boolean; onNext(): void; onDismiss(): void;
}) {
  const { t } = useAppLanguage();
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
  const arrowX = clamp(center - x - 7, 12, width - 24);
  const radius = step.anchor === 'card' ? 24 : 18;
  const target = { x: box.x, y: box.y, width: box.width, height: box.height, rx: radius };

  return <>
    <Svg pointerEvents="none" aria-hidden style={StyleSheet.absoluteFill} width={viewport.width} height={viewport.height}>
      <Defs>
        <Mask id="home-guide-cutout" x={0} y={0} width={viewport.width} height={viewport.height} maskUnits="userSpaceOnUse">
          <SvgRect width={viewport.width} height={viewport.height} fill="#FFFFFF" />
          <SvgRect {...target} fill="#000000" />
        </Mask>
      </Defs>
      <SvgRect width={viewport.width} height={viewport.height} fill="#170F0C" opacity={0.67} mask="url(#home-guide-cutout)" />
      <SvgRect {...target} fill="none" stroke="#291810" strokeWidth={6} />
      <SvgRect {...target} fill="none" stroke={guideColors.outline} strokeWidth={3} />
    </Svg>
    <View role="dialog" accessibilityLabel={t(step.title)} accessibilityViewIsModal={visible} onAccessibilityEscape={onDismiss}
      aria-hidden={!visible} pointerEvents={visible ? 'auto' : 'none'}
      style={{ position: 'absolute', left: x, top: y, width, opacity: visible ? 1 : 0 }}>
      <View pointerEvents="none" aria-hidden style={[styles.arrow, {
        left: arrowX, top: above ? height - 7 : -7,
      }]} />
      <View onLayout={({ nativeEvent: { layout } }) => setHeight(layout.height)} style={styles.bubble}>
        <Label accessibilityRole="header" style={styles.title}>{t(step.title)}</Label>
        {'detail' in step ? <Label accessibilityLiveRegion="polite" style={styles.detail}>{t(step.detail)}</Label>
          : menuItems.map(item => <View key={item.title} style={styles.menuItem}>
            <Icon name={item.icon} size={17} color={guideColors.ink} />
            <Label style={[styles.detail, { flex: 1 }]}>
              <Label style={styles.menuItemTitle}>{t(item.title)}</Label>{'  '}{t(item.detail)}
            </Label>
          </View>)}
        <Pressable accessibilityRole="button" onPress={onNext} style={({ pressed }) => [styles.action, pressed && styles.pressed]}>
          <Label style={styles.actionLabel}>{t(last ? '시작하기' : '다음')}</Label>
        </Pressable>
      </View>
    </View>
  </>;
}

const styles = StyleSheet.create({
  contentViewport: { flex: 1, minHeight: 0, overflow: 'hidden' },
  overlay: { ...StyleSheet.absoluteFill, zIndex: 1 },
  arrow: { position: 'absolute', width: 14, height: 14, borderWidth: 2, backgroundColor: guideColors.surface,
    borderColor: guideColors.border, transform: [{ rotate: '45deg' }] },
  bubble: { borderWidth: 2, borderColor: guideColors.border, backgroundColor: guideColors.surface,
    borderRadius: 18, padding: 14, gap: 5, boxShadow: '0px 6px 22px rgba(23,15,12,0.28)' },
  title: { fontSize: 16, lineHeight: 22, fontWeight: '700', color: guideColors.ink },
  detail: { fontSize: 14, lineHeight: 21, color: guideColors.ink },
  menuItem: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  menuItemTitle: { fontSize: 14, lineHeight: 21, fontWeight: '700', color: guideColors.ink },
  action: { alignSelf: 'flex-end', minHeight: 44, minWidth: 64, borderRadius: 12, backgroundColor: guideColors.button,
    marginTop: 4, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 14 },
  actionLabel: { fontSize: 15, fontWeight: '700', color: '#FFFFFF' },
  pressed: { opacity: 0.78 },
});
