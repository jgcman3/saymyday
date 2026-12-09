import { router } from 'expo-router';
import { LearningGuide } from '../components/learning-guide';

export default function Guide() {
  return <LearningGuide actionLabel="돌아가기" exitLabel="닫기" onAction={() => {
    if (router.canGoBack()) router.back();
    else router.replace('/');
  }} />;
}
