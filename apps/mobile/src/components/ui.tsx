import { Pressable, ScrollView, StyleSheet, Text, useColorScheme, View, type TextProps, type ViewStyle } from 'react-native';
import type { PropsWithChildren } from 'react';
export function usePalette() {
  const dark = useColorScheme() === 'dark';
  return { background: dark ? '#171716' : '#FAFAF7', card: dark ? '#252523' : '#FFFFFF', ink: dark ? '#FAFAF7' : '#20201E', muted: dark ? '#AAA9A2' : '#73736B', border: dark ? '#393935' : '#E9E9E3', accent: '#F2AD8D' };
}
export function Label({ style, ...props }: TextProps) { const c = usePalette(); return <Text {...props} style={[{ color: c.ink, fontSize: 16, lineHeight: 24 }, style]} />; }
export function Screen({ children }: PropsWithChildren) { const c = usePalette(); return <ScrollView style={{ flex: 1, backgroundColor: c.background }} contentContainerStyle={styles.screen} keyboardShouldPersistTaps="handled">{children}</ScrollView>; }
export function Panel({ children, style }: PropsWithChildren<{ style?: ViewStyle }>) { const c = usePalette(); return <View style={[styles.panel, { backgroundColor: c.card, borderColor: c.border }, style]}>{children}</View>; }
export function Button({ title, onPress, disabled = false, secondary = false }: { title: string; onPress(): void; disabled?: boolean; secondary?: boolean }) {
  const c = usePalette();
  return <Pressable accessibilityRole="button" accessibilityState={{ disabled }} disabled={disabled} onPress={onPress} style={({ pressed }) => [styles.button, { backgroundColor: secondary ? c.border : c.ink, opacity: disabled ? 0.4 : pressed ? 0.7 : 1 }]}><Text style={{ color: secondary ? c.ink : c.background, fontSize: 16, fontWeight: '600' }}>{title}</Text></Pressable>;
}
export const styles = StyleSheet.create({ screen: { padding: 24, paddingBottom: 44, gap: 20, width: '100%', maxWidth: 600, alignSelf: 'center', flexGrow: 1 }, title: { fontSize: 32, lineHeight: 40, fontWeight: '700', letterSpacing: -1 }, subtitle: { fontSize: 14, lineHeight: 22, opacity: 0.65 }, panel: { borderWidth: 1, borderRadius: 24, padding: 24, gap: 16 }, button: { minHeight: 52, paddingHorizontal: 20, paddingVertical: 14, borderRadius: 16, alignItems: 'center', justifyContent: 'center' }, input: { padding: 16, borderRadius: 16, borderWidth: 1, fontSize: 18, minHeight: 120, textAlignVertical: 'top' } });
