# 개발·운영 환경과 보안값 관리

개발과 운영은 별도 Supabase 프로젝트로 분리한다. DB, Auth 사용자, OAuth 설정, Storage, 함수, 서버 비밀값을 공유하지 않는다. 로컬 개발은 세 번째 환경이며 테스트는 127.0.0.1:56321만 허용한다.

| 항목 | 단일 관리 위치 |
| --- | --- |
| 환경별 프로젝트 식별자·앱 ID·딥링크 | `config/environments.json` (비밀값 없음) |
| 외부 AI API 키·모델·음성 설정 | 각 Supabase 프로젝트의 Edge Function Secrets |
| Google OAuth 자격증명과 Apple 앱 식별자 | 각 Supabase 프로젝트의 Auth Provider 설정. 로그인 서비스가 직접 사용하는 값으로 앱/함수에 복제하지 않음 |
| 앱의 공개 URL·공개 키 | EAS `development` / `production` 환경 |
| 로컬 서버 비밀값 | `supabase/.env.local` (Git 제외) |
| 로컬 앱의 공개값 | `apps/mobile/.env.local` (Git 제외) |

서버의 환경변수 읽기는 `supabase/functions/_shared/config.ts`에 모은다. 서버 키를 앱·EAS 앱 변수·소스코드·로그에 복사하지 않는다. Supabase가 주입하는 서비스 키는 별도로 수동 복제하지 않는다. 공급자가 늘어나면 이 설정 모듈과 각 프로젝트 Secrets에 추가한다. AI 공급자 계정에서도 개발용·운영용 키와 사용량을 분리한다.

개발과 운영 프로젝트의 projectRef는 `config/environments.json`에 각각 등록했다. 각 프로젝트의 URL과 공개 키는 해당 EAS 환경에 설정한다. 빌드 시 registry와 URL이 다르거나 두 환경의 projectRef가 같으면 거부한다. 개발 앱과 운영 앱은 다른 bundle ID/package/scheme으로 같은 기기에 설치한다. 운영 서버는 fixture AI를 거부한다.

마이의 **앱 공유하기**에는 해당 EAS 환경의 `EXPO_PUBLIC_IOS_INSTALL_URL` 또는 `EXPO_PUBLIC_ANDROID_INSTALL_URL`을 사용한다. iOS 베타에는 TestFlight 공개 초대 주소, 정식 버전에는 App Store 주소를 설정한다. Android에는 Google Play 앱 주소를 설정한다. 해당 주소가 있는 기기에서 공유 메뉴가 표시된다.

## 로컬 Google 로그인

