import { Platform } from 'react-native';
import { requireOptionalNativeModule } from 'expo';
import Constants from 'expo-constants';
import type { SourceLanguage } from '../../../../packages/contracts';
import { translate } from './translation';

export const studyWidgetAvailable = Platform.OS === 'ios' && !!requireOptionalNativeModule('ExpoWidgets');

export async function updateStudyWidget(streakDays: number, language: SourceLanguage) {
  if (!studyWidgetAvailable) return;
  const { default: widget } = await import('./study-widget-view');
  const scheme = Constants.expoConfig?.extra?.scheme;
  widget.updateSnapshot({ url: scheme ? `${scheme}://home` : '', title: translate(language, '오늘도 한 문장'),
    detail: streakDays > 0 ? translate(language, '최근 연속 학습 {days}일', { days: streakDays }) : translate(language, '말하고 싶은 문장부터') });
}
