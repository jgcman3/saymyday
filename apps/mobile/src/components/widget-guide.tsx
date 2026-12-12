import { View } from 'react-native';
import { useAppLanguage } from '../lib/app-language';
import { BrandMark } from './launch-screen';
import { OnboardingTitle } from './onboarding-frame';
import { Label, Panel, styles } from './ui';

export function WidgetGuide({ appName, available }: { appName: string; available: boolean }) {
  const { t } = useAppLanguage();
  return <>
    <View style={{ gap: 8 }}>
      <OnboardingTitle>{t('홈 화면에서도 응원할게요')}</OnboardingTitle>
      <Label style={styles.subtitle}>{t('오늘도 한 문장. 위젯을 눌러 연습을 이어가세요.')}</Label>
    </View>
    <View style={{ alignItems: 'center' }}>
      <View style={{ width: 154, minHeight: 154, gap: 16, padding: 16, borderRadius: 28, backgroundColor: '#F1D8C8', justifyContent: 'center' }}>
        <BrandMark size={34} />
        <Label style={{ color: '#382920', fontSize: 16, lineHeight: 21, fontWeight: '700' }}>{t('오늘도 한 문장')}</Label>
        <Label style={{ color: '#5F4A3E', fontSize: 12, lineHeight: 16 }}>SayMyDay</Label>
      </View>
    </View>
    {available ? <Panel style={{ gap: 6 }}>
      <Label style={{ fontSize: 14 }}>{t('홈 화면의 빈 곳을 길게 누르세요.')}</Label>
      <Label style={{ fontSize: 14 }}>{t('편집 → 위젯 추가를 누르세요.')}</Label>
      <Label style={{ fontSize: 14 }}>{t('{appName}을 검색하고 위젯을 추가하세요.', { appName })}</Label>
    </Panel> : <Label style={styles.subtitle}>{t('위젯은 SayMyDay iPhone 앱에서 추가할 수 있어요.')}</Label>}
  </>;
}
