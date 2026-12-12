import { useEffect, useRef, useState } from 'react';
import { router, useLocalSearchParams } from 'expo-router';
import { completeOAuth } from '../../lib/oauth';
import { useAppLanguage } from '../../lib/app-language';
import { Label, Screen } from '../../components/ui';
export default function Callback() {
  const { t } = useAppLanguage();
  const { code } = useLocalSearchParams<{ code: string }>();
  const started = useRef(false);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    if (!code) return;
    void completeOAuth(code).then(() => router.replace('/')).catch(() => setFailed(true));
  }, [code]);
  return <Screen onBack={failed || !code ? () => router.replace('/') : undefined}><Label>{t(failed || !code ? '로그인을 완료하지 못했어요.' : '로그인 중…')}</Label></Screen>;
}
