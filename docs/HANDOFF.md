# 작업 현황

이어서 작업할 때 먼저 읽는 문서입니다. 작업은 `dev`에서 하고, 운영 배포는 `main` 병합으로 합니다.

## 진행 중 (2026-11-21)

운영은 `main` `1942318`(1~3번 포함, 2026-11-21 배포)이다. 아래 순서대로 이어서 만든다. 항목을 끝낼 때마다 이 표를 고친다.
배포(`main` 병합·push)는 사용자가 그 메시지에서 "배포해줘"라고 할 때만 한다.

| 순서 | 할 일 | 상태 |
|---|---|---|
| 1 | 게임 규칙 가이드 `/rules` (화투 48장, 섯다 족보·확률·확인기, 고스톱 점수 계산기, 렌주룰 금수 그림) | 완료, 배포 |
| 2 | 오목 묘수풀이 (`/play/omok?mode=puzzle`): AI 자가대국에서 뽑은 연속 4(VCF) 문제, 풀이기 `omok/puzzle.js`, 문제 `omok/puzzles.js`(생성: `node scripts/omok-puzzles-gen.mjs 260`), 검증은 `omok-test.mjs` 10-2절. 50문제(대국마다 1문제, 흑 금수로 못 막는 문제 6개 포함) | 완료, 배포 |
| 3 | 리버시 `/play/reversi` (AI 3단계·2인, `play/reversi/`, 시험 `node scripts/reversi-test.mjs`). 게임 화면에는 광고를 넣지 않는다 | 완료, 배포 |
| 4 | 입문 가이드 글 3개 (리버시·장기·체스, `content/rules.js`) | 완료, 배포 (b332c3c와 함께 반영) |
| 5 | 체커 `/play/checkers` (영미식 8×8, 잡기 의무·연속 잡기·왕, AI 3단계·2인, `play/checkers/`, 규칙 `RULES.md`, 시험 `node scripts/checkers-test.mjs`) + 입문 글 `checkers-guide` | 완료, 배포 (b332c3c, 2026-12-01) |
| 6 | 장기 AI 강화 (`janggi/ai.js`: 치환표·킬러·LMR·빅장 반영, 어려움 깊이 6→9, 예전 AI에 8승 0패, 시험 `node scripts/janggi-ai-test.mjs`) | 완료, 배포 (b332c3c, 2026-12-01) |
| 7 | 리버시 온라인 대국 (`/play/reversi?mode=online`, 서버 `domain/reversi`·`ReversiGameController`, STOMP `/topic/reversi/room/*`, 시험 `ReversiRulesTest`) | 완료, 배포 (b332c3c, 2026-12-01). 두 계정 실제 대국은 배포 뒤 확인 필요 |
| 8 | 자유게시판 점검(5f07918: 날짜·권한·검증), 방문자 통계·관리자 대시보드·게시판 읽기 공개(41f1c8a) | 완료, 배포 (b332c3c, 2026-12-01). 통계는 배포한 날부터 쌓임 |
| 9 | 모의 주식: 호가 따라 체결(BookDepth)·시세 영향·실현손익·관심종목·계좌 초기화 (b87daeb). 관리자: 서버 상태·게시판 관리·사이트 공지 (b9239f7) | 완료, 배포 (b332c3c, 2026-12-01). 새 표 site_notice, stock_trade.realized_profit 열은 서버가 자동 생성 |
| 10 | 다음 후보: 체커 온라인, 오목 묘수풀이 추가, 새 입문 글 | 미정 |

- 규칙 가이드 글은 `frontend/src/content/rules.js` 한 곳에 있고 화면(`pages/rules/RulesPage.jsx`)과 `scripts/prerender.mjs`가 함께 쓴다.
- 글 속 숫자·오목 그림은 `node scripts/rules-test.mjs`로 엔진과 맞는지 확인한다.

## 켜기 전 준비가 필요한 기능

### 자격증 이용권 결제 (`CERT_PAYMENT_ENABLED`, 기본 `false`)
1. 사업자 등록, 통신판매 고지, 이용약관·환불정책 작성 (`/terms`에 반영)
2. 문제 150개 직접 검수, 공식 시험 범위 확인. 모의고사 문항 수와 합격선은 이 사이트의 자체 기준이며 화면에도 그렇게 안내함
3. PortOne 실결제 설정, 웹훅 URL `https://tnhub.kr/api/cert/order/webhook` 등록
4. Jenkins 배포에 `PORTONE_IMP_KEY`, `PORTONE_IMP_SECRET`, 프론트 빌드에 `VITE_PORTONE_IMP_CODE` 추가. 지금은 기본값(테스트 키)이 쓰여 후원 결제도 함께 영향받음
5. 컨테이너에 `CERT_PAYMENT_ENABLED=true` 전달

### 로또 결과 메일
서버의 선택 환경 파일에 `SPRING_MAIL_HOST`, `SPRING_MAIL_PORT`, `SPRING_MAIL_USERNAME`, `SPRING_MAIL_PASSWORD`, `SPRING_MAIL_PROPERTIES_MAIL_SMTP_AUTH=true`, `SPRING_MAIL_PROPERTIES_MAIL_SMTP_STARTTLS_ENABLE=true`, `LOTTO_MAIL_FROM`을 넣으면 켜짐. 없으면 사이트 안 알림만 보냄.

### 광고
애드센스 광고 단위를 만든 뒤 `frontend/.env`에 `VITE_ADSENSE_SLOT_ARTICLE`, `VITE_ADSENSE_SLOT_TOOL`을 넣고 배포. 자세한 내용은 [MONETIZATION.md](MONETIZATION.md).

## 결정 사항

- 운영 비용이 드는 기능(유료 API 등)은 만들지 않는다. 나이 변환 사진은 이 이유로 취소했다 (커밋 `0d4eb26`).
- 쿠팡 파트너스는 하지 않는다. 수익은 광고 중심.
- 외부 활동 이름은 닉네임 에고수. 공개 문서와 글에 개인정보와 서버 내부 정보를 넣지 않는다.
- 유료 결제는 약관·환불정책·사업자 정보가 준비될 때까지 꺼 둔다.

## 남은 일

- 영어 번역이 안 된 화면: 게시판, 채팅, 강화, 장기, 주식, 타자, 후원, 관리자, 과일 AI (영어 모드에서 한국어로 보임)
- 학습 글 보강: 지금 편당 800~1,600자. 실제 운영 경험 글을 늘린다
- 애드센스 재검토 요청: 색인된 페이지가 늘어난 뒤

## 로컬 검증 방법

- 운영 DB 없이 H2로 백엔드 실행: H2 jar를 `-Dloader.path`로 붙이고
  `--spring.datasource.url=jdbc:h2:mem:tn;MODE=MySQL;DATABASE_TO_LOWER=TRUE;NON_KEYWORDS=USER,VALUE,YEAR,MONTH`
  `--spring.jpa.hibernate.ddl-auto=create --server.port=18080`
- 8080은 IntelliJ로 띄우는 로컬 백엔드이므로 시험용으로 쓰지 않는다
- CORS 허용 Origin은 `http://localhost:5173`뿐이다. 다른 포트로 Vite를 띄우면 프록시에 Origin 헤더를 지정해야 한다
- 외부 API는 가짜 서버로 시험한다 (동행복권, PortOne, Gemini). 설정 값으로 주소를 바꿀 수 있다: `lotto.api-url`, `portone.api-url`
- nginx 설정은 다른 포트의 임시 인스턴스로 실제 요청을 보내 확인한다
