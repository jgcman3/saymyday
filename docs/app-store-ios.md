# SayMyDay iOS 스토어 등록 초안

## 한국어 메타데이터

| 항목 | 입력안 |
| --- | --- |
| 이름 | SayMyDay |
| 부제 | 오늘 내가 한 말로 외국어 연습 |
| 기본 카테고리 | 교육 |
| 키워드 | 영어회화,일본어,중국어,한국어,스피킹,말하기,복습,일상표현,쉐도잉,단어장 |
| 지원 URL | https://saymyday-legal.pages.dev/support/ |
| 개인정보 처리방침 URL | https://saymyday-legal.pages.dev/privacy/ |
| 프로모션 문구 | “나 먼저 가서 자리 잡을게.” 오늘 친구에게 한 말, 영어로도 바로 나올까요? 내가 자주 하는 말부터 한 문장씩 연습해 보세요. |

### 앱 설명

“회의가 조금 길어져서 늦을 것 같아.”

오늘 내가 했던 말이라면 내일도 쓸 일이 있겠죠. SayMyDay에 그 말을 남겨 두고, 다음에 비슷한 순간이 오면 배우는 언어로 말해 보세요.

**내가 쓰는 말로 시작해요**

평소처럼 말하거나 글로 적어 보세요. 내 말투에 가까운 표현을 골라 저장하고, 원하는 대로 다듬을 수 있어요. 무엇을 남길지 떠오르지 않으면 오늘의 표현에서 골라도 좋아요.

**먼저 말해 보고, 귀로 확인해요**

원문만 보고 직접 말해 보세요. 내 답이 어떻게 들렸는지 확인하고, 저장한 표현을 소리로 들어 보세요.

**잊을 만할 때 다시 만나요**

익숙해진 정도에 따라 복습할 문장이 다시 찾아와요. 홈 화면에 위젯을 두면 앱을 열기 전에도 지금 연습할 문장이 보여요.

학습 언어는 영어, 일본어, 중국어, 한국어 중 내 언어와 다른 언어를 선택할 수 있어요. 음성 인식, 번역, 말하기 평가와 정답 듣기는 OpenAI 전송 동의와 인터넷 연결이 필요해요. AI 결과에 오류가 있을 수 있어요.

## 심사 메모 초안

운영 빌드에서 확인한 뒤 심사 연락처와 접근 절차를 App Store Connect의 전용 입력란에 추가한다. 심사용 계정 암호는 저장소에 남기지 않는다. 아래 영어 메모는 동의 화면이 포함된 빌드부터 사용한다.

> Sign in with Apple or Google. Choose your primary language and a different language to practice. The invitation code is optional. On the first sentence screen, you can choose a daily expression and save it without AI processing. To try a personal phrase, tap the microphone or enter text. The app asks for permission before sending recordings or text to OpenAI through our server. The microphone is used for dictation and speaking practice. You can withdraw permission under Profile → Account → Withdraw OpenAI permission. Saved cards remain available for manual review. To delete your account, open Profile → Account → Delete account and confirm. Notifications and the Home Screen widget are optional.

## 스크린샷 촬영 순서

1. 오늘의 문장에 “나 먼저 가서 자리 잡을게.”를 띄우고 전체 홈을 보여준다.
2. 추가 탭에서 같은 문장의 번역 후보를 보여준다.
3. 연습 카드에서 실제 음성 인식 결과와 정답을 각각 보여준다.
4. 내 문장에서 복습 간격별 목록을 보여준다.
5. 위젯을 추가한 홈 화면과 같은 순번의 앱 문장을 비교한다.

광고·구독이 없는 첫 버전을 기준으로 작성했다. 테스트 계정으로 iPhone과 iPad에서 촬영하고 개인 이메일, 실제 친구 이름, 테스트용 UI는 제외한다. 아랍어 UI와 각 스토어의 지원 언어는 별도로 확인한다.

## 개인정보 설문 검토표

[Apple 앱 개인정보 안내](https://developer.apple.com/app-store/app-privacy-details/)의 수집 정의, 계정 연결과 추적 여부를 운영 계약 및 실제 보관 경로에 대조한다. 아래는 검토 대상이며 확정 답변이 아니다.

| 데이터 | 확인할 범위 |
| --- | --- |
| 이메일, 사용자 ID, 닉네임 | Apple·Google 로그인 및 Supabase 계정과 프로필 |
| 사용자가 작성한 내용 | 원문, 번역, 학습 기록, 인식된 답변, 문의 내용과 보관 기간 |
| 오디오 | 녹음 원본을 요청 완료 후에도 보유하는 주체가 있는지 확인. 합성 음성 저장과 구분 |
| 기기 식별자와 사용 기록 | 푸시 토큰, 방문·학습·친구·응원 기록, 가입 출처와 진단 로그 |
| 외부 SDK | 실제 아카이브의 개인정보 명세, SDK별 데이터 사용 목적과 추적 여부 |
