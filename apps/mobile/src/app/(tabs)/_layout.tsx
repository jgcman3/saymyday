import { useMemo, useState } from 'react';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BottomMenu, bottomMenuItems } from '../../components/bottom-menu';
import { FirstHomeGuide } from '../../components/first-home-guide';
import { LaunchScreen } from '../../components/launch-screen';
import { Redirect, Tabs, usePathname } from 'expo-router';
import { useApp } from '../../lib/state';
import { useAppLanguage } from '../../lib/app-language';
import { HomeFocusModeContext } from '../../lib/home-focus-mode';
import { BottomMenuInsetContext, bottomMenuPadding, bottomMenuSpacing } from '../../lib/bottom-menu-layout';
import { usePalette } from '../../components/ui';

export default function TabLayout() {
  const { session, profile, ready } = useApp();
  const { t } = useAppLanguage();
  const c = usePalette();
  const { bottom } = useSafeAreaInsets();
  const path = usePathname();
  const [focused, setFocused] = useState(false);
  const focusMode = useMemo(() => ({ focused, setFocused }), [focused]);
  if (!ready) return <LaunchScreen />;
  if (!session || !profile) return <Redirect href="/" />;
  if (profile.account_deletion_requested_at) return <Redirect href="/delete-account" />;
  if (profile.starter_step != null) return <Redirect href="/first-sentences" />;
  if (profile.onboarding_welcome_pending) return <Redirect href="/signup-complete" />;
  const focusModeVisible = focused && path === '/home';
  const menuInset = bottomMenuSpacing.railHeight + bottomMenuSpacing.top + bottomMenuPadding(bottom);

  return <HomeFocusModeContext.Provider value={focusMode}>
    <BottomMenuInsetContext.Provider value={menuInset}>
      <View style={{ flex: 1, backgroundColor: c.background }}>
        <FirstHomeGuide key={profile.id} active={!focusModeVisible && Boolean(profile.home_guide_pending) && path === '/home'}
          menuItems={bottomMenuItems} renderMenu={preview => <BottomMenu path={path} hidden={focusModeVisible} preview={preview} />}>
          <Tabs backBehavior="history" tabBar={() => null} screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: c.background } }}>
            <Tabs.Screen name="home" options={{ title: t('홈') }} />
            <Tabs.Screen name="cards" options={{ title: t('내 문장') }} />
            <Tabs.Screen name="create" options={{ title: t('문장 추가') }} />
            <Tabs.Screen name="me" options={{ title: t('마이') }} />
          </Tabs>
        </FirstHomeGuide>
      </View>
    </BottomMenuInsetContext.Provider>
  </HomeFocusModeContext.Provider>;
}
