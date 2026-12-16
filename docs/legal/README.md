# SayMyDay 공개 문서 초안

이용약관, 개인정보 처리방침, 고객지원, 계정 삭제 요청을 Cloudflare Pages에 올릴 정적 사이트의 한국어 초안입니다. 첫 출시 예정 국가는 대한민국, 일본, 미국, 사우디아라비아, 아랍에미리트(UAE)이며, 두 문서의 시행 목표일은 **2027년 1월 1일(한국시간)**입니다. 검토하는 동안에는 `site` 디렉터리를 로컬에서 서빙해 내용을 확인할 수 있습니다.

```sh
python3 -m http.server 8787 --directory docs/legal/site
```

| 경로 | 용도 |
| --- | --- |
| `/terms/` | 앱의 서비스 이용약관 |
| `/privacy/` | 양쪽 스토어와 앱에서 열 개인정보 처리방침 |
| `/support/` | App Store의 지원 주소와 고객 문의 |
| `/delete-account/` | Play Console의 앱 외부 계정 삭제 요청 주소 |

## Cloudflare Pages 프로젝트

운영용 `saymyday-legal` 프로젝트를 만들었습니다. 운영 브랜치는 `main`이고 첫 배포 후 주소는 `https://saymyday-legal.pages.dev/`입니다.

출시 전에 확인할 항목을 반영한 뒤 저장소 루트에서 다음 명령으로 운영 버전을 배포합니다.

```sh
wrangler pages deploy docs/legal/site --project-name saymyday-legal --branch main
```

## 출시 전에 확인할 내용

- 실제 출시 일정에 맞춰 시행일을 확정합니다. 운영자는 정경철, 상호는 SayMyDay, 고객지원과 개인정보 문의는 jgcman3@gmail.com으로 작성했습니다. 첫 출시 5개국의 공통 가입 기준은 만 19세 이상입니다.
- 운영 Supabase의 DB·파일 저장 리전은 대한민국 서울 `ap-northeast-2`로 선택했습니다. 실제 프로젝트의 서버 함수 처리 위치, 계약 법인과 연락처를 확인합니다. OpenAI는 공용 API 주소를 사용하고 Expo의 공식 목록에는 Apple과 Google의 푸시 처리 위치가 미국으로 나옵니다. 운영 계약과 설정을 확인해 국외 이전 국가·근거, 업체별 보유기간, AI 동의 철회 경로와 공개 사이트의 접속 정보 처리 내용을 반영합니다. [Supabase 리전](https://supabase.com/docs/guides/platform/regions) · [OpenAI 데이터 리전](https://developers.openai.com/api/docs/guides/data-residency) · [Expo 하위 처리업체 목록](https://expo.dev/privacy/subprocessors)
- 운영 DB 일일 백업과 일반 API·DB 로그는 각각 7일, 일반 문의 기록은 처리 완료 후 6개월로 운영할 계획입니다. 운영 요금제와 문의 정리 절차에 반영합니다. 번역 후보는 15분 동안 사용할 수 있고, 만료된 후보와 생성 후 1시간이 지난 요청 제한 기록은 매시간 정리하도록 마이그레이션을 준비했습니다.
- 5개국 공통 약관과 개인정보 처리방침의 공개 언어는 한국어·일본어·영어·아랍어로 잡습니다. 만 19세 이상 가입 기준은 이용약관에 명시합니다. 출시 전에 국가별 연령 확인 요건과 스토어의 대상 연령 및 콘텐츠 등급을 확인합니다.
- 앱과 이메일의 계정 삭제 경로에서 본인 확인, 관련 데이터 삭제, 결과 안내가 이루어지는지 확인합니다.
- 운영 정보와 시행일을 반영한 뒤 각 문서의 초안 표시를 제거합니다. Cloudflare Pages에서 `site`를 정적 파일 디렉터리로 배포하고 앱과 스토어에는 실제 공개 주소를 입력합니다. [Cloudflare Pages 직접 업로드](https://developers.cloudflare.com/pages/get-started/direct-upload/) · [Google Play 계정 삭제 요구사항](https://support.google.com/googleplay/android-developer/answer/13327111)
- 광고·구독은 해당 기능을 도입할 때 적용될 조항으로 작성했습니다. 도입 전에 이용자에게 표시할 실제 가격과 하루 등록 한도, 광고 SDK와 결제 확인 과정의 개인정보 처리 범위, 해지·환불·추적 설정 및 관련 스토어 표시를 확정합니다.
