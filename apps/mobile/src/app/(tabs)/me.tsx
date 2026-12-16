import { Platform, Pressable, Share, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import Constants from 'expo-constants';
import { useState } from 'react';
import { useApp } from '../../lib/state';
import { useAppLanguage } from '../../lib/app-language';
import { languageNames } from '../../lib/language-names';
import { translateMilestone } from '../../lib/translation';
import { Label, Panel, Screen, styles, usePalette } from '../../components/ui';
import { Icon } from '../../components/icon';
import { goalProgress, streakProgress, streakTitleProgress } from '../../../../../packages/domain/progress';

const installUrl: string | undefined = Platform.select({
  ios: Constants.expoConfig?.extra?.iosInstallUrl,
  android: Constants.expoConfig?.extra?.androidInstallUrl,
});

function MenuRow({ title, detail, onPress }: { title: string; detail?: string; onPress(): void }) {
  const c = usePalette();
  return <Pressable accessibilityRole="button" accessibilityLabel={title} accessibilityHint={detail} onPress={onPress}
    style={({ pressed }) => [layout.menuRow, { opacity: pressed ? 0.5 : 1 }]}>
    <Label style={{ fontSize: 15, fontWeight: '600', flexShrink: 1 }}>{title}</Label>
    <View style={{ flex: 1, alignItems: 'flex-end' }}>
      {!!detail && <Label style={{ fontSize: 12, lineHeight: 17, textAlign: 'right', color: c.muted }}>{detail}</Label>}
    </View>
    <Icon name="chevron" color={c.muted} size={15} />
  </Pressable>;
}

export default function Me() {
  const { profile, daily, today, catalog, peak } = useApp();
  const c = usePalette();
  const [error, setError] = useState('');
  const { language, t } = useAppLanguage();
  const { current, longest } = streakProgress(daily.map(day => day.day), today);
  const { currentLevel } = goalProgress(catalog.groups.remembered.length, peak);
  const title = translateMilestone(language, streakTitleProgress(longest).displayTitle);
  const divider = <View style={{ height: StyleSheet.hairlineWidth, backgroundColor: c.border }} />;
  async function shareApp(link: string) {
    setError('');
    try {
      await Share.share({ message: t('SayMyDay에서 함께 연습해요.\n{link}\n\n초대 코드를 받았다면 가입할 때 입력해 주세요.', { link }) });
    } catch { setError(t('앱 링크를 공유하지 못했어요. 다시 시도해 주세요.')); }
  }

  return <Screen>
    <View style={layout.heading}>
      <Label accessibilityRole="header" style={styles.title}>{t('마이')}</Label>
      {!!profile?.friend_name && <Label accessibilityLabel={`${t('닉네임')}, ${profile.friend_name}`}
        style={[layout.name, { backgroundColor: c.card }]}>{profile.friend_name}</Label>}
    </View>
    <Panel style={{ gap: 5 }}>
      <Label style={{ color: c.muted, fontSize: 12, lineHeight: 18 }}>{t('연속 학습 칭호')}</Label>
      <View style={layout.streak}>
        <Label accessibilityLabel={t('연속 {days}일', { days: current })}
          style={{ fontSize: 29, lineHeight: 38, fontWeight: '700' }}>{t('{days}일', { days: current })}</Label>
        <Label style={[layout.name, { backgroundColor: c.selected }]}>{title}</Label>
        {profile && <Label style={{ marginStart: 'auto', fontSize: 13, fontWeight: '600' }}>
          {t(languageNames[profile.source_language])} → {t(languageNames[profile.target_language])}
        </Label>}
      </View>
    </Panel>
    <Panel style={layout.menuPanel}>
      <MenuRow title={t('친구')} onPress={() => router.push('/friends')} />
      {installUrl && <>
        {divider}
        <MenuRow title={t('앱 공유하기')} detail={t('친구에게 초대 코드도 함께 알려 주세요.')} onPress={() => void shareApp(installUrl)} />
      </>}
      {divider}
      <MenuRow title={t('목표 지도')} detail={t('레벨{level}', { level: currentLevel })} onPress={() => router.push('/goals')} />
      {divider}
      <MenuRow title={t('연속 지도')} detail={t('최장 연속 {days}일', { days: longest })} onPress={() => router.push('/streak-map')} />
    </Panel>
    <Panel style={layout.menuPanel}>
      <MenuRow title={t('학습 가이드')} onPress={() => router.push('/learning-guide')} />
      {divider}
      <MenuRow title={t('복습 단계 가이드')} onPress={() => router.push('/review-guide')} />
      {divider}
      <MenuRow title={t('계정 관리')} onPress={() => router.push('/account')} />
    </Panel>
    {!!error && <Label accessibilityRole="alert">{error}</Label>}
  </Screen>;
}

const layout = StyleSheet.create({
  heading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10, minHeight: 44 },
  name: { overflow: 'hidden', borderRadius: 16, paddingHorizontal: 11, paddingVertical: 5, fontSize: 12, lineHeight: 17, fontWeight: '600', maxWidth: '64%' },
  streak: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
  menuPanel: { paddingHorizontal: 17, paddingVertical: 3, gap: 0 },
  menuRow: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 50, paddingVertical: 7 },
});
