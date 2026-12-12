import { createContext, useCallback, useContext, useMemo, useState, type PropsWithChildren } from 'react';
import { useLocales } from 'expo-localization';
import type { SourceLanguage } from '../../../../packages/contracts';
import { useApp } from './state';
import { deviceLanguage, translate } from './translation';

type AppLanguage = {
  language: SourceLanguage;
  chooseLanguage(language: SourceLanguage): void;
  t(key: Parameters<typeof translate>[1], values?: Parameters<typeof translate>[2]): string;
};

const AppLanguageContext = createContext<AppLanguage | null>(null);

export function AppLanguageProvider({ children }: PropsWithChildren) {
  const { session, profile } = useApp();
  const locales = useLocales();
  const [selection, setSelection] = useState<{ userId: string; language: SourceLanguage }>();
  const userId = session?.user.id;
  const language = profile?.source_language ?? (selection?.userId === userId ? selection?.language : undefined)
    ?? deviceLanguage(locales.map(locale => locale.languageCode));
  const chooseLanguage = useCallback((next: SourceLanguage) => {
    if (userId) setSelection({ userId, language: next });
  }, [userId]);
  const value = useMemo<AppLanguage>(() => ({ language, chooseLanguage,
    t: (key, values) => translate(language, key, values),
  }), [language, chooseLanguage]);
  return <AppLanguageContext.Provider value={value}>{children}</AppLanguageContext.Provider>;
}

export function useAppLanguage() {
  const context = useContext(AppLanguageContext);
  if (!context) throw new Error('Missing AppLanguageProvider');
  return context;
}
