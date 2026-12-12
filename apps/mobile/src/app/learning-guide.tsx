import { router } from 'expo-router';
import { LearningGuide } from '../components/learning-guide';
import { useAppLanguage } from '../lib/app-language';

export default function Guide() {
  const { t } = useAppLanguage();
  return <LearningGuide actionLabel={t('돌아가기')} closeLabel={t('닫기')} onAction={() => {
    if (router.canGoBack()) router.back();
    else router.replace('/');
  }} />;
}
