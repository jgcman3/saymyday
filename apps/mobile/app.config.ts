/// <reference types="node" />
import type { ExpoConfig } from 'expo/config';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { validateEnvironment } = require('../../config/validate-environment.cjs');
export default (): ExpoConfig => {
  const environment = process.env.APP_ENV ?? 'local';
  const url = process.env.EXPO_PUBLIC_SUPABASE_URL ?? 'http://127.0.0.1:56321';
  const target = validateEnvironment(environment, url);
  const accountFile = resolve(__dirname, '../../.local/test-account.json');
  // Disposable local credentials are intentionally exposed only in local app config.
  const localTestAccount = environment === 'local' && existsSync(accountFile)
    ? JSON.parse(readFileSync(accountFile, 'utf8')) : undefined;
  return {
    name: environment === 'production' ? 'SayMyDay' : `SayMyDay (${environment})`,
    slug: 'sayyourway', version: '0.1.0', scheme: target.scheme, orientation: 'portrait', userInterfaceStyle: 'automatic',
    ios: { bundleIdentifier: target.applicationId, supportsTablet: true },
    android: { package: target.applicationId },
    plugins: ['expo-router', 'expo-secure-store', 'expo-web-browser', ['expo-audio', { microphonePermission: '말한 표현을 학습 카드로 만들기 위해 마이크를 사용합니다.', recordAudioAndroid: true }]],
    experiments: { typedRoutes: true },
    extra: { environment, supabaseUrl: url, supabaseKey: process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? '', scheme: target.scheme, ...(localTestAccount ? { localTestAccount } : {}) },
  };
};
