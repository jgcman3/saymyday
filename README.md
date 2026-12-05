# SayYourWay

Your phrases. Your path to fluency.

React Native · Expo SDK 58 · TypeScript 앱과 Supabase Auth/PostgreSQL/Storage/Edge Functions(Deno)를 사용하는 첫 개발 단위다. Node.js는 개발 도구에만 사용한다.

## 현재 구현

- Google OAuth와 iOS Apple OAuth 연결, PKCE, SecureStore 세션과 자동 갱신.
- 언어·시간대 최초 설정, 원문 입력 → 서버 번역 확인 → 확정 저장.
- 가입 30장, 모두 소진한 다음날부터 일 10장, 원자적 한도 차감과 재전송 멱등성.
- 겹친 카드, 앞/뒷면, 직접 성공·실패, 자동 다음 카드, 첫 시도 및 기억 판정 공유 함수.
- 첫 듣기 때만 TTS 호출, 비공개 파일 저장과 이후 재사용, 동시 생성 lease.
- 개발/운영 빌드 구분, 환경 URL 검증, 비밀값 중앙 접근, RLS와 DB 테스트.

실제 소셜 로그인·AI 품질·iOS/Android 빌드의 검증은 외부 프로젝트/자격증명과 기기 연결 후 수행해야 한다. 이 저장소는 출시 완료본이 아니다. 한국어 UI 우선 구현이며 나머지 UI 언어/RTL, 음성 입력, 오프라인 SQLite·동기화·음성 기기 캐시, 삭제, 알림·목표 지도, 복습 큐와 언어 전환은 후속 구현 범위다. 서버 번역은 모호하거나 긴 표현에 재입력을 요청하며 자동 문장 분할은 후속 작업이다. 결제·광고·AI 말하기 평가는 초기 출시에서 제외한다.

## 로컬 실행

Node 22+, npm, Docker Desktop을 사용한다.

```sh
npm ci
npm run db:start
node scripts/setup-local.mjs
npm run functions:serve
# 별도 터미널
npm run dev
```

브라우저 확인은 `npm run web`, 네이티브 검증은 Development Build를 사용한다. 최초 설정은 키를 출력하지 않고 Git 제외 파일을 만든다. 로컬 포트는 API 56321, DB 56322, Studio 56323이다. 기기에서는 `.env.local`의 URL을 Mac의 LAN 주소로 바꾸되 개발 서버만 지정한다.

OAuth는 Supabase Auth에 각 제공자 자격증명을 등록해야 한다. 로컬 redirect allowlist: `sayyourway-local://auth/callback`, `http://localhost:8081/auth/callback`. 미설정 상태에서 로그인 성공을 가장하는 게스트 기능은 없다. 통합 테스트는 독립된 로컬 테스트 계정을 만들고 종료 시 삭제한다.

기본 로컬 AI는 명시적인 fixture다. 원문 `커피 한 잔 주세요.`, 한국어→영어 한 가지 예시만 지원하고, TTS는 준비되지 않았다고 반환한다. 실제 API는 `supabase/.env.local`에 키/모델/음성을 설정하고 `AI_PROVIDER=openai`로 바꾼 후 서버를 다시 시작한다. 모델은 품질 검수 후 확정한다. 실제 API 호출에는 비용이 발생한다.

```sh
npm test
npm run typecheck
npm run lint
npm run test:db
npm run test:integration  # functions:serve를 먼저 실행
```

## 환경과 배포

[검증 기록과 남은 작업](docs/verification.md)에서 실제로 확인한 범위를 확인한다.

[개발·운영 환경 및 보안값 관리](docs/environments.md)를 따른다. 실제 클라우드 자원 생성이나 운영 배포는 아직 하지 않았다. `config/environments.json`에 프로젝트 참조가 비어 있으면 클라우드 빌드는 실패하도록 설계했다. 초기 앱 ID는 등록 전에 소유권을 확인할 개발용 제안값이다.

## 기준 기획

- [기획 요약](https://chatgpt.com/space/page_96a3f07e62d081918f36909d9e88504c)
- [상세 정책](https://chatgpt.com/space/page_ced3f77f9c0c8191bc39749605711a72)
- [개발 설계](https://chatgpt.com/space/page_6d5610c56b748191856856bcf8ff2acb)

최소 흐름의 온라인 평가 RPC는 서버 수신 시각을 사용한다. 오프라인 이벤트 시각 보정/삭제 동기화 계약이 완료되기 전에는 이 RPC를 오프라인 전송에 사용하지 않는다. 학습 내역 전량 조회는 초기 검증용이며 출시 전에 증분 동기화와 집계로 교체한다. 만료된 번역 확인 데이터는 요청 시 정리하며, 운영 전 주기적 정리 작업을 추가한다.
