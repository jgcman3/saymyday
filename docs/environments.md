# 개발·운영 환경과 보안값 관리

개발과 운영은 별도 Supabase 프로젝트로 분리한다. DB, Auth 사용자, OAuth 설정, Storage, 함수, 서버 비밀값을 공유하지 않는다. 로컬 개발은 세 번째 환경이며 테스트는 127.0.0.1:56321만 허용한다.

| 항목 | 단일 관리 위치 |
| --- | --- |
| 환경별 프로젝트 식별자·앱 ID·딥링크 | `config/environments.json` (비밀값 없음) |
| 외부 AI API 키·모델·음성 설정 | 각 Supabase 프로젝트의 Edge Function Secrets |
| Google·Apple OAuth 자격증명 | 각 Supabase 프로젝트의 Auth Provider 설정. 로그인 서비스가 직접 사용하는 값으로 앱/함수에 복제하지 않음 |
| 앱의 공개 URL·공개 키 | EAS `development` / `production` 환경 |
| 로컬 서버 비밀값 | `supabase/.env.local` (Git 제외) |
| 로컬 앱의 공개값 | `apps/mobile/.env.local` (Git 제외) |

서버의 환경변수 읽기는 `supabase/functions/_shared/config.ts`에 모은다. 서버 키를 앱·EAS 앱 변수·소스코드·로그에 복사하지 않는다. Supabase가 주입하는 서비스 키는 별도로 수동 복제하지 않는다. 공급자가 늘어나면 이 설정 모듈과 각 프로젝트 Secrets에 추가한다. AI 공급자 계정에서도 개발용·운영용 키와 사용량을 분리한다.

프로젝트는 아직 생성하지 않았다. 생성 후 개발/운영의 서로 다른 projectRef를 registry에 입력하고, 같은 URL을 각 EAS 환경에 등록한다. 빌드 시 registry와 URL이 다르거나 두 환경의 projectRef가 같으면 거부한다. 개발 앱과 운영 앱은 다른 bundle ID/package/scheme으로 같은 기기에 설치한다. 운영 서버는 fixture AI를 거부한다.

서버 Secrets 필수 이름: `APP_ENV`, `AI_PROVIDER`, `AI_API_KEY`, `AI_TRANSLATION_MODEL`, `AI_TTS_MODEL`, `AI_TTS_VOICE`. 서버 제공자 어댑터는 현재 OpenAI API 형식의 검증용 연결이며 공급자/모델의 제품 채택을 확정한 것은 아니다. `AI_PROVIDER=fixture`는 `APP_ENV=local`에서만 허용한다.

운영 배포는 자동 실행하지 않는다. 먼저 개발 프로젝트에 migration·함수를 적용하고 통합 테스트 후 동일 Git revision을 운영에 승격한다. CI는 현재 로컬 테스트만 실행한다. 추후 배포 워크플로를 추가할 때 GitHub protected environment에서 승인하고, 각 작업은 명시적 `--project-ref`를 사용한다. Supabase 관리 토큰은 CI 배포 인증용이며 런타임 API 키와 분리한다. 운영 SQL을 로컬/개발로 복사해 테스트하지 않는다.

클라우드 설정 완료 시 확인: 서로 다른 Auth 사용자 풀, provider별 callback URL, 개인 정보 없는 개발 테스트 데이터, 개발 앱의 운영 URL 거부, 운영 fixture 거부, 키 교체 후 함수 재실행, 환경별 비용 알림. 실제 키 값은 문서나 대화에 붙이지 않는다.

카드 생성 음성 인식은 동일한 서버 AI 키를 사용한다. `AI_TRANSCRIPTION_MODEL`은 선택 설정이며 기본값은 `gpt-4o-mini-transcribe`다. 로컬 예시 파일에 명시되어 있고 개발·운영에서는 각 프로젝트 Secrets에서 관리한다. `fixture` 모드는 가짜 음성 인식 결과를 만들지 않고 미설정 상태를 반환한다. 원본 녹음은 서버 DB/Storage에 저장하지 않고 인식 요청에만 전달한다.
