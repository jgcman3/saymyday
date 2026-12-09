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
    plugins: [
      'expo-router', 'expo-secure-store', 'expo-web-browser',
      ['expo-audio', { microphonePermission: '말한 내용을 학습할 문장으로 등록하려면 마이크가 필요합니다.', recordAudioAndroid: true }],
      ['expo-splash-screen', { image: './assets/saymyday-mark.png', imageWidth: 124, backgroundColor: '#F8F7F4', dark: { image: './assets/saymyday-mark.png', backgroundColor: '#171716' } }],
    ],
    experiments: { typedRoutes: true },
    extra: { environment, supabaseUrl: url, supabaseKey: process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? '', scheme: target.scheme, ...(localTestAccount ? { localTestAccount } : {}) },
  };
};
