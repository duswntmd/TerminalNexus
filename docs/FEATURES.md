# 기능 목록

사이트의 모든 기능과 주소, 로그인 필요 여부입니다. 메뉴 정의는 `frontend/src/nav.js` 한 곳에 있고 머리글, 모바일 메뉴, 첫 화면 목록, 푸터가 함께 씁니다.

- 로그인 칸: **-** 필요 없음 / **쓰기** 보기는 누구나, 글쓰기 등은 로그인 / **필요** 들어갈 때부터 로그인
- 게임 규칙의 기준은 각 게임 폴더의 `RULES.md`입니다. 코드와 시험이 이 문서를 따릅니다.

## 학습

| 기능 | 주소 | 로그인 | 내용 |
|---|---|:-:|---|
| 서버 학습 글 | `/learn` | - | 33편. 운영기 11편(이 사이트를 운영하며 겪은 장애와 해결, `content/opsArticles.js`)과 서버 기초 22편(명령어 글 `content/linuxArticles.js`, 그 외 `content/articles.js`) |
| 게임 규칙·족보 | `/rules` | - | 화투 48장, 섯다 족보·확률(확인기), 고스톱 점수 계산기, 렌주룰 금수, 리버시·장기·체스·체커 입문. 원문 `frontend/src/content/rules.js` |
| 리눅스마스터 2급 | `/cert` | - | 3과목 150문항, 미니 모의고사. 이용권 결제는 기본 꺼짐 |
| 리눅스 실습 | `/play/linux` | - | 브라우저에서 동작하는 Rocky Linux 9.6 셸 |

## 도구

| 기능 | 주소 | 로그인 | 내용 |
|---|---|:-:|---|
| 개발·인프라 도구 | `/tools` | - | 12종 (JSON, Base64, JWT, 타임스탬프, 정규식, 해시, 서브넷, RAID, cron, chmod, nginx 설정 생성 등). 입력값을 서버로 보내지 않음 |
| 로또 6/45 | `/lotto` | 쓰기 | 당첨번호 자동 갱신, 통계, 번호 생성. 내 번호 저장·결과 알림은 로그인 |
| ARC Raiders 정보 | `/games/arc-raiders` | - | 맵·적·무기·재료·퀘스트 (MetaForge 중계) |
| 롤 전적 검색 | `/games/lol` | - | 소환사 전적·랭크·챔피언 (Riot API, 서버에 키가 있어야 동작) |

## 커뮤니티

| 기능 | 주소 | 로그인 | 내용 |
|---|---|:-:|---|
| 자유게시판 | `/freeboard` | 쓰기 | 마크다운 에디터, 이미지·영상, 좋아요·싫어요(둘 중 하나), 댓글·대댓글. 제목 200자, 본문 2만 자, 댓글 1000자 |
| 실시간 채팅 | `/chat` | 필요 | 전체 채팅, 익명 채팅, 귓속말(`/w`, `/r`) |
| 과일 AI | `/fruit-ai` | 필요 | Gemini와 RAG로 과일 효능 질의응답. 질문 200자, 1인 하루 30회 ([FRUIT_AI.md](FRUIT_AI.md)) |

## 게임

게임 화면에는 광고를 넣지 않습니다. 온라인 대국은 모두 로그인이 필요하고, 판의 기준은 서버입니다(서버 규칙으로 수를 검증).

