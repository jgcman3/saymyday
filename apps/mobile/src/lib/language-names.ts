import type { SourceLanguage } from '../../../../packages/contracts';

export const languageNames = { ko: '한국어', en: '영어', ja: '일본어', ar: '아랍어', zh: '중국어' } as const satisfies Record<SourceLanguage, string>;
