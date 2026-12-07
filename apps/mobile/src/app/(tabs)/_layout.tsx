import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Icon } from '../../components/icon';
import { Redirect, Tabs } from 'expo-router';
import { useApp } from '../../lib/state';
import { usePalette } from '../../components/ui';
export default function TabLayout() {
  const { session, profile } = useApp(); const c = usePalette(); const insets = useSafeAreaInsets();
  if (!session || !profile) return <Redirect href="/" />;
  return <Tabs screenOptions={{ headerShown: false, tabBarActiveTintColor: c.ink, tabBarInactiveTintColor: c.muted, tabBarLabelStyle: { fontSize: 11, fontWeight: '600', marginTop: 4 }, tabBarItemStyle: { paddingVertical: 8 }, tabBarStyle: { backgroundColor: c.card, borderTopColor: c.border, height: 68 + Math.max(8, insets.bottom), paddingBottom: Math.max(8, insets.bottom) }, sceneStyle: { backgroundColor: c.background } }}><Tabs.Screen name="home" options={{ title: '홈', tabBarIcon: ({ focused }) => <Icon name="home" color={focused ? c.ink : c.muted} /> }} /><Tabs.Screen name="cards" options={{ title: '내 카드', tabBarIcon: ({ focused }) => <Icon name="cards" color={focused ? c.ink : c.muted} /> }} /><Tabs.Screen name="me" options={{ title: '마이', tabBarIcon: ({ focused }) => <Icon name="user" color={focused ? c.ink : c.muted} /> }} /></Tabs>;
}