| 게임 | 주소 | AI | 2인(한 기기) | 온라인 | 규칙 문서 |
|---|---|:-:|:-:|:-:|---|
| 모의 주식 | `/play/stock` | | | 매매는 로그인 | 아래 따로 설명 |
| 장기 | `/play/janggi` | 3단계 | ✓ | ✓ | 코드 주석 (`janggi/engine.js`) |
| 체스 | `/play/chess` | 3단계 | ✓ | ✓ | 코드 주석 (`chess/`) |
| 오목 | `/play/omok` | 3단계 | ✓ | ✓ | [omok/RULES.md](../frontend/src/pages/play/omok/RULES.md) (렌주·일반·자유룰, 묘수풀이 50문제) |
| 리버시 | `/play/reversi` | 3단계 | ✓ | ✓ | [reversi/RULES.md](../frontend/src/pages/play/reversi/RULES.md) |
| 체커 | `/play/checkers` | 3단계 | ✓ | | [checkers/RULES.md](../frontend/src/pages/play/checkers/RULES.md) |
| 고스톱 맞고 | `/play/gostop` | ✓ | | ✓ | [gostop/RULES.md](../frontend/src/pages/play/gostop/RULES.md) (가상 포인트) |
| 섯다 | `/play/seotda` | 1~3명 | | 2~4명 | [seotda/RULES.md](../frontend/src/pages/play/seotda/RULES.md) (가상 포인트) |
| 강화 | `/forge` | | | 필요 | 무기 +20까지, 랭킹 |
| 타자 게임 | `/play/typeracer` | | | 순위 기록만 로그인 | 실무 명령어 60초 레이스 |
| 터미널 해킹 | `/play/terminalhack` | | | | 단어 속 암호 추리 |
| 해커 모드 | `/play/hackermode` | | | | 해커 콘솔 연출 |

### 모의 주식

한국 거래소 방식을 흉내 낸 가상 거래소입니다. 규칙 코드는 `domain/stock/service/StockRules.java`, `BookDepth.java`.

- 1시간이 1거래일. 정시마다 장 마감, 종가가 다음 기준가
- 3초마다 시세가 움직임 (추세 + 적정가 회귀 + 무작위, 가끔 호재·악재 뉴스)
- 호가 단위, 상·하한가 ±30%, 수수료 0.015%, 매도 거래세 0.18%
- 10단 호가. 큰 주문은 1호가 잔량을 다 먹으면 다음 호가로 넘어가며 체결(평균 체결가), 시세도 그만큼 움직임
- 지정가가 호가에 닿는 만큼은 바로 체결, 나머지는 미체결로 대기
- 실현손익 기록, 관심종목(★, 이 브라우저에만 저장), 계좌 초기화, 총자산 랭킹
- 처음 현금 1,000,000원. 실제 돈과 관계없음

## 관리자

관리자 계정에만 보입니다. 자세한 내용은 [ADMIN.md](ADMIN.md).

| 기능 | 주소 |
|---|---|
| 관리자 바 (모든 페이지 맨 위: 오늘 방문, 조회, 서버 상태, 바로가기) | 모든 페이지 |
| 대시보드: 방문 통계, 서버 상태, 게시판 관리, 공지 | `/admin` |
| 회원 관리 | `/admin/users` |

## 공통

- 사이트 검색 (`/search`): 머리글의 돋보기 또는 `/` 키(게임 화면 제외), `Ctrl+K`. 학습 글 본문, 규칙 글, 도구, 메뉴를 화면에서만 찾음 (서버 요청 없음, `content/searchIndex.js`). 검색 결과 페이지는 검색엔진 색인 제외
- 상태 확인 (`/api/health`): 외부 감시용, 로그인 불필요 ([OPERATIONS.md](OPERATIONS.md))
- 회원가입과 로그인: JWT(액세스·리프레시 토큰), Google·Naver 로그인
- 한국어와 영어 (i18next). 일부 화면은 아직 한국어만이고, 영어 모드에서 그 화면을 열면 위에 "한국어로만 제공" 안내와 한국어 전환 버튼이 뜸 (`components/KoOnlyNotice.jsx`, 목록은 [HANDOFF.md](HANDOFF.md#남은-일))
- 후원: PortOne 결제 (`/donation`)
- 사이트 공지 띠: 관리자가 띄우면 모든 화면 맨 위에 표시
- 방문 통계: 페이지를 열 때 경로만 기록 (IP 원본은 저장하지 않음, [ADMIN.md](ADMIN.md#방문-통계를-세는-방식))
