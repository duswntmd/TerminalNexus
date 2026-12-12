# 작업 현황

이어서 작업할 때 먼저 읽는 문서입니다. 끝난 작업의 기록은 [CHANGELOG.md](CHANGELOG.md), 기능 설명은 [FEATURES.md](FEATURES.md)에 있습니다.

## 지금 상태 (2026-12-13)

- 운영: `main` `2e2155b` (2026-12-01 배포)
- `dev`에만 있고 아직 배포하지 않은 것: 운영기 글 11편과 학습 목록 분류, 사이트 검색(`/search`), 영어 모드 한국어 전용 안내, 상태 확인 주소(`/api/health`), 백업·감시 스크립트(`ops/`), 주식 시작 시 오류 수정, 모바일에서 학습·도구·자격증 화면이 화면보다 넓던 문제 수정. 12-13 추가분: 첨부 파일 스트리밍(메모리 고갈 방지, Range 지원), 화면별 코드 나눠 받기와 영어 문구 따로 받기(첫 파일 2.9MB → 611KB), nginx 최소 CSP와 `/api` 쓰기 요청 분당 120회 제한, 과일 AI 질문 200자·하루 30회 제한, 리눅스 명령어 글 8편과 기초 글 9편 보강, 짧은 검색 설명 16곳 보강, ESLint 0
- 배포 뒤 확인: nginx 설정이 바뀌었으므로 Jenkins의 `nginx -t` 통과 여부, 게시판 이미지·영상 첨부 표시(`/api/display`), 영어 선택 상태에서 새로고침
- 사용자가 서버에서 할 일: DB 백업 설치, 외부 감시 가입·설정 ([OPERATIONS.md](OPERATIONS.md))
- 배포 뒤 사람이 확인해야 할 것: 리버시 온라인 대국(두 계정), 관리자 바·대시보드의 실제 수치, 모의 주식 큰 주문

## 작업 방법

- 작업은 `dev`에서 하고, 운영 배포는 `dev`를 `main`에 `Release: ...` 병합 커밋으로 합친 뒤 push. Jenkins가 화면을 먼저(약 1~2분), 서버를 나중에(그 뒤 약 2분) 바꿈
- 배포(`main` 병합·push)는 사용자가 그 메시지에서 "배포해줘"라고 할 때만 한다
- 배포가 끝나면 [CHANGELOG.md](CHANGELOG.md)에 한 줄 추가하고 이 문서의 "지금 상태"를 고친다
- 고친 뒤 시험 명령은 [DEVELOPMENT.md](DEVELOPMENT.md#시험)

## 다음 할 일 후보

| 후보 | 메모 |
|---|---|
| 체커 온라인 대국 | 리버시 온라인(`domain/reversi`, `OnlineReversi.jsx`)과 같은 구조로 만들 수 있음 |
| 오목 묘수풀이 추가 | `node scripts/omok-puzzles-gen.mjs 260`으로 AI 자가대국에서 뽑음, 검증은 `omok-test.mjs` |
| 입문 글 추가 | `frontend/src/content/rules.js`에 항목 추가, 숫자는 `rules-test.mjs`로 엔진과 대조 |
| 영어 번역 | 아래 "남은 일" 참고 |

## 켜기 전 준비가 필요한 기능

### 자격증 이용권 결제 (`CERT_PAYMENT_ENABLED`, 기본 `false`)
1. 사업자 등록, 통신판매 고지, 이용약관·환불정책 작성 (`/terms`에 반영)
2. 문제 150개 직접 검수, 공식 시험 범위 확인. 모의고사 문항 수와 합격선은 이 사이트의 자체 기준이며 화면에도 그렇게 안내함
3. PortOne 실결제 설정, 웹훅 URL `https://tnhub.kr/api/cert/order/webhook` 등록
4. Jenkins 배포에 `PORTONE_IMP_KEY`, `PORTONE_IMP_SECRET`, 프론트 빌드에 `VITE_PORTONE_IMP_CODE` 추가. 지금은 기본값(테스트 키)이 쓰여 후원 결제도 함께 영향받음
5. 컨테이너에 `CERT_PAYMENT_ENABLED=true` 전달

### 로또 결과 메일
서버의 선택 환경 파일에 `SPRING_MAIL_HOST`, `SPRING_MAIL_PORT`, `SPRING_MAIL_USERNAME`, `SPRING_MAIL_PASSWORD`, `SPRING_MAIL_PROPERTIES_MAIL_SMTP_AUTH=true`, `SPRING_MAIL_PROPERTIES_MAIL_SMTP_STARTTLS_ENABLE=true`, `LOTTO_MAIL_FROM`을 넣으면 켜짐. 없으면 사이트 안 알림만 보냄.

### 롤 전적 검색
서버에 `RIOT_API_KEY`가 있어야 동작함.

### 광고
애드센스 광고 단위를 만든 뒤 `frontend/.env`에 `VITE_ADSENSE_SLOT_ARTICLE`, `VITE_ADSENSE_SLOT_TOOL`을 넣고 배포. 자세한 내용은 [MONETIZATION.md](MONETIZATION.md).

## 정해 둔 원칙

- 운영 비용이 드는 기능(유료 API 등)은 만들지 않는다. 나이 변환 사진은 이 이유로 취소했다 (커밋 `0d4eb26`).
- 쿠팡 파트너스는 하지 않는다. 수익은 광고 중심. 게임 화면에는 광고를 넣지 않는다.
- 외부 활동 이름은 닉네임 에고수. 공개 문서와 글에 개인정보와 서버 내부 정보를 넣지 않는다.
- 유료 결제는 약관·환불정책·사업자 정보가 준비될 때까지 꺼 둔다.
- 비밀값은 저장소에 넣지 않는다 (Jenkins Credentials, 서버 환경 파일).

## 남은 일

- 영어 번역이 안 된 화면: 게시판, 채팅, 강화, 장기, 주식, 타자, 후원, 관리자, 과일 AI, 학습·규칙 글 본문. 영어 모드에서는 안내 띠가 뜸 (`components/KoOnlyNotice.jsx`의 목록, 번역하면 목록에서 뺀다)
- 학습 글 보강: 운영기 11편(12-12), 명령어 글 8편(12-13: find, tar, 프로세스, 포트, vim, Docker, Git 되돌리기, 사용자·sudo) 추가. 예전 기초 14편 중 9편(JWT, 로그 분석, SSH, 디스크, 서브넷, cron, RAID, systemd, 권한)은 12-13에 1,600~2,200자로 보강, 나머지 5편(1,200~1,400자)은 더 늘릴 수 있음
- 애드센스 재검토 요청: 색인된 페이지가 늘어난 뒤
- 네이버 서치어드바이저에 sitemap·RSS 제출 (사용자가 직접)
- 푸터에 공개된 운영자 표기·이메일을 어떻게 할지 결정 (사용자 결정 대기)
