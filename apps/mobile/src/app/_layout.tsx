import { Stack } from 'expo-router';
import { StateProvider } from '../lib/state';
import { usePalette } from '../components/ui';
export default function RootLayout() {
  const c = usePalette();
  return <StateProvider><Stack screenOptions={{ headerShown: false, headerStyle: { backgroundColor: c.background }, headerTintColor: c.ink, headerShadowVisible: false, contentStyle: { backgroundColor: c.background } }}><Stack.Screen name="index" options={{ headerShown: false }} /><Stack.Screen name="(tabs)" options={{ headerShown: false }} /><Stack.Screen name="goals" options={{ title: "목표 지도" }} /><Stack.Screen name="delete-cards" options={{ title: "카드 삭제", presentation: "modal" }} /><Stack.Screen name="practice" options={{ title: '카드뭉치 연습' }} /><Stack.Screen name="create" options={{ title: '표현 추가', presentation: 'modal' }} /><Stack.Screen name="card/[id]" options={{ title: '내 표현 연습' }} /><Stack.Screen name="auth/callback" options={{ title: '로그인' }} /></Stack></StateProvider>;
}
