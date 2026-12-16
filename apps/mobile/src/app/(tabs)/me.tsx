import { Platform, Pressable, Share, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import Constants from 'expo-constants';
import { useState } from 'react';
import { useApp } from '../../lib/state';
import { useAppLanguage } from '../../lib/app-language';
import { languageNames } from '../../lib/language-names';
import { translateMilestone } from '../../lib/translation';
import { supabase } from '../../lib/supabase';
import { StreakOrnament } from '../../components/achievement-ornaments';
import { LegalLinks } from '../../components/legal-links';
import { Label, Panel, Screen, usePalette } from '../../components/ui';
import { Icon, type IconName } from '../../components/icon';
import { streakProgress, streakTitleProgress } from '../../../../../packages/domain/progress';

const installUrl: string | undefined = Platform.select({
  ios: Constants.expoConfig?.extra?.iosInstallUrl,
  android: Constants.expoConfig?.extra?.androidInstallUrl,
});

function MenuRow({ title, detail, icon, onPress }: { title: string; detail?: string; icon: IconName; onPress(): void }) {
  const c = usePalette();
  return <Pressable accessibilityRole="button" accessibilityLabel={title} accessibilityHint={detail} onPress={onPress}
    style={({ pressed }) => [layout.menuRow, { opacity: pressed ? 0.5 : 1 }]}>
    <Icon name={icon} color={c.ink} size={20} />
    <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
      <Label style={{ fontSize: 15 }}>{title}</Label>
      {!!detail && <Label style={{ fontSize: 12, lineHeight: 17, color: c.muted }}>{detail}</Label>}
    </View>
    <Icon name="chevron" color={c.muted} size={17} />
  </Pressable>;
}
export default function Me() {
  const { profile, daily, today } = useApp(); const c = usePalette(); const [error, setError] = useState('');
  const { language, t } = useAppLanguage();
  const { longest } = streakProgress(daily.map(day => day.day), today);
  const { currentTitle, displayTitle } = streakTitleProgress(longest);
  const title = translateMilestone(language, displayTitle);
  async function shareApp(link: string) {
    setError('');
    try {
      await Share.share({ message: t('SayMyDay에서 함께 연습해요.\n{link}\n\n초대 코드를 받았다면 가입할 때 입력해 주세요.', { link }) });
    } catch { setError(t('앱 링크를 공유하지 못했어요. 다시 시도해 주세요.')); }
  }

  return <Screen>
    <Panel style={layout.profilePanel}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <View accessible accessibilityLabel={`${t('연속 학습 칭호')}, ${title}`}
          style={{ flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          {currentTitle ? <StreakOrnament days={currentTitle.days} size={36} /> :
            <View style={{ width: 36, height: 36, alignItems: 'center', justifyContent: 'center' }}>
              <Icon name="flame" size={19} color={c.muted} />
            </View>}
          <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
            <Label style={{ color: c.muted, fontSize: 12, lineHeight: 18 }}>{t('연속 학습 칭호')}</Label>
            <Label style={{ fontSize: 18, lineHeight: 25, fontWeight: '700' }}>{title}</Label>
          </View>
        </View>
        {profile?.friend_name && <View accessible accessibilityLabel={`${t('닉네임')}, ${profile.friend_name}`}
          style={{ alignItems: 'flex-end', flexShrink: 1, maxWidth: '44%', gap: 2 }}>
          <Label style={{ color: c.muted, fontSize: 12, lineHeight: 18 }}>{t('닉네임')}</Label>
          <Label style={{ fontSize: 17, lineHeight: 25, fontWeight: '700', textAlign: 'right' }}>{profile.friend_name}</Label>
        </View>}
      </View>
      <View style={{ height: 1, backgroundColor: c.border }} />
      <Label style={{ color: c.muted, fontSize: 12, fontWeight: '600', letterSpacing: 1 }}>{t('내 언어')}</Label>
      {profile && <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}><Label style={{ fontSize: 22, fontWeight: '600', lineHeight: 30 }}>{t(languageNames[profile.source_language])}</Label><Icon name="arrow" color={c.muted} size={20} /><Label style={{ fontSize: 22, fontWeight: '600', lineHeight: 30 }}>{t(languageNames[profile.target_language])}</Label></View>}
      <Label style={{ fontSize: 12, color: c.muted }}>{t('학습 기준 시간대')} · {profile?.timezone}</Label>
    </Panel>
    <Panel style={layout.menuPanel}>
      <MenuRow title={t('친구')} icon="user" onPress={() => router.push('/friends')} />
      {installUrl && <>
        <View style={{ height: 1, backgroundColor: c.border }} />
        <MenuRow title={t('앱 공유하기')} detail={t('친구에게 초대 코드도 함께 알려 주세요.')}
          icon="arrow" onPress={() => void shareApp(installUrl)} />
      </>}
      <View style={{ height: 1, backgroundColor: c.border }} />
      <MenuRow title={t('목표 지도')} icon="flag" onPress={() => router.push('/goals')} />
      <View style={{ height: 1, backgroundColor: c.border }} />
      <MenuRow title={t('연속 지도')} icon="flame" onPress={() => router.push('/streak-map')} />
      <View style={{ height: 1, backgroundColor: c.border }} />
      <MenuRow title={t('학습 가이드')} icon="cards" onPress={() => router.push('/learning-guide')} />
      <View style={{ height: 1, backgroundColor: c.border }} />
      <MenuRow title={t('복습 단계 가이드')} icon="retry" onPress={() => router.push('/review-guide')} />
      <View style={{ height: 1, backgroundColor: c.border }} />
      <MenuRow title={t('모든 문장 삭제')} icon="trash" onPress={() => router.push({ pathname: '/delete-cards', params: { all: 'true' } })} />
      <View style={{ height: 1, backgroundColor: c.border }} />
      <MenuRow title={t('로그아웃')} icon="logout" onPress={() => { void supabase.auth.signOut().then(({ error }) => { if (error) setError(t('로그아웃하지 못했어요. 다시 시도해 주세요.')); }); }} />
    </Panel>
    <Panel style={layout.menuPanel}>
      <MenuRow title={t('계정 탈퇴')} icon="trash" onPress={() => router.push('/delete-account')} />
    </Panel>
    <LegalLinks />
    {!!error && <Label>{error}</Label>}
  </Screen>;
}

const layout = StyleSheet.create({
  profilePanel: { paddingHorizontal: 16, paddingVertical: 14, gap: 8 },
  menuPanel: { paddingHorizontal: 16, paddingVertical: 4, gap: 0 },
  menuRow: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 44, paddingVertical: 4 },
});
