import { expect, it } from 'vitest';
import { deviceLanguage, translate, translateMilestone } from '../apps/mobile/src/lib/translation';
import { goalProgress, streakTitles } from '../packages/domain/progress';

it('uses the first supported device preference and falls back to English', () => {
  expect(deviceLanguage(['fr', 'ja', 'ko'])).toBe('ja');
  expect(deviceLanguage([null, 'AR', 'en'])).toBe('ar');
  expect(deviceLanguage(['fr', 'zh-Hans-CN', 'en'])).toBe('zh');
  expect(deviceLanguage(['es', null])).toBe('en');
});

it('preserves the Korean text and interpolates values into the selected translation', () => {
  expect(translate('ko', '닉네임을 입력하세요.')).toBe('닉네임을 입력하세요.');
  expect(translate('ja', '닉네임을 입력하세요.')).toBe('ニックネームを入力してください。');
  expect(translate('en', '연속 {days}일', { days: 3 })).toBe('3-day streak');
  expect(translate('zh', '연속 {days}일', { days: 3 })).toBe('连续学习 3 天');
});

it.each(['en', 'ja', 'ar', 'zh'] as const)('translates milestone names and celebrations in %s', language => {
  const { levels } = goalProgress(0, 0);
  const copy = [
    ...streakTitles.flatMap(title => [title.name, title.celebration.message]),
    ...levels.flatMap(level => [level.title, level.badgeName, level.celebration.message, level.celebration.tip]),
  ];
  for (const original of copy) expect(translateMilestone(language, original)).not.toBe(original);
});
