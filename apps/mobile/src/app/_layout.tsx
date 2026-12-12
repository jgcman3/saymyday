import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Stack } from 'expo-router';
import { AchievementCelebration } from '../components/achievement-celebration';
import { DeviceLearningTools } from '../components/device-learning-tools';
import { LaunchScreen } from '../components/launch-screen';
import { AppLanguageProvider, useAppLanguage } from '../lib/app-language';
import { StateProvider } from '../lib/state';
import { usePalette } from '../components/ui';

const minimumLaunchMs = 1400;

export default function RootLayout() {
  return <StateProvider><AppLanguageProvider><AppRoutes /></AppLanguageProvider></StateProvider>;
}

function AppRoutes() {
  const c = usePalette();
  const { t } = useAppLanguage();
  const [showLaunch, setShowLaunch] = useState(true);
  useEffect(() => {
    const timer = setTimeout(() => setShowLaunch(false), minimumLaunchMs);
    return () => clearTimeout(timer);
  }, []);

  return <View style={{ flex: 1 }}>
    <DeviceLearningTools />
    <View style={{ flex: 1 }} aria-hidden={showLaunch} accessibilityElementsHidden={showLaunch}
      importantForAccessibility={showLaunch ? 'no-hide-descendants' : 'auto'}>
      <Stack screenOptions={{ headerShown: false, headerStyle: { backgroundColor: c.background }, headerTintColor: c.ink, headerShadowVisible: false, contentStyle: { backgroundColor: c.background } }}>
        <Stack.Screen name="index" options={{ headerShown: false }} />
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="learning-guide" options={{ title: t('학습 가이드') }} />
        <Stack.Screen name="review-guide" options={{ title: t('복습 단계 가이드') }} />
        <Stack.Screen name="goals" options={{ title: t('목표 지도') }} />
        <Stack.Screen name="streak-map" options={{ title: t('연속 지도') }} />
        <Stack.Screen name="friends" options={{ title: t('친구') }} />
        <Stack.Screen name="friend-invite" options={{ title: t('친구 초대') }} />
        <Stack.Screen name="delete-cards" options={{ title: t('문장 삭제'), presentation: 'modal' }} />
        <Stack.Screen name="delete-account" options={{ title: t('계정 탈퇴'), presentation: 'modal', gestureEnabled: false }} />
        <Stack.Screen name="practice" options={{ title: t('문장 연습'), gestureEnabled: false }} />
        <Stack.Screen name="create" options={{ title: t('문장 추가'), presentation: 'modal' }} />
        <Stack.Screen name="first-sentences" options={{ title: t('첫 문장 등록'), presentation: 'fullScreenModal', gestureEnabled: false }} />
        <Stack.Screen name="signup-complete" options={{ title: t('가입을 완료했어요!'), gestureEnabled: false }} />
        <Stack.Screen name="card/[id]" options={{ title: t('내 문장 연습'), gestureEnabled: false }} />
        <Stack.Screen name="auth/callback" options={{ title: t('로그인') }} />
      </Stack>
    </View>
    {showLaunch && <View accessibilityViewIsModal style={StyleSheet.absoluteFill}><LaunchScreen /></View>}
    {!showLaunch && <AchievementCelebration />}
  </View>;
}
