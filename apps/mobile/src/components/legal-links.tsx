import { Link } from 'expo-router';
import { openBrowserAsync } from 'expo-web-browser';
import { useState } from 'react';
import { Platform, View } from 'react-native';
import { useAppLanguage } from '../lib/app-language';
import { Label, usePalette } from './ui';

const documents = [
  { title: '서비스 이용약관', path: 'terms' },
  { title: '개인정보 처리방침', path: 'privacy' },
] as const;

export function LegalLinks() {
  const { t, language } = useAppLanguage();
  const base = `https://saymyday-legal.pages.dev${language === 'ko' ? '' : '/' + language}` as const;
  const c = usePalette();
  const [failed, setFailed] = useState(false);

  return <View>
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', columnGap: 12 }}>
      {documents.map(({ title, path }) => {
        const url = `${base}/${path}/` as const;
        return <Link key={title} href={url} target="_blank" rel="noopener noreferrer" accessibilityRole="link"
          style={{ minHeight: 44, maxWidth: '100%', paddingHorizontal: 6, paddingVertical: 13,
            fontSize: 13, lineHeight: 18, color: c.muted, textDecorationLine: 'underline', textAlign: 'center' }}
          onPress={event => {
            if (Platform.OS === 'web') return;
            event.preventDefault();
            setFailed(false);
            void openBrowserAsync(url).catch(() => setFailed(true));
          }}>
          {t(title)}
        </Link>;
      })}
    </View>
    {failed && <Label accessibilityRole="alert" style={{ fontSize: 13, textAlign: 'center', color: c.muted }}>
      {t('연결을 확인하고 다시 눌러 주세요.')}
    </Label>}
  </View>;
}
