import { useState } from 'react';
import { Modal, Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Icon, type IconName } from '../../components/icon';
import { Redirect, router, Tabs, usePathname } from 'expo-router';
import { useApp } from '../../lib/state';
import { Label, ScreenBottomInset, usePalette } from '../../components/ui';

const destinations = [
  { title: '홈', path: '/home', icon: 'home' },
  { title: '내 카드', path: '/cards', icon: 'cards' },
  { title: '오늘 한 말 추가', path: '/create', icon: 'plus' },
  { title: '마이', path: '/me', icon: 'user' },
] as const;

export default function TabLayout() {
  const { session, profile } = useApp();
  const c = usePalette(); const insets = useSafeAreaInsets();
  const path = usePathname();
  const [open, setOpen] = useState(false);
  const bottom = Math.max(16, insets.bottom + 8);
  const right = Math.max(20, insets.right + 12);
  if (!session || !profile) return <Redirect href="/" />;
  function toggleButton(expanded: boolean) {
    return <Pressable accessibilityRole="button" accessibilityLabel={expanded ? '메뉴 닫기' : '메뉴 열기'} accessibilityState={{ expanded }} onPress={() => setOpen(!expanded)} style={({ pressed }) => ({ width: 56, height: 56, borderRadius: 28, alignItems: 'center', justifyContent: 'center', backgroundColor: c.ink, opacity: pressed ? 0.8 : 1, borderWidth: 1, borderColor: c.border })}>
      <Icon name={expanded ? 'cross' : 'menu'} color={c.background} size={24} />
    </Pressable>;
  }
  return <ScreenBottomInset.Provider value={bottom + 72}><View style={{ flex: 1, backgroundColor: c.background }}>
    <Tabs tabBar={() => null} screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: c.background } }}>
      <Tabs.Screen name="home" options={{ title: '홈' }} />
      <Tabs.Screen name="cards" options={{ title: '내 카드' }} />
      <Tabs.Screen name="me" options={{ title: '마이' }} />
    </Tabs>
    <View style={{ position: 'absolute', right, bottom }}>{toggleButton(false)}</View>
    <Modal visible={open} transparent animationType="fade" onRequestClose={() => setOpen(false)}>
      <View style={{ flex: 1 }} accessibilityViewIsModal onAccessibilityEscape={() => setOpen(false)}>
        <Pressable accessibilityRole="button" accessibilityLabel="메뉴 닫기" onPress={() => setOpen(false)} style={{ position: 'absolute', inset: 0, backgroundColor: 'rgba(0,0,0,0.18)' }} />
        <View style={{ position: 'absolute', right, bottom, alignItems: 'flex-end', gap: 12 }}>
          <View style={{ width: 180, backgroundColor: c.card, borderWidth: 1, borderColor: c.border, borderRadius: 20, padding: 8 }}>
            {destinations.map(item => <Pressable key={item.path} accessibilityRole="button" accessibilityState={{ selected: path === item.path }} onPress={() => { setOpen(false); router.navigate(item.path); }} style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 52, paddingHorizontal: 14, borderRadius: 12, backgroundColor: path === item.path ? c.background : 'transparent', opacity: pressed ? 0.6 : 1 })}>
              <Icon name={item.icon as IconName} color={c.ink} size={20} /><Label style={{ fontSize: 15, fontWeight: path === item.path ? '600' : '400' }}>{item.title}</Label>
            </Pressable>)}
          </View>
          {toggleButton(true)}
        </View>
      </View>
    </Modal>
  </View></ScreenBottomInset.Provider>;
}
