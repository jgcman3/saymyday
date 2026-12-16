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
  background: '#191614', card: '#292421', ink: '#FFF7F1', muted: '#BFB2A9', border: '#443D38',
  accent: '#F2AD8D', control: '#34312D', selected: '#473127',
  reviewButton: { pressed: '#33302C',
    failure: { face: '#422926', ink: '#FF9589', fill: '#5A2828' }, success: { face: '#203B30', ink: '#73DBA5', fill: '#1F4B34' } },
};
const palettes = {
  light: {
    background: '#FAF8F5', card: '#FFFFFF', ink: '#302720', muted: '#756860', border: '#EEE8E2',
    accent: '#F7B492', control: '#EEEAE5', selected: '#FFDFC9',
    reviewButton: { pressed: '#E5E1D9',
      failure: { face: '#F7E9E4', ink: '#AF4A3C', fill: '#F5B6AC' }, success: { face: '#E3F0E8', ink: '#326E52', fill: '#ABDDBF' } },
    home: {
      daily: { surface: '#EEEAE5', ink: '#302720', muted: '#776C63' },
      learningProgress: { track: '#EDE7E0', fill: '#E88A5F' },
      header: { ink: '#40332C', icon: '#A55331' },
      deck: { top: '#FFF1E4', bottom: '#FFDFC8', detail: '#7C482F', pill: '#FFFCF5F5', stage: '#FFEBDC' },
    },
  },
  dark: {
    ...dark,
    home: {
      daily: { surface: '#302B27', ink: dark.ink, muted: '#9E9992' },
      learningProgress: { track: '#3B3833', fill: dark.accent },
      header: { ink: '#F3E5DC', icon: '#F7B492' },
      deck: { top: '#453127', bottom: '#593928', detail: '#FFDAC1', pill: '#30231EF5', stage: '#382820' },
    },
  },
};
export function usePalette() { return palettes[useColorScheme() === 'dark' ? 'dark' : 'light']; }
export function Label({ style, ...props }: TextProps) { const c = usePalette(); return <Text {...props} style={[{ color: c.ink, fontSize: 16, lineHeight: 24 }, style]} />; }
export function BackHeader({ onPress, disabled = false, title }: { onPress(): void; disabled?: boolean; title?: string }) {
  const c = usePalette(); const insets = useSafeAreaInsets();
  const { t } = useAppLanguage();
  return <View style={{ width: '100%', maxWidth: styles.screen.maxWidth, alignSelf: 'center',
    paddingHorizontal: Math.max(20, insets.left + 8, insets.right + 8), paddingTop: insets.top + 4, paddingBottom: 8, flexDirection: 'row', alignItems: 'center', gap: 8 }}>
    <Pressable accessibilityRole="button" accessibilityLabel={t('돌아가기')} disabled={disabled} accessibilityState={{ disabled }} onPress={onPress}
      style={({ pressed }) => ({ width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center',
        backgroundColor: pressed ? c.control : c.card, opacity: disabled ? 0.4 : 1 })}>
      <View style={{ transform: [{ rotate: '180deg' }] }}><Icon name="chevron" size={20} color={c.ink} /></View>
    </Pressable>
    {title && <>
      <Label accessibilityRole="header" style={[styles.title, { flex: 1, textAlign: 'center', fontSize: 21 }]}>{title}</Label>
      <View style={{ width: 44 }} />
    </>}
  </View>;
}
export function Screen({ children, footer, onBack, headerTitle, backDisabled, scrollEnabled, bounces, scroll, topPadding }: PropsWithChildren<{
  footer?: ReactNode;
  headerTitle?: string;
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
    {onBack && <BackHeader title={headerTitle} onPress={onBack} disabled={backDisabled} />}
    <ScrollView {...scroll} style={{ flex: 1 }} scrollEnabled={scrollEnabled} bounces={bounces}
      contentContainerStyle={[styles.screen, { paddingTop: topPadding ?? (onBack ? 4 : Math.max(28, insets.top + 12)),
        paddingBottom: menuInset ? menuInset + 12 : Math.max(36, insets.bottom + 12) }, footer ? { gap: 0 } : undefined]}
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
export const styles = StyleSheet.create({ screen: { padding: 20, paddingBottom: 32, gap: 16, width: '100%', maxWidth: 600, alignSelf: 'center', flexGrow: 1 }, title: { fontSize: 24, lineHeight: 32, fontWeight: '700', letterSpacing: -1 }, subtitle: { fontSize: 14, lineHeight: 22, opacity: 0.65 }, panel: { borderRadius: 22, padding: 17, gap: 12 }, button: { minHeight: 52, paddingHorizontal: 20, paddingVertical: 14, borderRadius: 17, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 10 }, input: { padding: 16, borderRadius: 16, borderWidth: 1, fontSize: 18, minHeight: 120, textAlignVertical: 'top' } });
