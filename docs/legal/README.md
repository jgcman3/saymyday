# SayMyDay 공개 문서 운영

[공개 사이트](https://saymyday-legal.pages.dev/)는 저장소의 `docs/legal/site`를 그대로 게시한다. 한국어는 루트, 영어·일본어·중국어 간체·아랍어는 각각 `/en/`, `/ja/`, `/zh/`, `/ar/`다. 각 언어에 첫 화면과 `terms/`, `privacy/`, `support/`, `delete-account/`가 있다. 앱의 로그인과 계정 관리에서는 앱 언어로 연다. 개인정보 처리방침의 `#section-2`는 삭제 안내에서 연결한다.

두 문서 시행일은 2026년 12월 16일 한국시간이다. 약관에는 만 19세 이상 가입, 사용량 확인과 소멸, 권리·제한, 탈퇴와 중요한 변경을 담았다. 마켓 지역과 현재 가격·혜택 수치는 각각 스토어와 앱에서 관리한다. 광고·구독 기능은 출시 전 별도로 고지와 동의, 결제 조건과 표시를 점검한다.

## 보유기간 검증 기록

2026년 12월 16일에 운영 DB의 cron.job과 cron.job_run_details에서 아래 두 작업 모두 활성 상태이고 최근 실행이 성공한 것을 확인했다. 정리 시각은 작업 성공을 전제로 한다. 유효기간이 끝나는 시각과 실제 삭제 시각은 다르다.

| 대상 | 처리와 증거 |
| --- | --- |
| 번역 미리보기 | 생성 15분 후 만료. 매시 12분에 만료분 삭제. 202612050001 및 202612140001 마이그레이션 |
| 요청 제한 | 생성 후 1시간 경과분 매시 12분 삭제. 요청 시 더 일찍 지워질 수 있다. 202612050002 및 202612140001 |
| 푸시 | 발송 이력은 등록 7일 경과 후 5분 주기로 정리. 등록 기기는 권한 해제 동기화·세션 삭제·교체·무효 확인 시 해제. 발송 TTL 1,800초. 202612120001 및 practice-reminder.ts |
| 문장·합성 음성 | 삭제 시 카드별 데이터를 지우고 파일은 삭제 대기열에서 처리한다. api/index.ts에서 건별 최대 100개씩 처리하므로 대량 삭제·생성 중 삭제·장애 뒤 잔여 파일을 점검한다. 탈퇴는 저장소 파일을 배치 삭제한 후 인증 계정을 삭제한다. 기기 캐시는 answer-audio.ts를 참고한다. |
| 고객지원 | 처리 완료 후 6개월 이내 삭제는 담당자가 실행할 운영 기준이다. 이메일 자동 삭제가 아니다. 완료일을 기록하고 월별로 만료 전 대화와 첨부, 보낸편지함 및 휴지통을 정리한다. 법정 보존 사유가 있으면 필요한 항목만 별도로 보존한다. |
| DB 백업 | 운영 조직의 Supabase Management API 조회 결과 Pro, `backup.retention_days=7`. 서울(ap-northeast-2) 물리 백업 1건 완료, PITR 꺼짐. [일일 백업](https://supabase.com/docs/guides/platform/backups)은 최근 7일간 복원 가능하며 Storage 파일 자체는 제외한다. 복원 시 삭제 요청 재적용 여부를 확인한다. |
| API·DB 로그 | 운영 조직의 `log.retention_days=7`. [일반 API 및 DB 로그](https://supabase.com/docs/guides/observability/logs)의 서비스상 보관 기간은 7일이다. 개별 물리 매체에서 모든 사본이 사라지는 시각을 의미하지 않는다. |
| 인증 감사 | 운영 Auth 설정 `audit_log_disable_postgres=true`. [인증 감사 로그](https://supabase.com/docs/guides/auth/audit-logs)는 외부 로그에 남고 별도 Postgres 저장은 비활성이다. `auth.audit_log_entries` 0건 확인. 조직 관리자의 Platform Audit Logs 권한과 구분한다. |

운영 조직을 바꾸거나 요금제를 변경하면 프로젝트의 조직 식별자를 대조하고 관리 API의 `GET /v1/organizations/{slug}` 및 `/entitlements`로 위 수치를 재검증한다. 백업은 `supabase backups list`로 상태를 확인하고 인증 설정은 대시보드에서 확인한다. 인증 설정 전체, 키, 사용자 정보는 기록하지 않는다.

## 위탁과 국외 이전 확인

- [Supabase 표준 약관](https://supabase.com/terms)의 직접 계약 법인과 [수탁사](https://supabase.com/legal/customer-resources/subprocessor-list)를 기준으로 기재했다. AWS Marketplace 등 주문 경로가 다르면 계약 주체를 바꾼다. 서울 저장과 [서버 함수 자동 라우팅](https://supabase.com/docs/guides/functions/regional-invocation)을 구분한다.
- [OpenAI DPA](https://openai.com/policies/data-processing-addendum/), [공개 인프라](https://openai.com/policies/sub-processor-list/), [엔드포인트별 보유 정책](https://developers.openai.com/api/docs/guides/your-data)을 사용했다. 일반 API 기준이다. 음성 인식과 채팅·음성 합성·실시간 API의 남용 감시 정책은 다르다. 별도 계약이나 조직별 데이터 공유·리전 설정이 있다면 다시 대조한다.
- [Expo](https://docs.expo.dev/push-notifications/faq/)는 전달까지 본문을 임시 처리한다. [영수증](https://docs.expo.dev/push-notifications/sending-notifications/)과 [APNs 전달 기한](https://developer.apple.com/documentation/usernotifications/viewing-the-status-of-push-notifications-using-metrics-and-apns)은 별도다. iOS 기준이며 Android 활성화 전 FCM을 추가한다.
- 공개 인프라 목록은 개별 전송국의 보증이 아니다. 계약별 처리국·재위탁·보호 조치를 확인하고, [개인정보 보호법 제28조의8](https://www.law.go.kr/lsLinkCommonInfo.do?lsJoLnkSeq=1029332483)의 계약상 필요한 위탁·보관 요건과 국가별 이전 요건 충족 여부를 검토한다. 선택형 AI나 푸시에 별도 국외 이전 동의가 필요하면 전송 전 고지와 별도 동의 절차를 추가한다. 현재의 기능 동의와 OS 권한만으로 충족된다고 간주하지 않는다.

## 국가별 이전 검토와 출시 조건

2026년 12월 16일 기준. 아래는 실제 계약과 운영을 확인하는 점검표다. 공개 문서 번역이나 국가 선택만으로 이전 근거가 성립하지 않는다. 가입·저장, AI, 알림, 이메일 문의, 웹 문서 제공 경로를 나누어 처리 목적, 실제 수신자 및 재위탁, 전송국, 근거와 계약 증빙을 확인한다. 해외 이용자의 한국 서버 전송도 검토 대상이다.

| 적용 지역 | 적용 판단 및 출시 전 확인 |
| --- | --- |
| 한국 | [개인정보 보호법 제28조의8](https://www.law.go.kr/lsLinkCommonInfo.do?lsJoLnkSeq=1029332483). 계약 체결·이행에 필요한 위탁·보관인지 기능별로 판단하고, 공개 방식인 경우 이전 항목, 국가, 시기·방법, 수신자·연락처, 목적·기간, 거부 절차와 불이익을 공개한다. 독립적인 제공이나 선택 기능에 이 근거를 일괄 적용하지 않는다. 별도 동의 경로라면 이전 전 동의 및 변경 절차를 점검한다. |
| 일본 | [개인정보보호위원회 지침](https://www.ppc.go.jp/personalinfo/legal/guidelines_offshore/). 외국 사업자 위탁도 검토한다. 동의 경로는 국가·현지 제도·수신자 조치를 사전에 알리고, 국가 미특정 시 이유와 대체 정보를 안내한다. 동등한 보호 체계 경로는 계약과 재위탁 통제, 정기 점검, 정보 요청 대응과 이행 곤란 시 중단 절차가 필요하다. |
| 미국 | [주법 적용 예시](https://oag.ca.gov/privacy/ccpa)와 [미 법무부 Data Security Program](https://www.justice.gov/nsd/data-security)을 분리한다. 서비스 대상 주, 적용 문턱, 수탁 계약, 판매·공유와 소비자 권리를 확인한다. 제재 대상 국가·대상자 접근, 지정 민감정보 대량 기준과 정부 관련 데이터 해당 여부를 별도로 확인한다. 단순 음성 인식과 개인 식별용 성문 처리를 구분한다. |
| 사우디아라비아 | [PDPL 제29조 및 국외 이전 규정](https://sdaia.gov.sa/en/SDAIA/about/Documents/ImplementingRegulation.pdf). 이전 목적·최소화와 국가 안보 요건을 확인한다. 적정성 근거가 확인되지 않으면 [사우디 표준계약조항](https://sdaia.gov.sa/Documents/StandardContractualClausesForPersonalDataTransferEN.pdf) 등 허용된 보호조치 또는 제한된 예외가 필요하다. 이전 규정 제5·6조에 따른 이전 및 민감정보의 지속적·대규모 이전 등 제8조 해당 시 사전에 위험평가를 문서화한다. 일반 DPA만으로 현지 조항 준수로 판단하지 않는다. |
| UAE | [연방 개인정보 보호법 제22·23조](https://uaelegislation.gov.ae/en/legislations/1972/download). 적용 범위와 별도 법제가 적용되는 지역을 확인한다. 보호 수준 인정 여부, 불충분한 경우 명시적 동의·계약 이행 필요성·요건에 맞는 계약 등 해당 경로를 개별 확인한다. 단순 편의나 OS 권한을 근거로 삼지 않는다. |

## 가입 연령을 낮추기 전

만 19세는 기존 운영 선택이다. 연령 등급은 가입 연령이나 사용자 동의의 대체 수단이 아니다. 현재 별도 나이 확인 버튼과 부모 동의 절차가 없으므로 미성년자까지 확대하기 전에 다음을 검토한다.

- 한국은 [만 14세 미만의 동의 확인](https://www.law.go.kr/LSW/lsLinkCommonInfo.do?chrClsCd=010202&lsJoLnkSeq=1020398521)과 [민법 제4·5조의 미성년자 계약](https://www.law.go.kr/법령/민법/제5조)을 구분한다. 일본은 [당사자의 판단 능력](https://www.ppc.go.jp/all_faq_index/faq1-q1-62/)을 정보와 서비스 성격에 따라 판단한다.
- 미국은 [COPPA](https://www.ftc.gov/business-guidance/resources/complying-coppa-frequently-asked-questions)의 아동 대상 서비스 및 만 13세 미만임을 실제로 아는 경우를 점검한다. 음성이 포함된 녹음은 개인정보가 될 수 있다. 사우디는 [행위능력에 따른 보호자 동의 및 확인 절차](https://dgp.sdaia.gov.sa/wps/wcm/connect/2a9a4744-a2ae-444f-bad2-6dacde843637/The%2Bimpelementing%2Bregulation%2Bof%2Bthe%2Bpersonal%2Bdata%2Bprotection%2Blaw.pdf?MOD=AJPERES)를 검토한다.
- [UAE 아동 디지털 안전법 제7·8조](https://www.uaelegislation.gov.ae/en/legislations/3912/download)는 분류에 따른 연령 확인과 13세 미만 데이터 보호를 별도로 다룬다. 교육 목적이라는 이유만으로 면제된다고 보지 않는다. 성인만 대상으로 해도 플랫폼 분류·시행 규정과 적용 일정을 확인한다.
- [OpenAI 미성년자 지침](https://developers.openai.com/api/docs/guides/safety-checks/under-18-api-guidance)에 따라 18세 미만을 위한 안내·필터·신고·안전 대응을 검토한다. 13세 미만 또는 해당 디지털 동의 연령 미만의 개인정보는 Zero Data Retention 적용 전 전송하지 않는다. 음성 인식 외 번역·평가·합성 경로도 확인한다. 연령을 낮출 때는 친구 프로필 공개, 알림·위젯 문장 노출과 최초 수집 전 연령 확인, 필요한 보호자 동의와 철회도 함께 설계한다.

## 수정 및 게시

다섯 언어의 정적 HTML을 함께 수정하고 시행일과 주요 조건을 대조한다. 운영 환경변수를 불러와 점검 후 게시한다. 점검 스크립트는 문서 구조와 미입력 표시를 확인하며 법적 적합성을 판단하지 않는다.

```sh
node scripts/check-ios-release.mjs
wrangler pages deploy docs/legal/site --project-name saymyday-legal --branch main
```
