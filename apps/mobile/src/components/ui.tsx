import { Pressable, ScrollView, StyleSheet, Text, useColorScheme, View, type TextProps, type ViewStyle } from 'react-native';
import type { PropsWithChildren } from 'react';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Icon, type IconName } from './icon';
export function usePalette() {
  const dark = useColorScheme() === 'dark';
  return { background: dark ? '#171716' : '#F8F7F4', card: dark ? '#252523' : '#FFFFFF', ink: dark ? '#F8F7F4' : '#20201E', muted: dark ? '#AAA9A2' : '#74736E', border: dark ? '#393935' : '#E9E9E3', accent: '#F2AD8D' };
}
export function Label({ style, ...props }: TextProps) { const c = usePalette(); return <Text {...props} style={[{ color: c.ink, fontSize: 16, lineHeight: 24 }, style]} />; }
export function Screen({ children }: PropsWithChildren) { const c = usePalette(); const insets = useSafeAreaInsets(); return <ScrollView style={{ flex: 1, backgroundColor: c.background }} contentContainerStyle={[styles.screen, { paddingTop: Math.max(28, insets.top + 12) }]} keyboardShouldPersistTaps="handled">{children}</ScrollView>; }
export function Panel({ children, style }: PropsWithChildren<{ style?: ViewStyle }>) { const c = usePalette(); return <View style={[styles.panel, { backgroundColor: c.card, borderColor: c.border }, style]}>{children}</View>; }
export function Button({ title, onPress, disabled = false, secondary = false, icon }: { icon?: IconName; title: string; onPress(): void; disabled?: boolean; secondary?: boolean }) {
  const c = usePalette();
  return <Pressable accessibilityRole="button" accessibilityState={{ disabled }} disabled={disabled} onPress={onPress} style={({ pressed }) => [styles.button, { backgroundColor: secondary ? c.card : c.ink, borderWidth: secondary ? 1 : 0, borderColor: c.border, opacity: disabled ? 0.4 : pressed ? 0.7 : 1 }]}><Text style={{ color: secondary ? c.ink : c.background, fontSize: 16, fontWeight: '600' }}>{title}</Text>{icon && <Icon name={icon} color={secondary ? c.ink : c.background} size={20} />}</Pressable>;
}
export const styles = StyleSheet.create({ screen: { padding: 24, paddingBottom: 36, gap: 24, width: '100%', maxWidth: 600, alignSelf: 'center', flexGrow: 1 }, title: { fontSize: 30, lineHeight: 39, fontWeight: '700', letterSpacing: -1 }, subtitle: { fontSize: 14, lineHeight: 22, opacity: 0.65 }, panel: { borderWidth: 1, borderRadius: 22, padding: 22, gap: 14 }, button: { minHeight: 52, paddingHorizontal: 20, paddingVertical: 14, borderRadius: 16, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 10 }, input: { padding: 16, borderRadius: 16, borderWidth: 1, fontSize: 18, minHeight: 120, textAlignVertical: 'top' } });
