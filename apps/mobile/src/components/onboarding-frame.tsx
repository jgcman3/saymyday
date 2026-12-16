import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useContext, type PropsWithChildren, type ReactNode } from 'react';
import { BottomMenuInsetContext } from '../lib/bottom-menu-layout';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Label, usePalette } from './ui';

export function OnboardingFrame({ children, footer, progress }: PropsWithChildren<{
  footer: ReactNode;
  progress?: { step: number; total: number; label: string };
}>) {
  const c = usePalette();
  const insets = useSafeAreaInsets();
  const menuInset = useContext(BottomMenuInsetContext);
  return <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1, backgroundColor: c.background }}>
    <View style={[layout.container, { paddingTop: Math.max(18, insets.top + 8), paddingBottom: menuInset ? menuInset + 10 : Math.max(16, insets.bottom + 8) }]}>
      {progress && <View accessible accessibilityRole="progressbar" accessibilityLabel={progress.label}
        accessibilityValue={{ min: 0, now: progress.step, max: progress.total }} style={layout.progress}>
        <View style={layout.progressText}>
          <Label style={{ color: c.muted, fontSize: 13 }}>{progress.label}</Label>
          <Label style={{ color: c.muted, fontSize: 13, fontVariant: ['tabular-nums'] }}>{progress.step}/{progress.total}</Label>
        </View>
        <View style={layout.track}>{Array.from({ length: progress.total }, (_, i) =>
          <View key={i} style={[layout.segment, { backgroundColor: i < progress.step ? c.accent : c.border }]} />,
        )}</View>
      </View>}
      <ScrollView style={{ flex: 1 }} contentContainerStyle={layout.content} keyboardShouldPersistTaps="handled">
        {children}
      </ScrollView>
      <View style={layout.footer}>{footer}</View>
    </View>
  </KeyboardAvoidingView>;
}

export function OnboardingTitle({ children, centered }: { children: string; centered?: boolean }) {
  const { width } = useWindowDimensions();
  const fontSize = width < 360 ? 21 : 23;
  return <Label accessibilityRole="header" lineBreakStrategyIOS="hangul-word" textBreakStrategy="balanced"
    style={{ fontSize, lineHeight: fontSize + 9, fontWeight: '700', letterSpacing: -0.4, textAlign: centered ? 'center' : undefined }}>
    {children}
  </Label>;
}

const layout = StyleSheet.create({
  container: { flex: 1, width: '100%', maxWidth: 560, alignSelf: 'center', paddingHorizontal: 20 },
  progress: { gap: 6 },
  progressText: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  track: { flexDirection: 'row', gap: 5 },
  segment: { flex: 1, height: 4, borderRadius: 2 },
  content: { flexGrow: 1, paddingVertical: 20, gap: 13 },
  footer: { gap: 8 },
});
