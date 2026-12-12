import { Platform } from 'react-native';
import { requireOptionalNativeModule } from 'expo';
import Constants from 'expo-constants';
import type { SourceLanguage } from '../../../../packages/contracts';
import { studyWidgetTimeline } from './study-widget-timeline';
import { translate } from './translation';

export const studyWidgetAvailable = Platform.OS === 'ios' && !!requireOptionalNativeModule('ExpoWidgets');

export async function updateStudyWidget(streakDays: number, language: SourceLanguage, review?: {
  sentences: readonly string[]; today: string; timezone: string;
}) {
  if (!studyWidgetAvailable) return;
  const { default: widget } = await import('./study-widget-view');
  const scheme = Constants.expoConfig?.extra?.scheme;
  const fallback = { url: scheme ? `${scheme}://home` : '', title: translate(language, '오늘도 한 문장'),
    detail: streakDays > 0 ? translate(language, '최근 연속 학습 {days}일', { days: streakDays }) : translate(language, '말하고 싶은 문장부터') };
  if (!review?.sentences.length) {
    widget.updateSnapshot(fallback);
    return;
  }
  const title = translate(language, '오늘의 문장');
  widget.updateTimeline(studyWidgetTimeline(review.sentences, review.today, review.timezone, new Date()).map(({ date, sentence }) => ({
    date, props: sentence ? { ...fallback, title, sentence } : fallback,
  })));
}
