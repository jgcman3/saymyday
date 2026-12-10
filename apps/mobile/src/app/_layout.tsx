import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Stack } from 'expo-router';
import { AchievementCelebration } from '../components/achievement-celebration';
import { LaunchScreen } from '../components/launch-screen';
import { StateProvider } from '../lib/state';
import { usePalette } from '../components/ui';

const minimumLaunchMs = 1400;

export default function RootLayout() {
  const c = usePalette();
  const [showLaunch, setShowLaunch] = useState(true);
  useEffect(() => {
    const timer = setTimeout(() => setShowLaunch(false), minimumLaunchMs);
    return () => clearTimeout(timer);
  }, []);

  return <StateProvider><View style={{ flex: 1 }}>
    <View style={{ flex: 1 }} aria-hidden={showLaunch} accessibilityElementsHidden={showLaunch}
      importantForAccessibility={showLaunch ? 'no-hide-descendants' : 'auto'}>
      <Stack screenOptions={{ headerShown: false, headerStyle: { backgroundColor: c.background }, headerTintColor: c.ink, headerShadowVisible: false, contentStyle: { backgroundColor: c.background } }}>
        <Stack.Screen name="index" options={{ headerShown: false }} />
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="learning-guide" options={{ title: '학습 가이드' }} />
        <Stack.Screen name="review-guide" options={{ title: '복습 단계 가이드' }} />
        <Stack.Screen name="goals" options={{ title: '목표 지도' }} />
        <Stack.Screen name="streak-map" options={{ title: '연속 지도' }} />
        <Stack.Screen name="delete-cards" options={{ title: '문장 삭제', presentation: 'modal' }} />
        <Stack.Screen name="practice" options={{ title: '문장 연습', gestureEnabled: false }} />
        <Stack.Screen name="create" options={{ title: '문장 추가', presentation: 'modal' }} />
        <Stack.Screen name="card/[id]" options={{ title: '내 문장 연습', gestureEnabled: false }} />
        <Stack.Screen name="auth/callback" options={{ title: '로그인' }} />
      </Stack>
    </View>
    {showLaunch && <View accessibilityViewIsModal style={StyleSheet.absoluteFill}><LaunchScreen /></View>}
    {!showLaunch && <AchievementCelebration />}
  </View></StateProvider>;
}
