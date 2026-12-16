import { GlassView, isGlassEffectAPIAvailable, isLiquidGlassAvailable } from 'expo-glass-effect';
import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, I18nManager, Platform, Pressable, StyleSheet, useColorScheme, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Defs, Ellipse, Path, RadialGradient, Stop } from 'react-native-svg';
import { useAppLanguage } from '../lib/app-language';
import { bottomMenuPadding, bottomMenuSpacing } from '../lib/bottom-menu-layout';
import { requestCreationRecording } from '../lib/creation-input';
import { hiddenHomeChromeProps, hiddenHomeChromeStyle } from '../lib/home-focus-mode';
import { useReducedMotion } from '../lib/reduced-motion';
import type { MenuPreview } from './first-home-guide';
import { Label, usePalette } from './ui';

export const bottomMenuItems = [
  { title: '홈', label: '홈', path: '/home', icon: 'home', detail: '오늘 복습할 문장을 봐요.' },
  { title: '내 문장', label: '내 문장', path: '/cards', icon: 'cards', detail: '저장한 문장을 모아 봐요.' },
  { title: '오늘 한 말 추가', label: '추가', path: '/create', icon: 'plus', detail: '방금 한 말을 저장해요.' },
  { title: '마이', label: '마이', path: '/me', icon: 'user', detail: '학습 기록과 설정을 확인해요.' },
] as const;

const icons = {
  home: { shape: 'M4.5 10.7 11.1 5.1a1.4 1.4 0 0 1 1.8 0l6.6 5.6c.3.3.5.7.5 1.1V18a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-6.2c0-.4.2-.8.5-1.1Z',
    detail: 'M9.5 20v-4.5a2 2 0 0 1 2-2h1a2 2 0 0 1 2 2V20' },
  cards: { shape: 'M7 7h7a3 3 0 0 1 3 3v7.5a3 3 0 0 1-3 3H7a3 3 0 0 1-3-3V10a3 3 0 0 1 3-3Z',
    behind: 'M7 6.5v-1a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-1', detail: 'M7.5 11.5h6m-6 3.7h4' },
  plus: { shape: 'M9.5 4h5A5.5 5.5 0 0 1 20 9.5v5a5.5 5.5 0 0 1-5.5 5.5h-5A5.5 5.5 0 0 1 4 14.5v-5A5.5 5.5 0 0 1 9.5 4Z',
    detail: 'M12 8.5v7m-3.5-3.5h7' },
  user: { shape: 'M15.5 8.5a3.5 3.5 0 1 1-7 0 3.5 3.5 0 0 1 7 0ZM5.5 19.2c.9-3 3.4-4.7 6.5-4.7s5.6 1.7 6.5 4.7c.2.5-.2.8-.7.8H6.2c-.5 0-.9-.3-.7-.8Z',
    detail: '' },
} as const;
const railInset = 5;
const lastTab = bottomMenuItems.length - 1;
const glideDuration = 300;
const glide = Easing.out(Easing.cubic);
const motionDriver = Platform.OS !== 'web';

