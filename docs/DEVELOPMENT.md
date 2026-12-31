# 개발 환경과 시험

로컬에서 실행하고, 고친 내용을 시험하는 방법입니다. 운영 배포는 [DEPLOYMENT.md](DEPLOYMENT.md)를 보세요.

## 준비

필요한 것: Java 21, Node.js 20 이상, MySQL 8

### 데이터베이스

```sql
CREATE DATABASE tn CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
CREATE USER 'tn'@'localhost' IDENTIFIED BY '비밀번호';
GRANT ALL PRIVILEGES ON tn.* TO 'tn'@'localhost';
```

테이블은 서버가 켜질 때 JPA가 만들고 고칩니다 (`ddl-auto=update`). 새 표·열도 배포하면 자동으로 생깁니다.

### 환경 변수

프로젝트 루트에 `.env` 파일을 만듭니다. `spring-dotenv`가 자동으로 읽고, Git에는 올라가지 않습니다.

```env
DB_PASSWORD=비밀번호
ADMIN_PASSWORD=관리자_초기_비밀번호
GEMINI_API_KEY=선택
NAVER_CLIENT_SECRET=선택
GOOGLE_CLIENT_SECRET=선택
```

전체 목록은 [DEPLOYMENT.md](DEPLOYMENT.md#환경-변수)에 있습니다.

## 실행

```bash
./mvnw spring-boot:run          # 백엔드 http://localhost:8080
```

```bash
cd frontend
npm install --legacy-peer-deps
npm run dev                     # 프론트엔드 http://localhost:5173 (API는 8080으로 프록시)
npm run build                   # Vite 빌드 + 사전 렌더링 (페이지별 HTML, sitemap.xml, rss.xml)
```

## 시험

### 백엔드

```bash
./mvnw test                     # 전체 (로컬 MySQL 필요, 시험이 바꾼 데이터는 되돌림)
./mvnw test -Dtest=ReversiRulesTest
```

| 시험 | 확인하는 것 |
|---|---|
| `OmokRulesTest`, `ReversiRulesTest` | 화면 엔진이 만든 대국 기록(`src/test/resources/`)을 서버 규칙이 똑같이 판정하는지 |
| `ChessPositionTest`, `SeotdaRulesTest`, `GostopGameTest` | 각 게임의 서버 규칙 |
| `BookDepthTest`, `StockOrderFlowTest` | 모의 주식 호가 체결 계산, 실제 DB로 매수·매도·실현손익·계좌 초기화 |
| `FreeBoardRulesTest` | 게시판 입력 검증, 지운 댓글 숨김 |
| `VisitServiceTest`, `AdminServiceTest` | 방문 통계 집계, 관리자 서버 상태·공지 |
| `HealthControllerTest` | `/api/health`가 로그인 없이 200, 상태 한 칸만 내보내는지 |
| `LyricRoomTest` | 가사 퀴즈 여럿이 하기: 방장만 시작, 노래 전엔 못 고름, 공개 전엔 정답·남의 선택 숨김, 다 고르면 바로 공개, 점수(100+속도), 다음 문제·끝, 방장 넘기기, 8명 제한, 영상 채널 판정 |
| `LyricQuizControllerTest` | 가사 퀴즈: 곡 제목 모드(5곡 미만이면 문제 없음, 보기는 다른 곡 제목, 가사 없는 문제는 제목 모드에만), 문제 응답에 정답·곡 이름이 없음, 정답 확인, 끈 문제 제외, 입력 검사(주소·대괄호·보기 5개 서로 다름·구간 60초), 관리 API 권한. 로컬 DB에서 돌아 `@Transactional`로 되돌림 |
| `FruitControllerTest` | 과일 AI 질문이 빈 값·200자 초과면 400(AI 호출 없음), 1인 하루 30회 넘으면 429 |

### 프론트엔드 (게임 엔진·글)
`frontend/`에서 실행합니다. **`npm test`** 하나로 아래 시험을 모두 빠른 모드로 돌립니다(약 30초, 오목 시험은 네 조각으로 나눠 동시에, 하나라도 실패하면 종료 코드 1). 오래 걸리는 탐색까지 보려면 `npm run test:full`, 일부만 보려면 `npm test -- sudoku yaml`.
`frontend/`에서 실행합니다.

| 명령 | 확인하는 것 |
|---|---|
| `node scripts/omok-test.mjs --quick` | 오목 규칙, 금수, AI, 묘수풀이 |
| `node scripts/reversi-test.mjs --quick` | 리버시 규칙, AI |
| `node scripts/checkers-test.mjs --quick` | 체커 규칙, AI |
| `node scripts/seotda-test.mjs` | 섯다 족보·규칙 |
| `node scripts/janggi-ai-test.mjs` | 장기 AI 전술·빅장·탐색 깊이 |
| `node scripts/chess-perft.mjs` | 체스 수 생성 (perft) |
| `node scripts/rules-test.mjs` | 규칙 글의 그림·숫자가 엔진과 맞는지 (스도쿠 그림은 답 하나뿐·적힌 기법으로 그 숫자가 정해지는지) |
| `node scripts/diff-test.mjs` | 텍스트 비교 도구의 줄·단어 비교, unified 형식 |
| `node scripts/random-test.mjs` | 비밀번호·UUID 생성 (분포, 문자 종류, UUID 형식) |
| `node scripts/systemd-test.mjs` | systemd 서비스 파일 생성기 (구역 순서, % 이스케이프, /home 아래면 ProtectHome 뺌) |
| `node scripts/compose-test.mjs` | docker run → compose 변환 (셸 따옴표, 옵션별 변환, 결과 YAML을 js-yaml로 다시 읽어 확인) |
| `node scripts/log-test.mjs` | 접속 로그 분석기 (combined 형식, 이스케이프된 따옴표, 응답 시간, 5만 줄 속도) |
| `node scripts/yaml-test.mjs` | YAML ↔ JSON 변환 (오류 줄, 중복 키, 여러 문서, YAML 1.1 함정 표시, 왕복) |
| `node scripts/sudoku-test.mjs [--quick]` | 스도쿠 풀이, 답 하나뿐, 난이도별 힌트 수와 풀이 기법 조건, 시드 재현 |
| `node scripts/rocky-test.mjs` | 체험 셸 기본 동작, 실무 명령(본딩·마운트·저장소·스왑·LVM·NFS) 오류 안내(mkfs 전 mount, -r 없는 lvextend, xfs 줄이기, exportfs -r 누락 등), 그리고 셸 연동 실무 명령 연습을 새 셸에서 처음부터 끝까지 실행해 오류가 없는지(대체 명령 포함). 연습을 추가하면 여기서 자동으로 검사됨 |
| `node scripts/playbook-test.mjs` | 실무 절차서 형식(모든 단계에 이유·명령, 확인·되돌리기 있음), 관련 글·도구가 실제로 있는지, 내부 IP·실제 주소·파괴적 명령 없음, heredoc 짝 |
| `node scripts/content-test.mjs` | 학습 글 형식(분류, 도구 이름, 운영기·새 글 분량, 내부 IP 없음)과 사이트 검색 결과 |
| `node scripts/auth-test.mjs` | 토큰 갱신: 동시에 401이 여러 개 나도 갱신은 한 번, 429·네트워크 오류에 로그아웃하지 않음, 진짜 만료면 로그인 화면 |
| `node src/pages/play/gostop/test/engine.test.mjs` | 고스톱 엔진 (`selfplay.test.mjs`는 AI끼리 자동 대전) |
| `npm run lint` | ESLint |

`--quick`을 빼면 AI끼리 두는 자동 대전까지 합니다 (몇 분 걸림).

### 서버 대조 파일 다시 만들기

화면 엔진 규칙을 고쳤으면 서버 시험용 대국 기록도 다시 만듭니다.

```bash
cd frontend
node scripts/omok-test.mjs --fixture ../src/test/resources/omok
node scripts/reversi-test.mjs --quick --fixture ../src/test/resources/reversi
node scripts/checkers-fixture.mjs > ../src/test/resources/checkers/games.json
```

## 로컬 검증 요령

- 운영 DB 없이 H2로 백엔드 실행: H2 jar를 `-Dloader.path`로 붙이고
  `--spring.datasource.url=jdbc:h2:mem:tn;MODE=MySQL;DATABASE_TO_LOWER=TRUE;NON_KEYWORDS=USER,VALUE,YEAR,MONTH`
  `--spring.jpa.hibernate.ddl-auto=create --server.port=18080`
- 8080은 IntelliJ로 띄우는 로컬 백엔드이므로 시험용으로 쓰지 않습니다
- CORS 허용 Origin은 `http://localhost:5173`뿐입니다. 다른 포트로 Vite를 띄우면 프록시에 Origin 헤더를 지정해야 합니다
- 외부 API는 가짜 서버로 시험합니다 (동행복권, PortOne, Gemini). 주소는 설정 값으로 바꿀 수 있습니다: `lotto.api-url`, `portone.api-url`
- nginx 설정은 다른 포트의 임시 인스턴스로 실제 요청을 보내 확인합니다
- 빌드 결과만 볼 때는 `npx vite preview --port 5182` (API는 연결되지 않음)

## 프론트 코드 규칙

- 화면은 `App.jsx`에서 `lazyPage`로 나눠 받습니다. **MUI(`@mui/*`)를 쓰는 화면은 `lazyMuiPage`로 등록**합니다. MUI 테마는 그 화면들만 감싸서, 첫 화면 파일에는 MUI가 들어가지 않습니다(2026-12-23 기준 첫 화면 JS 압축 162KB). 리눅스 체험 셸(`lib/rocky/shell.js`)도 터미널이 켜질 때 받습니다. 새 화면은 가능하면 MUI 없이 사이트 CSS 토큰(`--tn-*`)으로 만듭니다.
- 첫 화면 파일 구성을 보려면 `npx vite build --sourcemap --outDir <임시 폴더>` 뒤 `index-*.js.map`의 `sources`를 확인합니다.
