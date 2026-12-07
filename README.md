# SayMyDay

늘 쓰는 말부터, 새로운 언어로.

Your everyday words. In a new language.

매일 하는 말을 배우고 싶은 언어로 바꾸고, 반복해서 연습하세요. 익숙한 표현부터 내 말로 만들어 갑니다.

React Native · Expo SDK 58 · TypeScript 앱과 Supabase Auth/PostgreSQL/Storage/Edge Functions(Deno)를 사용하는 첫 개발 단위다. Node.js는 개발 도구에만 사용한다.

## 현재 구현

- Google OAuth와 iOS Apple OAuth 연결, PKCE, SecureStore 세션과 자동 갱신.
- 언어·시간대 최초 설정, 원문 입력 → 서버 번역 확인 → 확정 저장.
- 가입 30장, 모두 소진한 다음날부터 일 10장, 원자적 한도 차감과 재전송 멱등성.
- 겹친 카드, 앞/뒷면, 직접 성공·실패, 첫 시도 및 기억 판정 공유 함수.
- 미학습·학습 중·기억한 문장 그룹, 별도 복습 필요 표시, 그룹별 연습과 실패 카드 재노출. 홈은 밀린/오늘 복습 → 미학습 → 자유 복습 순으로 안내한다.
- 개별·전체 영구 삭제, 생성 한도 불반환, 삭제 후 과거 일별 성과·연속 학습·목표 클리어 보존. 목표 지도와 연습 종료 요약.
- 첫 듣기 때만 TTS 호출, 비공개 파일 저장과 이후 재사용, 동시 생성 lease.
- 개발/운영 빌드 구분, 환경 URL 검증, 비밀값 중앙 접근, RLS와 DB 테스트.

실제 소셜 로그인·AI 품질·iOS/Android 빌드의 검증은 외부 프로젝트/자격증명과 기기 연결 후 수행해야 한다. 이 저장소는 출시 완료본이 아니다. 한국어 UI 우선 구현이며 나머지 UI 언어/RTL, 음성 입력, 오프라인 SQLite·동기화·음성 기기 캐시, 알림, 언어 전환은 후속 구현 범위다. 서버 번역은 모호하거나 긴 표현에 재입력을 요청하며 자동 문장 분할은 후속 작업이다. 결제·광고·AI 말하기 평가는 초기 출시에서 제외한다.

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

소셜 로그인 설정 전 직접 체험하려면 `node scripts/create-local-account.mjs` 실행 후 Expo를 재시작한다. 로컬 로그인 화면의 **테스트 계정으로 시작**을 누르면 실제 로컬 Supabase 인증 세션으로 가입 설정과 카드 저장을 테스트할 수 있다. 한국어→영어를 선택하고 `커피 한 잔 주세요.`를 입력한다. 계정과 학습 기록은 로컬 DB에 유지된다. 무작위 계정 정보는 Git 제외 `.local/test-account.json`에 저장하며 로컬 앱 설정에만 노출한다. 공개 배포나 실제 개인정보 입력에 사용하지 않는다. 개발·운영 환경에서는 버튼과 계정 정보가 제외된다. DB 초기화 후에는 해당 계정 파일을 삭제하고 생성 명령을 다시 실행한다.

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

가입 설정은 내 언어 선택 → 학습 언어 선택의 두 화면으로 진행한다. 내 언어를 누르면 다음 화면으로 이동하며, 학습 언어를 누르면 바로 저장하고 홈으로 이동한다. 다음·시작 버튼은 두지 않고 이전 버튼만 제공한다. 처음부터 다시 체험하려면 로그아웃 후 `node scripts/create-local-account.mjs --new`로 새 테스트 계정을 만들고 `npm run web --workspace @sayyourway/mobile -- --clear`로 다시 실행한다. 이전 테스트 계정과 데이터는 삭제하지 않는다.

카드 삭제는 원문에 연결된 모든 언어와 평가 상세를 삭제한다. 일별 성과·언어별 최고 기억 수는 원문 없는 집계로 유지한다. 음성 삭제 실패는 `audio_cleanup`에 남기고 해당 계정의 이후 API 요청에서 재시도한다. 진행 중 생성 건은 지연 정리하며, 사용자가 돌아오지 않는 경우도 처리할 운영 정기 정리 작업은 배포 전에 연결해야 한다. 기존 발급 음성 URL은 최대 120초 유효할 수 있다.

카드 생성은 마이크를 누르는 동안 최대 30초 녹음 → 손을 떼면 원문 인식 → 원문 확인/직접 수정 → 번역 확인 → 저장 순서다. 음성 인식 모델은 서버의 `AI_TRANSCRIPTION_MODEL`로 관리한다(기본 `gpt-4o-mini-transcribe`). 로컬 fixture는 실제 인식을 하지 않으며 미설정 안내를 표시한다. iOS/Android 마이크 권한 설정이 추가됐으므로 기존 개발 빌드는 다시 빌드해야 한다. 브라우저 녹음은 localhost 또는 HTTPS에서 지원된다.
