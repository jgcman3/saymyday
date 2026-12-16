import { useState } from 'react';
import { Redirect } from 'expo-router';
import { View } from 'react-native';
import { LaunchScreen } from '../components/launch-screen';
import { OnboardingFrame, OnboardingTitle } from '../components/onboarding-frame';
import { SentenceCreation } from '../components/sentence-creation';
import { Button, Label, usePalette } from '../components/ui';
import { useAppLanguage } from '../lib/app-language';
import { useApp } from '../lib/state';

const situations = [
  { prompt: '오늘 어떤 인사를 하셨나요?',
    examples: { ko: '좋은 아침이에요.', en: 'Good morning.', ja: 'おはようございます。', ar: 'صباح الخير.', zh: '早上好。' } },
  { prompt: '오늘 누군가에게 무엇을 부탁하셨나요?',
    examples: { ko: '물 한 잔만 주시겠어요?', en: 'Could you get me a glass of water?', ja: 'お水を一杯いただけますか？', ar: 'هل يمكنك أن تعطيني كوب ماء؟', zh: '可以给我一杯水吗？' } },
  { prompt: '오늘 어떤 질문을 하셨나요?',
    examples: { ko: '이거 어디에서 찾을 수 있나요?', en: 'Where can I find this?', ja: 'これはどこにありますか？', ar: 'أين يمكنني أن أجد هذا؟', zh: '我在哪里能找到这个？' } },
  { prompt: '오늘 약속을 잡으면서 뭐라고 하셨나요?',
    examples: { ko: '내일 저녁에 만날까요?', en: 'Shall we meet tomorrow evening?', ja: '明日の夜に会いませんか？', ar: 'هل نلتقي غدًا مساءً؟', zh: '我们明天晚上见，好吗？' } },
  { prompt: '오늘 있었던 일을 어떻게 전하셨나요?',
    examples: { ko: '오늘 산책을 다녀왔어요.', en: 'I went for a walk today.', ja: '今日は散歩に行きました。', ar: 'ذهبتُ في نزهة اليوم.', zh: '我今天去散步了。' } },
] as const;

export default function FirstSentences() {
  const { profile, ready } = useApp();
  const { t } = useAppLanguage();
  const c = usePalette();
  const [started, setStarted] = useState(false);
  if (!ready) return <LaunchScreen />;
  if (profile?.account_deletion_requested_at) return <Redirect href="/delete-account" />;
  if (!profile || profile.starter_step == null) return <Redirect href="/" />;
  const step = profile.starter_step;
  if (step === 0 && !started) return <OnboardingFrame
    footer={<Button title={t('첫 문장 등록하기')} onPress={() => setStarted(true)} />}>
    <View style={{ flex: 1, justifyContent: 'center', gap: 12, paddingVertical: 20 }}>
      <OnboardingTitle centered>{t('오늘 쓴 말을 등록해 볼까요?')}</OnboardingTitle>
      <Label style={{ textAlign: 'center', color: c.muted }}>
        {t('오늘 나눈 인사나 짧은 대화를 떠올려 보세요. 평소 쓰는 말로 남기면, 배우는 언어로 연습할 수 있어요.')}
      </Label>
    </View>
  </OnboardingFrame>;
  const situation = situations[step];
  return <SentenceCreation key={step} starter={{ step, total: situations.length,
    prompt: t(situation.prompt), example: situation.examples[profile.source_language] }} />;
}