export function BottomMenu({ path, hidden, preview }: { path: string; hidden: boolean; preview?: MenuPreview }) {
  const { t } = useAppLanguage();
  const c = usePalette();
  const dark = useColorScheme() === 'dark';
  const insets = useSafeAreaInsets();
  const reducedMotion = useReducedMotion();
  const selectedIndex = bottomMenuItems.findIndex(item => item.path === path);
  const selection = Math.max(0, selectedIndex);
  const [railWidth, setRailWidth] = useState(0);
  const [position] = useState(() => new Animated.Value(selection));
  const [reflectionProgress] = useState(() => new Animated.Value(1));
  const [reflectionDirection] = useState(() => new Animated.Value(1));
  const previousIndex = useRef(selectedIndex);
  const disabled = hidden || !!preview;
  const tabWidth = Math.max(0, (railWidth - 2 * railInset) / bottomMenuItems.length);
  const direction = I18nManager.isRTL ? -1 : 1;
  const showGlass = !hidden && isGlassEffectAPIAvailable() && isLiquidGlassAvailable();
  const selectionColor = dark ? '#4C4D52E0' : '#514E4BE8';

  useEffect(() => {
    // A screen above the tabs has no menu item. Keep the last tab position.
    if (selectedIndex < 0) return;
    const from = previousIndex.current;
    previousIndex.current = selectedIndex;
    if (reducedMotion || disabled || from < 0 || from === selectedIndex) {
      position.setValue(selection);
      reflectionProgress.setValue(1);
      return;
    }

    reflectionDirection.setValue(Math.sign(selectedIndex - from) * direction);
    reflectionProgress.setValue(0);
    const timing = { duration: glideDuration, useNativeDriver: motionDriver, isInteraction: false };
    const motion = Animated.parallel([
      Animated.timing(position, { ...timing, toValue: selection, easing: glide }),
      Animated.timing(reflectionProgress, { ...timing, toValue: 1, easing: Easing.linear }),
    ]);
    motion.start();
    return () => motion.stop();
  }, [direction, disabled, position, reducedMotion, reflectionDirection, reflectionProgress, selectedIndex, selection]);

  return <View {...(hidden ? hiddenHomeChromeProps : undefined)} pointerEvents={disabled ? 'none' : 'box-none'}
    style={[styles.dock, { paddingLeft: Math.max(16, insets.left + 8),
      paddingRight: Math.max(16, insets.right + 8), paddingBottom: bottomMenuPadding(insets.bottom),
    }, hidden && hiddenHomeChromeStyle]}>
    <View ref={preview?.ref} collapsable={preview ? false : undefined} role="navigation" accessibilityLabel={t('하단 메뉴')}
      onLayout={({ nativeEvent }) => {
        setRailWidth(nativeEvent.layout.width);
        preview?.onLayout();
      }} style={[styles.rail, { backgroundColor: showGlass ? 'transparent' : dark ? '#24211EDA' : '#FFFAF6BB' }]}>
      {showGlass && <GlassView pointerEvents="none" aria-hidden glassEffectStyle="clear"
        tintColor={dark ? '#26201B45' : '#FFFAF665'} style={styles.glass} />}
      {tabWidth > 0 && selectedIndex >= 0 && <Animated.View pointerEvents="none" aria-hidden
        style={[styles.capsule, {
          width: tabWidth, backgroundColor: selectionColor,
          transform: [{ translateX: position.interpolate({ inputRange: [0, lastTab], outputRange: [0, tabWidth * lastTab * direction] }) }],
        }]}>
        <Animated.View style={[StyleSheet.absoluteFill, {
          opacity: reflectionProgress.interpolate({
            inputRange: [0, 0.16, 0.48, 0.82, 1],
            outputRange: [0, 1, 0.6, 0.12, 0],
          }),
          transform: [{ scaleX: reflectionDirection }],
        }]}>
          <Svg width="100%" height="100%" viewBox="0 0 100 52" preserveAspectRatio="none">
            <Defs>
              <RadialGradient id="menuReflectionCool">
                <Stop offset={0} stopColor="#F3FAFF" stopOpacity={0.98} />
                <Stop offset={0.38} stopColor="#A7D9FF" stopOpacity={0.86} />
                <Stop offset={0.68} stopColor="#C5B0FF" stopOpacity={0.38} />
                <Stop offset={1} stopColor="#C5B0FF" stopOpacity={0} />
              </RadialGradient>
              <RadialGradient id="menuReflectionWarm">
                <Stop offset={0} stopColor="#FFE6D1" stopOpacity={0.94} />
                <Stop offset={0.42} stopColor="#F9AD8E" stopOpacity={0.72} />
                <Stop offset={1} stopColor="#E8A8CA" stopOpacity={0} />
              </RadialGradient>
            </Defs>
            <Ellipse cx={75} cy={1} rx={27} ry={6} fill="url(#menuReflectionCool)" />
            <Ellipse cx={25} cy={51} rx={25} ry={6} fill="url(#menuReflectionWarm)" />
          </Svg>
        </Animated.View>
      </Animated.View>}
      {bottomMenuItems.map(item => {
        const selected = item.path === path;
        const color = selected ? '#FFFFFF' : (dark ? c.ink : '#58473D');
        const icon = icons[item.icon];
        return <Pressable key={item.path} accessibilityRole="tab"
          accessibilityLabel={t(item.title)} aria-selected={selected}
          disabled={disabled} onPress={() => {
            if (item.path === '/create' && !selected) requestCreationRecording();
            router.navigate(item.path);
          }} style={({ pressed }) => [styles.option, pressed && { opacity: 0.72, transform: [{ scale: reducedMotion ? 1 : 0.94 }] }]}>
          <Svg aria-hidden width={22} height={22} viewBox="0 0 24 24" stroke={color} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"
            style={selected ? styles.selectedIcon : undefined}>
            {'behind' in icon && <Path d={icon.behind} fill="none" />}
            <Path d={icon.shape} fill={selected ? '#FFFFFF' : 'none'} />
            {!!icon.detail && <Path d={icon.detail} stroke={selected ? selectionColor : color} fill="none" />}
          </Svg>
          <Label numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}
            style={[styles.caption, { color, fontWeight: selected ? '700' : '500' }]}>{t(item.label)}</Label>
        </Pressable>;
      })}
    </View>
  </View>;
}

const styles = StyleSheet.create({
  dock: { position: 'absolute', left: 0, right: 0, bottom: 0, alignItems: 'center', paddingTop: bottomMenuSpacing.top },
  rail: { width: '100%', maxWidth: 368, height: bottomMenuSpacing.railHeight, padding: railInset, flexDirection: 'row', alignItems: 'stretch',
    borderRadius: 31, boxShadow: '0px 6px 24px rgba(81,70,62,0.12)' },
  glass: { ...StyleSheet.absoluteFill, borderRadius: 31 },
  capsule: { position: 'absolute', start: railInset, top: railInset, bottom: railInset, borderRadius: 26, overflow: 'hidden' },
  option: { flex: 1, minWidth: 0, minHeight: 52, padding: 2, borderRadius: 26, justifyContent: 'center', alignItems: 'center', gap: 3 },
  caption: { maxWidth: '100%', fontSize: 10.5, lineHeight: 13, letterSpacing: -0.2, textAlign: 'center' },
  selectedIcon: { transform: [{ translateY: -0.5 }, { scale: 1.06 }] },
});
