import { Platform } from 'react-native';
import { requireOptionalNativeModule } from 'expo';
import Constants from 'expo-constants';
import { Asset } from 'expo-asset';
import { File } from 'expo-file-system';
import type { SourceLanguage } from '../../../../packages/contracts';
import { studyWidgetTimeline } from './study-widget-timeline';
import { translate } from './translation';

export const studyWidgetAvailable = Platform.OS === 'ios' && !!requireOptionalNativeModule('ExpoWidgets');
let latestUpdate = 0;
const sharedFiles = new Map<string, Promise<string | undefined>>();

// Metro needs literal asset paths. The four scenes use the same order as DayLandscape.
const scenes = [
  [
    () => require('../../assets/widget/valley-sunset-small.png'),
    () => require('../../assets/widget/valley-sunset-medium.png'),
    () => require('../../assets/widget/valley-dusk-small.png'),
    () => require('../../assets/widget/valley-dusk-medium.png'),
  ],
  [
    () => require('../../assets/widget/sailboat-sunset-small.png'),
    () => require('../../assets/widget/sailboat-sunset-medium.png'),
    () => require('../../assets/widget/sailboat-dusk-small.png'),
    () => require('../../assets/widget/sailboat-dusk-medium.png'),
  ],
  [
    () => require('../../assets/widget/peaks-sunset-small.png'),
    () => require('../../assets/widget/peaks-sunset-medium.png'),
    () => require('../../assets/widget/peaks-dusk-small.png'),
    () => require('../../assets/widget/peaks-dusk-medium.png'),
  ],
  [
    () => require('../../assets/widget/lighthouse-sunset-small.png'),
    () => require('../../assets/widget/lighthouse-sunset-medium.png'),
    () => require('../../assets/widget/lighthouse-dusk-small.png'),
    () => require('../../assets/widget/lighthouse-dusk-medium.png'),
  ],
] as const;

function sharedImage(key: string, load: () => number) {
  const existing = sharedFiles.get(key);
  if (existing) return existing;
  const result = shareAsset(key, load).catch(() => {
    sharedFiles.delete(key);
    return undefined;
  });
  sharedFiles.set(key, result);
  return result;
}

async function shareAsset(key: string, load: () => number) {
  const { widgetsDirectory } = await import('expo-widgets');
  if (!widgetsDirectory) return;
  const asset = Asset.fromModule(load());
  const file = new File(widgetsDirectory, `saymyday-${asset.hash ?? key}.png`);
  if (!file.exists) {
    const { localUri } = await asset.downloadAsync();
    if (!localUri) return;
    await new File(localUri).copy(file);
  }
  return file.uri;
}

export async function updateStudyWidget(streakDays: number, language: SourceLanguage, review?: {
  sentence: string; today: string; timezone: string; sceneIndex?: number;
}) {
  if (!studyWidgetAvailable) return;
  const request = ++latestUpdate;
  const { default: widget } = await import('./study-widget-view');
  const scene = (review?.sceneIndex ?? 0) % scenes.length;
  const [logoUri, landscape] = await Promise.all([
    sharedImage('logo', () => require('../../assets/saymyday-app-icon.png')),
    review?.sentence ? Promise.all(scenes[scene].map((load, i) => sharedImage('scene-' + scene + '-' + i, load))) : undefined,
  ]);
  // An older async load must not restore an earlier card after a swipe or sign-out.
  if (request !== latestUpdate) return;
  const scheme = Constants.expoConfig?.extra?.scheme;
  const fallback = { ...(logoUri ? { logoUri } : {}), url: scheme ? `${scheme}://home` : '', title: translate(language, '오늘도 한 문장'),
    detail: streakDays > 0 ? translate(language, '최근 연속 학습 {days}일', { days: streakDays }) : translate(language, '말하고 싶은 문장부터') };
  if (!review?.sentence) {
    widget.updateSnapshot(fallback);
    return;
  }
  const title = translate(language, '오늘의 문장');
  widget.updateTimeline(studyWidgetTimeline(review.sentence, review.today, review.timezone, new Date()).map(({ date, sentence }) => ({
    date, props: sentence ? { ...fallback, title, sentence, landscape } : fallback,
  })));
}
