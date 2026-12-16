import { sourceLanguages, type SourceLanguage } from '../../../../packages/contracts';
import { onboardingCopy } from './copy/onboarding';
import { navigationCopy } from './copy/navigation';
import { studyCopy } from './copy/study';
import { reviewCopy } from './copy/review';
import { accountCopy } from './copy/account';
import { progressCopy } from './copy/progress';
import { celebrationCopy } from './copy/celebrations';
import { chineseCopy } from './copy/chinese';

const copy = { ...onboardingCopy, ...navigationCopy, ...studyCopy, ...reviewCopy, ...accountCopy, ...progressCopy, ...celebrationCopy };
export type MessageKey = keyof typeof copy;
type Values = Record<string, string | number>;
const translationIndex = { en: 0, ja: 1, ar: 2 } as const;

export function deviceLanguage(codes: readonly (string | null)[]): SourceLanguage {
  for (const code of codes) {
    const base = code?.split(/[-_]/, 1)[0]?.toLowerCase();
    const language = sourceLanguages.find(supported => supported === base);
    if (language) return language;
  }
  return 'en';
}

export function translate(language: SourceLanguage, key: MessageKey, values?: Values): string {
  const message = language === 'ko' ? key : language === 'zh' ? chineseCopy[key] : copy[key][translationIndex[language]];
  return values ? message.replace(/\{(\w+)\}/g, (placeholder, name: string) => String(values[name] ?? placeholder)) : message;
}

export function translateMilestone(language: SourceLanguage, label: string): string {
  return Object.hasOwn(copy, label) ? translate(language, label as MessageKey) : label;
}
