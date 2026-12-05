import { useEffect, useRef, useState } from 'react';
import { router, useLocalSearchParams } from 'expo-router';
import { completeOAuth } from '../../lib/oauth';
import { Button, Label, Screen } from '../../components/ui';
export default function Callback() {
  const { code } = useLocalSearchParams<{ code: string }>();
  const started = useRef(false);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    if (!code) return;
    void completeOAuth(code).then(() => router.replace('/')).catch(() => setFailed(true));
  }, [code]);
  return <Screen><Label>{failed || !code ? '로그인을 완료하지 못했어요.' : '로그인 중…'}</Label>{(failed || !code) && <Button title="돌아가기" onPress={() => router.replace('/')} />}</Screen>;
}
