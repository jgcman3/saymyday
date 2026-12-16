import { Platform, Pressable, ScrollView, StyleSheet, Text, useColorScheme, View, type TextProps, type ViewStyle } from 'react-native';
import { useContext, type ComponentPropsWithRef, type PropsWithChildren, type ReactNode } from 'react';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAppLanguage } from '../lib/app-language';
import { BottomMenuInsetContext } from '../lib/bottom-menu-layout';
import { Icon, type IconName } from './icon';
export const sentenceTypography = {
  fontFamily: Platform.select({ ios: 'Avenir Next', android: 'sans-serif', web: '"Avenir Next", system-ui, sans-serif' }),
  fontWeight: '500',
} as const;
export function fitSentenceFontSize(fontSize: number, minimum: number, height: number, maxHeight: number) {
  if (height <= maxHeight || fontSize <= minimum) return fontSize;
  return Math.max(minimum, Math.floor(fontSize * Math.sqrt(maxHeight / height)));
}
const dark = {
  background: '#171716', card: '#252523', ink: '#F8F7F4', muted: '#AAA9A2', border: '#393935',
  accent: '#F2AD8D', control: '#34312D', selected: '#473127',
  reviewButton: { face: '#292724', pressed: '#33302C',
    failure: { ink: '#EB6A6A', fill: '#5A2828' }, success: { ink: '#4EC484', fill: '#1F4B34' } },
};
const palettes = {
  light: {
    background: '#F8F7F4', card: '#FFFFFF', ink: '#20201E', muted: '#74736E', border: '#E9E9E3',
    accent: '#F2AD8D', control: '#EEEAE5', selected: '#F8E0D3',
    reviewButton: { face: '#EFECE6', pressed: '#E5E1D9',
      failure: { ink: '#CF4646', fill: '#F6C9C9' }, success: { ink: '#2D8A57', fill: '#C8E7D6' } },
    home: {
      daily: { surface: '#F1EFE9', ink: '#1C1B1A', muted: '#66625C' },
      learningProgress: { track: '#D7D2C9', fill: '#B75C3D' },
      header: { ink: '#6B6761', icon: '#8A857F' },
    },
  },
  dark: {
    ...dark,
    home: {
      daily: { surface: '#201E1C', ink: dark.ink, muted: '#9E9992' },
      learningProgress: { track: '#3B3833', fill: dark.accent },
      header: { ink: '#A8A39D', icon: '#85807A' },
    },
  },
};
export function usePalette() { return palettes[useColorScheme() === 'dark' ? 'dark' : 'light']; }
export function Label({ style, ...props }: TextProps) { const c = usePalette(); return <Text {...props} style={[{ color: c.ink, fontSize: 16, lineHeight: 24 }, style]} />; }
export function BackHeader({ onPress, disabled = false }: { onPress(): void; disabled?: boolean }) {
  const c = usePalette(); const insets = useSafeAreaInsets();
  const { t } = useAppLanguage();
  return <View style={{ width: '100%', maxWidth: styles.screen.maxWidth, alignSelf: 'center',
    paddingLeft: Math.max(12, insets.left + 8), paddingTop: insets.top + 4, paddingBottom: 8 }}>
    <Pressable accessibilityRole="button" accessibilityLabel={t('돌아가기')} disabled={disabled} accessibilityState={{ disabled }} onPress={onPress}
      style={({ pressed }) => ({ width: 44, height: 44, borderRadius: 12, alignItems: 'center', justifyContent: 'center',
        backgroundColor: pressed ? c.card : 'transparent', opacity: disabled ? 0.4 : 1 })}>
      <View style={{ transform: [{ rotate: '180deg' }] }}><Icon name="chevron" size={20} color={c.ink} /></View>
    </Pressable>
  </View>;
}
export function Screen({ children, footer, onBack, backDisabled, scrollEnabled, bounces, scroll, topPadding }: PropsWithChildren<{
  footer?: ReactNode;
  onBack?(): void;
  backDisabled?: boolean;
  scrollEnabled?: boolean;
  bounces?: boolean;
  topPadding?: number;
  scroll?: Pick<ComponentPropsWithRef<typeof ScrollView>, 'ref' | 'onContentSizeChange' | 'removeClippedSubviews'>;
}>) {
  const c = usePalette(); const insets = useSafeAreaInsets();
  const menuInset = useContext(BottomMenuInsetContext);
  return <View style={{ flex: 1, backgroundColor: c.background }}>
    {onBack && <BackHeader onPress={onBack} disabled={backDisabled} />}
    <ScrollView {...scroll} style={{ flex: 1 }} scrollEnabled={scrollEnabled} bounces={bounces}
      contentContainerStyle={[styles.screen, { paddingTop: topPadding ?? (onBack ? 4 : Math.max(28, insets.top + 12)),
        paddingBottom: (onBack ? Math.max(36, insets.bottom + 12) : 36) + menuInset }, footer ? { gap: 0 } : undefined]}
      keyboardShouldPersistTaps="handled">
      {footer ? <><View style={{ gap: styles.screen.gap }}>{children}</View>{footer}</> : children}
    </ScrollView>
  </View>;
}
export function Panel({ children, style }: PropsWithChildren<{ style?: ViewStyle }>) { const c = usePalette(); return <View style={[styles.panel, { backgroundColor: c.card }, style]}>{children}</View>; }
export function Button({ title, onPress, disabled = false, secondary = false, icon }: { icon?: IconName; title: string; onPress(): void; disabled?: boolean; secondary?: boolean }) {
  const c = usePalette();
  return <Pressable accessibilityRole="button" accessibilityState={{ disabled }} disabled={disabled} onPress={onPress} style={({ pressed }) => [styles.button, { backgroundColor: secondary ? c.control : c.ink, opacity: disabled ? 0.4 : pressed ? 0.7 : 1 }]}><Text style={{ color: secondary ? c.ink : c.background, fontSize: 16, fontWeight: '600' }}>{title}</Text>{icon && <Icon name={icon} color={secondary ? c.ink : c.background} size={20} />}</Pressable>;
}
export const styles = StyleSheet.create({ screen: { padding: 24, paddingBottom: 36, gap: 24, width: '100%', maxWidth: 600, alignSelf: 'center', flexGrow: 1 }, title: { fontSize: 30, lineHeight: 39, fontWeight: '700', letterSpacing: -1 }, subtitle: { fontSize: 14, lineHeight: 22, opacity: 0.65 }, panel: { borderRadius: 22, padding: 22, gap: 14 }, button: { minHeight: 52, paddingHorizontal: 20, paddingVertical: 14, borderRadius: 16, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 10 }, input: { padding: 16, borderRadius: 16, borderWidth: 1, fontSize: 18, minHeight: 120, textAlignVertical: 'top' } });
