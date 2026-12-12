import { useRef, useState, type ComponentRef } from 'react';
import { Modal, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Icon } from '../../components/icon';
import { FirstHomeGuide } from '../../components/first-home-guide';
import { LaunchScreen } from '../../components/launch-screen';
import { Redirect, router, Tabs, usePathname } from 'expo-router';
import { requestCreationRecording } from '../../lib/creation-input';
import { useApp } from '../../lib/state';
import { useAppLanguage } from '../../lib/app-language';
import { ScreenBottomInset, usePalette } from '../../components/ui';

const destinations = [
  { title: '홈', path: '/home', icon: 'home' },
  { title: '내 문장', path: '/cards', icon: 'cards' },
  { title: '오늘 한 말 추가', path: '/create', icon: 'plus' },
  { title: '마이', path: '/me', icon: 'user' },
] as const;

const triggerSize = 56;
const optionSize = 48;
const arcRadius = 116;
const arcCenter = arcRadius + optionSize / 2;
const arcExtent = arcCenter + triggerSize / 2;

export default function TabLayout() {
  const { session, profile, ready } = useApp();
  const { t } = useAppLanguage();
  const c = usePalette(); const insets = useSafeAreaInsets();
  const path = usePathname();
  const menuRef = useRef<ComponentRef<typeof Pressable>>(null);
  const [open, setOpen] = useState(false);
  const bottom = Math.max(16, insets.bottom + 8);
  const right = Math.max(20, insets.right + 12);
  if (!ready) return <LaunchScreen />;
  if (!session || !profile) return <Redirect href="/" />;
  if (profile.account_deletion_requested_at) return <Redirect href="/delete-account" />;
  if (profile.starter_step != null) return <Redirect href="/first-sentences" />;
  if (profile.onboarding_welcome_pending) return <Redirect href="/signup-complete" />;
  function toggleButton(expanded: boolean) {
    return <Pressable ref={expanded ? undefined : menuRef}
      accessibilityRole="button" accessibilityLabel={t(expanded ? '메뉴 닫기' : '메뉴 열기')} aria-expanded={expanded}
      onPress={() => setOpen(!expanded)}
      style={({ pressed }) => [
        menuStyles.trigger,
        { backgroundColor: c.ink, borderColor: c.border },
        pressed && menuStyles.triggerPressed,
      ]}>
      <Icon name={expanded ? 'cross' : 'menu'} color={c.background} size={24} />
    </Pressable>;
  }
  return <ScreenBottomInset.Provider value={bottom + 72}><View style={{ flex: 1, backgroundColor: c.background }}>
    <FirstHomeGuide key={profile.id} active={Boolean(profile.home_guide_pending) && path === '/home' && !open} menuRef={menuRef}>
      <Tabs tabBar={() => null} screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: c.background } }}>
        <Tabs.Screen name="home" options={{ title: t('홈') }} />
        <Tabs.Screen name="cards" options={{ title: t('내 문장') }} />
        <Tabs.Screen name="me" options={{ title: t('마이') }} />
      </Tabs>
      <View style={{ position: 'absolute', right, bottom }}>{toggleButton(false)}</View>
    </FirstHomeGuide>
    <Modal visible={open} transparent animationType="fade" onRequestClose={() => setOpen(false)}>
      <View style={{ flex: 1 }} accessibilityViewIsModal onAccessibilityEscape={() => setOpen(false)}>
        <Pressable accessibilityRole="button" accessibilityLabel={t('메뉴 닫기')} onPress={() => setOpen(false)} style={{ position: 'absolute', inset: 0, backgroundColor: 'rgba(0,0,0,0.18)' }} />
        <View pointerEvents="box-none" style={{ position: 'absolute', right, bottom, width: arcExtent, height: arcExtent }}>
          <View pointerEvents="none" style={{ position: 'absolute', top: arcCenter - arcRadius, left: arcCenter - arcRadius,
            width: arcRadius, height: arcRadius, overflow: 'hidden' }}>
            <View style={{ width: arcRadius * 2, height: arcRadius * 2, borderRadius: arcRadius, borderWidth: 1.5, borderColor: c.muted, opacity: 0.65 }} />
          </View>
          {destinations.map((item, index) => {
            const angle = index * Math.PI / (2 * (destinations.length - 1));
            const selected = path === item.path;
            const left = arcCenter - arcRadius * Math.cos(angle) - optionSize / 2;
            const top = arcCenter - arcRadius * Math.sin(angle) - optionSize / 2;
            return <Pressable key={item.path} accessibilityRole="button" accessibilityLabel={t(item.title)} aria-selected={selected} onPress={() => {
              setOpen(false);
              if (item.path === '/create') requestCreationRecording();
              router.navigate(item.path);
            }} style={({ pressed }) => ({ position: 'absolute', left, top, width: optionSize, height: optionSize, borderRadius: optionSize / 2,
              borderWidth: 1, borderColor: selected ? c.ink : c.border, backgroundColor: selected ? c.ink : c.card,
              alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.65 : 1 })}>
              <Icon name={item.icon} color={selected ? c.background : c.ink} size={22} />
            </Pressable>;
          })}
          <View style={{ position: 'absolute', right: 0, bottom: 0 }}>{toggleButton(true)}</View>
        </View>
      </View>
    </Modal>
  </View></ScreenBottomInset.Provider>;
}

const menuStyles = StyleSheet.create({
  trigger: {
    width: triggerSize,
    height: triggerSize,
    borderRadius: triggerSize / 2,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    boxShadow: [
      { offsetX: 0, offsetY: 2, color: 'rgba(0,0,0,0.20)' },
      { offsetX: 0, offsetY: 5, blurRadius: 12, color: 'rgba(0,0,0,0.22)' },
      { offsetX: 0, offsetY: 3, blurRadius: 5, color: 'rgba(255,255,255,0.34)', inset: true },
      { offsetX: 0, offsetY: -3, blurRadius: 6, color: 'rgba(0,0,0,0.22)', inset: true },
    ],
  },
  triggerPressed: {
    transform: [{ translateY: 2 }],
    boxShadow: [
      { offsetX: 0, offsetY: 1, blurRadius: 4, color: 'rgba(0,0,0,0.18)' },
      { offsetX: 0, offsetY: 1, blurRadius: 3, color: 'rgba(255,255,255,0.20)', inset: true },
      { offsetX: 0, offsetY: -2, blurRadius: 4, color: 'rgba(0,0,0,0.22)', inset: true },
    ],
  },
});
