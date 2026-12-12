import { Redirect } from 'expo-router';
import { LaunchScreen } from '../components/launch-screen';
import { SentenceCreation } from '../components/sentence-creation';
import { useAppLanguage } from '../lib/app-language';
import { useApp } from '../lib/state';

const situations = [
  { prompt: '오늘 어떤 인사를 하셨나요?',
    examples: { ko: '좋은 아침이에요.', en: 'Good morning.', ja: 'おはようございます。', ar: 'صباح الخير.' } },
  { prompt: '오늘 누군가에게 무엇을 부탁하셨나요?',
    examples: { ko: '물 한 잔만 주시겠어요?', en: 'Could you get me a glass of water?', ja: 'お水を一杯いただけますか？', ar: 'هل يمكنك أن تعطيني كوب ماء؟' } },
  { prompt: '오늘 어떤 질문을 하셨나요?',
    examples: { ko: '이거 어디에서 찾을 수 있나요?', en: 'Where can I find this?', ja: 'これはどこにありますか？', ar: 'أين يمكنني أن أجد هذا؟' } },
  { prompt: '오늘 약속을 잡으면서 뭐라고 하셨나요?',
    examples: { ko: '내일 저녁에 만날까요?', en: 'Shall we meet tomorrow evening?', ja: '明日の夜に会いませんか？', ar: 'هل نلتقي غدًا مساءً؟' } },
  { prompt: '오늘 있었던 일을 어떻게 전하셨나요?',
    examples: { ko: '오늘 산책을 다녀왔어요.', en: 'I went for a walk today.', ja: '今日は散歩に行きました。', ar: 'ذهبتُ في نزهة اليوم.' } },
] as const;

export default function FirstSentences() {
  const { profile, ready } = useApp();
  const { t } = useAppLanguage();
  if (!ready) return <LaunchScreen />;
  if (profile?.account_deletion_requested_at) return <Redirect href="/delete-account" />;
  if (!profile || profile.starter_step == null) return <Redirect href="/" />;
  const step = profile.starter_step;
  const situation = situations[step];
  return <SentenceCreation key={step} starter={{ step, total: situations.length,
    prompt: t(situation.prompt), example: situation.examples[profile.source_language] }} />;
}
