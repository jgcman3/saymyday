import { Platform, Pressable, ScrollView, StyleSheet, Text, useColorScheme, View, type TextProps, type ViewStyle } from 'react-native';
import { createContext, useContext, type ComponentPropsWithRef, type PropsWithChildren, type ReactNode } from 'react';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAppLanguage } from '../lib/app-language';
import { Icon, type IconName } from './icon';
export const ScreenBottomInset = createContext(0);
export const sentenceTypography = {
  fontFamily: Platform.select({ ios: 'Avenir Next', android: 'sans-serif', web: '"Avenir Next", system-ui, sans-serif' }),
  fontWeight: '500',
} as const;
export function usePalette() {
  const dark = useColorScheme() === 'dark';
  return { background: dark ? '#171716' : '#F8F7F4', card: dark ? '#252523' : '#FFFFFF', ink: dark ? '#F8F7F4' : '#20201E', muted: dark ? '#AAA9A2' : '#74736E', border: dark ? '#393935' : '#E9E9E3', accent: '#F2AD8D' };
}
export function Label({ style, ...props }: TextProps) { const c = usePalette(); return <Text {...props} style={[{ color: c.ink, fontSize: 16, lineHeight: 24 }, style]} />; }
export function FloatingBack({ onPress, disabled = false }: { onPress(): void; disabled?: boolean }) {
  const c = usePalette(); const insets = useSafeAreaInsets();
  const { t } = useAppLanguage();
  return <Pressable accessibilityRole="button" accessibilityLabel={t('돌아가기')} disabled={disabled} accessibilityState={{ disabled }} onPress={onPress}
    style={({ pressed }) => ({ position: 'absolute', right: Math.max(20, insets.right + 12), bottom: Math.max(16, insets.bottom + 8), width: 56, height: 56, borderRadius: 28, alignItems: 'center', justifyContent: 'center', backgroundColor: c.ink, borderWidth: 1, borderColor: c.border, opacity: disabled ? 0.4 : pressed ? 0.8 : 1 })}>
    <Icon name="logout" size={24} color={c.background} />
  </Pressable>;
}
export function Screen({ children, footer, onBack, backDisabled, scrollEnabled, bounces, scroll }: PropsWithChildren<{
  footer?: ReactNode;
  onBack?(): void;
  backDisabled?: boolean;
  scrollEnabled?: boolean;
  bounces?: boolean;
  scroll?: Pick<ComponentPropsWithRef<typeof ScrollView>, 'ref' | 'onContentSizeChange' | 'removeClippedSubviews'>;
}>) {
  const c = usePalette(); const bottomInset = useContext(ScreenBottomInset); const insets = useSafeAreaInsets();
  return <View style={{ flex: 1, backgroundColor: c.background }}>
    <ScrollView {...scroll} style={{ flex: 1 }} scrollEnabled={scrollEnabled} bounces={bounces}
      contentContainerStyle={[styles.screen, { paddingTop: Math.max(28, insets.top + 12), paddingBottom: Math.max(36, bottomInset, onBack ? insets.bottom + 96 : 0) }, footer ? { gap: 0 } : undefined]}
      keyboardShouldPersistTaps="handled">
      {footer ? <><View style={{ gap: styles.screen.gap }}>{children}</View>{footer}</> : children}
    </ScrollView>
    {onBack && <FloatingBack onPress={onBack} disabled={backDisabled} />}
  </View>;
}
export function Panel({ children, style }: PropsWithChildren<{ style?: ViewStyle }>) { const c = usePalette(); return <View style={[styles.panel, { backgroundColor: c.card, borderColor: c.border }, style]}>{children}</View>; }
export function Button({ title, onPress, disabled = false, secondary = false, icon }: { icon?: IconName; title: string; onPress(): void; disabled?: boolean; secondary?: boolean }) {
  const c = usePalette();
  return <Pressable accessibilityRole="button" accessibilityState={{ disabled }} disabled={disabled} onPress={onPress} style={({ pressed }) => [styles.button, { backgroundColor: secondary ? c.card : c.ink, borderWidth: secondary ? 1 : 0, borderColor: c.border, opacity: disabled ? 0.4 : pressed ? 0.7 : 1 }]}><Text style={{ color: secondary ? c.ink : c.background, fontSize: 16, fontWeight: '600' }}>{title}</Text>{icon && <Icon name={icon} color={secondary ? c.ink : c.background} size={20} />}</Pressable>;
}
export const styles = StyleSheet.create({ screen: { padding: 24, paddingBottom: 36, gap: 24, width: '100%', maxWidth: 600, alignSelf: 'center', flexGrow: 1 }, title: { fontSize: 30, lineHeight: 39, fontWeight: '700', letterSpacing: -1 }, subtitle: { fontSize: 14, lineHeight: 22, opacity: 0.65 }, panel: { borderWidth: 1, borderRadius: 22, padding: 22, gap: 14 }, button: { minHeight: 52, paddingHorizontal: 20, paddingVertical: 14, borderRadius: 16, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 10 }, input: { padding: 16, borderRadius: 16, borderWidth: 1, fontSize: 18, minHeight: 120, textAlignVertical: 'top' } });
