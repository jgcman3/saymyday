// Read-only preflight. Never print credential values, even on failure.
import { readFileSync } from 'node:fs';
const read = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8');
const { production, development } = JSON.parse(read('config/environments.json'));
const eas = JSON.parse(read('apps/mobile/eas.json'));
const env = process.env;
function check(condition, label) {
  console.log(condition ? 'PASS' : 'TODO', label);
  if (!condition) process.exitCode = 1;
}
const ref = production.projectRef;
check(/^[a-z]{20}$/.test(ref) && ref !== development.projectRef, '별도의 운영 Supabase 프로젝트');
check(production.applicationId === 'com.saymyday.app' && production.scheme === 'saymyday', '운영 앱 식별자와 URL 스킴');
check(eas.build.production.environment === 'production' && eas.build.production.env.APP_ENV === 'production', 'EAS 운영 빌드 프로필');
const ascId = eas.submit?.production?.ios?.ascAppId;
check(/^\d+$/.test(ascId ?? '') && ascId !== eas.submit.beta.ios.ascAppId, '운영 App Store Connect 앱 ID');
check(!!ref && env.EXPO_PUBLIC_SUPABASE_URL === 'https://' + ref + '.supabase.co', '운영 서버 URL');
check(/^sb_publishable_[A-Za-z0-9_-]+$/.test(env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? ''), '앱용 공개 키 형식');
const url = env.EXPO_PUBLIC_IOS_INSTALL_URL;
check(!!ascId && !!url && /^https:\/\/apps\.apple\.com\//.test(url) && url.split(/[?#]/)[0].replace(/\/$/, '').endsWith('/id' + ascId), '운영 앱 공유 주소');
for (const page of ['terms', 'privacy', 'support', 'delete-account']) {
  const html = read('docs/legal/site/' + page + '/index.html');
  const blanks = new Set(html.match(/\[[^\]]+\]/g) ?? []);
  check(!blanks.size && !html.includes('초안'), page + ' 문서의 초안 표시와 미확정 항목 검사');
  for (const blank of blanks) console.log('    ' + blank);
}
console.log('이 검사는 로컬 설정과 문서만 확인합니다. 서비스 연결, 서명, 실제 기기 검증은 docs/ios-release.md를 확인하세요.');
