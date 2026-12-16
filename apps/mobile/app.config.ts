/// <reference types="node" />
import type { ExpoConfig } from 'expo/config';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { validateEnvironment } = require('../../config/validate-environment.cjs');

function readInstallUrl(value: string | undefined, platform: 'ios' | 'android') {
  if (!value?.trim()) return undefined;
  const url = new URL(value.trim());
  const valid = platform === 'ios'
    ? (url.host === 'apps.apple.com' && /\/id\d+\/?$/.test(url.pathname))
      || (url.host === 'testflight.apple.com' && /^\/join\/[a-z0-9]+\/?$/i.test(url.pathname))
    : url.host === 'play.google.com' && url.pathname === '/store/apps/details' && Boolean(url.searchParams.get('id'));
  if (url.protocol !== 'https:' || url.username || url.password || !valid) throw new Error(`Invalid ${platform} app install URL`);
  return url.href;
}

function readLocalAccount(fileName: string) {
  const accountFile = resolve(__dirname, '../../.local', fileName);
  return existsSync(accountFile) ? JSON.parse(readFileSync(accountFile, 'utf8')) : undefined;
}

export default (): ExpoConfig => {
  const environment = process.env.APP_ENV ?? 'local';
  const url = process.env.EXPO_PUBLIC_SUPABASE_URL ?? 'http://127.0.0.1:56321';
  const googleServicesFile = process.env.GOOGLE_SERVICES_JSON;
  const target = validateEnvironment(environment, url);
  const iosInstallUrl = readInstallUrl(process.env.EXPO_PUBLIC_IOS_INSTALL_URL, 'ios');
  const supabaseKey = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim() ?? '';
  if (environment === 'production') {
    if (!/^sb_publishable_[A-Za-z0-9_-]+$/.test(supabaseKey)) throw new Error('Production requires a Supabase publishable key');
    if (iosInstallUrl && new URL(iosInstallUrl).hostname !== 'apps.apple.com') throw new Error('Production sharing requires an App Store URL');
  }
  const androidInstallUrl = readInstallUrl(process.env.EXPO_PUBLIC_ANDROID_INSTALL_URL, 'android');
  const appIcon = './assets/saymyday-app-icon.png';
  // Disposable local credentials are intentionally exposed only in local app config.
  const localTestAccount = environment === 'local' ? readLocalAccount('test-account.json') : undefined;
  const localSignupTestAccount = environment === 'local' ? readLocalAccount('signup-test-account.json') : undefined;
  return {
    name: environment === 'production' ? 'SayMyDay' : `SayMyDay (${environment})`,
    slug: 'saymyday', version: environment === 'production' ? '1.0' : '0.1.0',
    scheme: target.scheme, orientation: 'portrait', userInterfaceStyle: 'automatic',
    icon: appIcon,
    ios: {
      bundleIdentifier: target.applicationId,
      supportsTablet: true,
      usesAppleSignIn: true,
      infoPlist: { ITSAppUsesNonExemptEncryption: false },
    },
    android: { package: target.applicationId, ...(googleServicesFile ? { googleServicesFile } : {}) },
    plugins: [
      'expo-router', 'expo-status-bar', 'expo-secure-store', 'expo-web-browser', 'expo-asset', 'expo-apple-authentication',
      ['expo-localization', { supportedLocales: ['ko', 'en', 'ja', 'ar', 'zh-Hans'] }],
      'expo-notifications',
      ['expo-widgets', { widgets: [{
        name: 'StudyWidget', displayName: '오늘도 한 문장', description: '지금 연습할 문장을 홈 화면에서 확인해요.',
        ios: { supportedFamilies: ['systemSmall', 'systemMedium'] },
      }] }],
      ['expo-audio', { microphonePermission: '말한 내용을 학습할 문장으로 등록하려면 마이크가 필요합니다.', recordAudioAndroid: true }],
      ['expo-splash-screen', { image: appIcon, imageWidth: 124, backgroundColor: '#F8F7F4', dark: { image: appIcon, backgroundColor: '#171716' } }],
    ],
    experiments: { typedRoutes: true },
    extra: {
      environment, supabaseUrl: url, supabaseKey, scheme: target.scheme,
      iosInstallUrl, androidInstallUrl,
      androidPushConfigured: Boolean(googleServicesFile),
      eas: { projectId: '71d3f1e8-de5f-4330-84a9-9c979eaf307d' },
      ...(localTestAccount ? { localTestAccount } : {}),
      ...(localSignupTestAccount ? { localSignupTestAccount } : {}),
    },
  };
};