1. Google Auth Platform의 **Clients**에서 웹 애플리케이션 유형의 로컬 개발용 OAuth 클라이언트를 만든다. **Authorized redirect URIs**에 `http://127.0.0.1:56321/auth/v1/callback`을 추가한다. 프로젝트가 테스트 모드라면 로그인에 사용할 Google 계정을 **Audience → Test users**에 추가한다. [Google OAuth 설정](https://supabase.com/docs/guides/auth/social-sign-in/auth-google)
2. `supabase/.env.local`에 아래 세 값을 추가한다. Client Secret은 서버 설정 파일에만 둔다.

   ```dotenv
   SUPABASE_AUTH_EXTERNAL_GOOGLE_ENABLED=true
   SUPABASE_AUTH_EXTERNAL_GOOGLE_CLIENT_ID=웹_클라이언트_ID
   SUPABASE_AUTH_EXTERNAL_GOOGLE_SECRET=웹_클라이언트_보안_비밀번호
   ```

3. `npx supabase stop`으로 로컬 서비스를 멈추고 `npm run db:start`로 다시 시작한다. 이어서 `npm run functions:serve`와 `npm run web`을 실행한다. Mac 브라우저에서 `http://localhost:8081`을 열고 **Google로 계속하기**를 선택한다. 로컬 DB와 기존 문장은 재시작 후에도 유지된다.

Google이 돌아오는 주소는 Supabase의 `56321/auth/v1/callback`이고, 최종 로그인 완료 화면은 Expo 웹의 `8081/auth/callback`이다. 위 루프백 Google 콜백은 Mac 브라우저와 iOS 시뮬레이터에서 사용할 수 있다. 실제 iPhone에서는 개발 빌드와 개발 Supabase를 사용하거나, Google에 등록된 HTTPS Auth 콜백을 로컬 Supabase에 연결하고 `SUPABASE_AUTH_EXTERNAL_GOOGLE_REDIRECT_URI`로 설정한다. Expo Go에서는 앱 전용 OAuth URL 스킴을 사용할 수 없다. [Expo 인증 안내](https://docs.expo.dev/guides/authentication/)

Expo Go에서 화면과 학습 기능을 확인할 때는 Mac과 iPhone을 같은 Wi-Fi에 연결한 뒤 `npm exec --workspace @saymyday/mobile -- expo start --go --lan`으로 열고 **테스트 계정으로 시작**을 누른다. 앱은 Expo 서버의 사설 IP 주소로 로컬 Supabase에 연결하므로 브라우저용 `.env.local`의 `127.0.0.1` 주소를 바꿀 필요가 없다.

## iPhone TestFlight 베타 설정

EAS `beta` 프로필은 개발 Supabase를 사용하는 스토어 서명 빌드를 만든다. 개발 프로젝트 하나로 베타를 준비할 수 있고, iOS 번들 ID는 `com.saymyday.app.dev`다. [Expo TestFlight 안내](https://docs.expo.dev/submit/testflight/)

| 입력 위치 | 값 |
| --- | --- |
| Supabase Auth의 Redirect URLs | `saymyday-dev://auth/callback` |
| Google의 승인된 리디렉션 URI | `https://<project-ref>.supabase.co/auth/v1/callback` |
| Supabase Apple의 Client IDs | `com.saymyday.app.dev` |

1. Supabase에서 개발 프로젝트를 만들고 대시보드의 Project URL과 Publishable key를 확인한다. Auth의 URL 설정에 앱 리디렉션 주소를 추가한다. [Supabase 리디렉션 설정](https://supabase.com/docs/guides/auth/redirect-urls)
2. Google Auth Platform에서 웹 애플리케이션 OAuth 클라이언트를 만든다. 위 승인된 리디렉션 URI를 추가하고 Google Client ID와 Client Secret을 Supabase의 Google 로그인 설정에 입력한다. 테스트 모드에서는 필요한 테스트 계정을 추가한다. [Supabase Google 로그인 설정](https://supabase.com/docs/guides/auth/social-sign-in/auth-google)
3. 아래 [Apple 로그인](#apple-로그인) 절차로 개발용 Apple 공급자를 켠다. TestFlight 업로드에는 같은 번들 ID의 [App Store Connect 앱 레코드](https://developer.apple.com/help/app-store-connect/create-an-app-record/add-a-new-app/)를 사용한다.

개발 Project URL과 Publishable key를 EAS `development` 환경에 연결한 뒤, 개발 Supabase에 마이그레이션과 Edge Function을 적용한다. 음성 등록·평가와 정답 듣기 검증에는 개발 프로젝트의 Edge Function Secrets에 AI 설정을 등록한다. Google OAuth 비밀값은 제공자 대시보드와 개발자의 비밀값 저장소에서 관리한다.

로컬 테스트 설정이 있는 작업 사본에서 베타를 빌드할 때는 앱 설정을 평가하기 전에 EAS 개발 환경 변수를 불러온다. 첫 빌드에서 iOS 배포 서명 정보가 필요하면 Apple Developer 계정으로 로그인하고 배포 인증서와 프로비저닝 프로파일을 연결한다.

```sh
cd apps/mobile
npx --yes eas-cli@latest env:exec development 'APP_ENV=development npx --yes eas-cli@latest build --platform ios --profile beta'
```

서버 Secrets에는 `APP_ENV`, `AI_PROVIDER`, `AI_API_KEY`, `AI_TRANSLATION_MODEL`, `AI_SPEECH_MODEL`, `AI_TRANSCRIPTION_MODEL`, `AI_TTS_MODEL`, `AI_TTS_VOICE`를 설정한다. `AI_PROVIDER=fixture`는 `APP_ENV=local`에서만 허용한다.

운영 배포는 자동 실행하지 않는다. 먼저 개발 프로젝트에 migration·함수를 적용하고 통합 테스트 후 동일 Git revision을 운영에 승격한다. CI는 현재 로컬 테스트만 실행한다. 추후 배포 워크플로를 추가할 때 GitHub protected environment에서 승인하고, 각 작업은 명시적 `--project-ref`를 사용한다. Supabase 관리 토큰은 CI 배포 인증용이며 런타임 API 키와 분리한다. 운영 SQL을 로컬/개발로 복사해 테스트하지 않는다.

클라우드 설정 완료 시 확인: 서로 다른 Auth 사용자 풀, provider별 callback URL, 개인 정보 없는 개발 테스트 데이터, 개발 앱의 운영 URL 거부, 운영 fixture 거부, 키 교체 후 함수 재실행, 환경별 비용 알림. 실제 키 값은 문서나 대화에 붙이지 않는다.

음성 인식에는 `gpt-transcribe`, 번역과 말하기 판정에는 `gpt-6-luna`, 정답 듣기에는 `gpt-realtime-2.1-mini`를 사용한다. 로컬은 `supabase/.env.local`을 읽고 개발·운영은 각 Supabase 프로젝트의 Edge Function Secrets를 읽는다. 원본 녹음은 인식 요청에만 전달하며 새로 합성한 정답 음성은 비공개 Storage에 WAV로 저장한다. Realtime으로 전환할 때는 WAV 사용을 허용하는 `202612160001_realtime_answer_audio.sql`을 서버 함수와 함께 배포한다.

## Apple 로그인

iOS에서 Apple 공식 버튼을 누르면 시스템 인증 창이 열린다. 앱은 요청마다 일회용 값(nonce)을 생성하고 SHA-256 해시를 Apple에 전달한다. Supabase는 `signInWithIdToken`에서 원래 값과 Apple ID 토큰을 검증한다. 가입과 재로그인에는 기존 Supabase 세션 처리를 사용한다. Google은 기존 웹 OAuth와 PKCE를 유지한다.

| 설정 | 개발·TestFlight beta | 운영 |
| --- | --- | --- |
| Apple App ID의 Bundle ID 및 Supabase Apple Client IDs | `com.saymyday.app.dev` | `com.saymyday.app` |
| Apple 공급자 | 켬 | 켬 |
| Secret Key (for OAuth) | 비워 둠 | 비워 둠 |
| Skip nonce checks | 끔 | 끔 |

1. [Apple Developer → Identifiers](https://developer.apple.com/account/resources/identifiers/list)에서 해당 앱의 Sign in with Apple 기능을 켜고, 이 권한이 포함된 프로비저닝 프로파일로 빌드한다. 위젯의 번들 ID는 등록하지 않는다.
2. 각 Supabase 프로젝트의 Authentication → Sign In / Providers → Apple에서 위 값을 저장한다. [Supabase Apple 로그인](https://supabase.com/docs/guides/auth/social-sign-in/auth-apple)에서 설명하는 네이티브 전용 인증에는 웹용 Services ID, Return URL, OAuth 시크릿 발급 및 갱신이 필요 없다.
3. 운영 빌드 전 `config/environments.json`의 `production.projectRef`와 EAS production의 URL, 공개 키가 같은 운영 프로젝트를 가리키는지 확인한다.
4. [Expo Apple 인증](https://docs.expo.dev/versions/v58.0.0/sdk/apple-authentication/) 모듈을 포함한 새 iOS 빌드를 설치한다. Expo Go에서는 앱 전용 번들 ID를 사용할 수 없어 테스트 계정 흐름을 유지한다. 실제 iPhone에서 취소, 이메일 가리기, 첫 로그인과 닉네임 등록, 로그아웃 후 재로그인, 앱 재실행 후 세션 유지를 확인한다.

### Apple 로그인 계정의 탈퇴

최종 삭제를 확인하면 Apple 계정에 한해 iOS에서 일회용 인증 코드를 새로 받는다. 인증 창을 취소하면 탈퇴를 중단한다. API는 서버의 번들 ID로 코드와 토큰을 교환하고 서명, 발급자, 대상, 만료와 연결된 Apple 사용자를 확인한다. 다른 Apple 계정이면 삭제를 중단한다. 인증 코드와 토큰을 DB에 보관하지 않는다. [Apple 토큰 취소 지침](https://developer.apple.com/documentation/technotes/tn3194-handling-account-deletions-and-revoking-tokens-for-sign-in-with-apple)에 따라 토큰을 얻지 못하면 자체 계정을 삭제하고 기기에서 연결을 해제하는 방법을 안내한다.

운영 Supabase Edge Functions의 Secrets에 `APPLE_SIGN_IN_TEAM_ID`, `APPLE_SIGN_IN_KEY_ID`, `APPLE_SIGN_IN_PRIVATE_KEY_B64`를 설정한다. 마지막 값은 해당 기본 App ID 전용 Sign in with Apple 키 파일 전체를 Base64로 인코딩한 값이다. 클라이언트 환경변수, 저장소 및 로그에 남기지 않는다. 개발에서 자동 해제까지 테스트하려면 개발 App ID의 별도 키를 쓴다.

## 학습 알림

`202612120001_study_reminders.sql`은 가입 때 저장한 시간대를 기준으로 오전 9시, 오후 2시, 오후 6시 30분에 복습과 등록 기록을 확인하는 Supabase Cron 작업을 등록한다. 알림을 허용한 기기만 Expo 푸시 서비스에 등록한다.

iOS에서는 EAS Credentials의 앱 번들 ID에 APNs 푸시 키를 연결한다. Android 빌드에는 해당 패키지의 Firebase `google-services.json` 경로를 EAS 파일 변수 `GOOGLE_SERVICES_JSON`으로 지정하고, EAS Credentials에서 FCM V1 자격증명을 연결한다. [Expo 푸시 설정](https://docs.expo.dev/push-notifications/push-notifications-setup/)
