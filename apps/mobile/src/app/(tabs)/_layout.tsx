import { Redirect, Tabs } from 'expo-router';
import { useApp } from '../../lib/state';
import { usePalette } from '../../components/ui';
export default function TabLayout() {
  const { session, profile } = useApp(); const c = usePalette();
  if (!session || !profile) return <Redirect href="/" />;
  return <Tabs screenOptions={{ headerShown: false, tabBarActiveTintColor: c.ink, tabBarInactiveTintColor: c.muted, tabBarStyle: { backgroundColor: c.background, borderTopColor: c.border }, sceneStyle: { backgroundColor: c.background } }}><Tabs.Screen name="index" options={{ title: '홈' }} /><Tabs.Screen name="cards" options={{ title: '내 카드' }} /><Tabs.Screen name="me" options={{ title: '마이' }} /></Tabs>;
}
