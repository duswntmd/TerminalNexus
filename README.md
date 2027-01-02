# TerminalNexus

리눅스와 서버를 배우는 사람을 위한 사이트입니다. 서버 학습 글, 개발·인프라 도구, 리눅스마스터 2급 연습 문제를 중심으로 커뮤니티와 터미널 테마의 미니게임을 함께 제공합니다.
라즈베리파이 한 대로 직접 운영합니다.

**사이트: [tnhub.kr](https://tnhub.kr)**

![Java](https://img.shields.io/badge/Java-21-ED8B00?logo=openjdk&logoColor=white)
![Spring Boot](https://img.shields.io/badge/Spring%20Boot-3.5.16-6DB33F?logo=springboot&logoColor=white)
![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black)
![MySQL](https://img.shields.io/badge/MySQL-8-4479A1?logo=mysql&logoColor=white)

## 무엇이 있나

| 분류 | 기능 | 로그인 |
|---|---|:-:|
| 학습 | 서버 학습 글 56편 (운영기 12편 포함), 실무 절차서 36편, 실무 명령 연습 42개, 리눅스 명령어 사전 87개, 오류 문구 사전 59개, 게임 규칙·입문 글 11편, 리눅스마스터 2급 연습(150문항), 브라우저 리눅스 셸 | 필요 없음 |
| 도구 | 개발·인프라 도구 24종 (SELinux 거부(AVC) 로그 풀이, sshd_config 보안 점검, fstab 검사, logrotate 설정 점검, JSON·YAML 변환, JWT, 정규식, 텍스트 비교, 비밀번호 생성, 서브넷, 포트·HTTP 상태 코드 조회, 접속 로그 분석, cron, nginx·systemd 설정, docker run→compose 변환 등), 로또 당첨번호·통계 | 필요 없음 |
| 커뮤니티 | 자유게시판 (읽기는 누구나), 실시간 채팅, 과일 AI | 쓰기·채팅만 |
| 게임 | 모의 주식, 장기, 체스, 오목, 리버시, 체커, 스도쿠, 고스톱 맞고, 섯다, 강화, 타자 게임 등 16종 | 온라인 대국만 |
| 관리자 | 방문 통계, 서버 상태, 게시판 관리, 사이트 공지, 회원 관리 | 관리자 |

모든 화면 위쪽의 검색(또는 `/` 키)으로 글, 도구, 게임, 규칙을 한 번에 찾을 수 있습니다. 기능별 자세한 설명은 [docs/FEATURES.md](docs/FEATURES.md)에 있습니다.

## 기술 스택

| 영역 | 사용 기술 |
|---|---|
| Backend | Java 21, Spring Boot 3.5.16, Spring Security, JJWT 0.12, OAuth2 Client, Spring Data JPA, QueryDSL 6 (OpenFeign), WebSocket(STOMP), Spring Mail |
| Frontend | React 19, Vite, MUI 7, React Router 7, i18next, react-helmet-async, Toast UI Editor, DOMPurify, Lightweight Charts, STOMP.js |
| Database | MySQL 8 |
| 외부 API | Google Gemini, PortOne, 동행복권 당첨번호, Riot API, MetaForge |
| 인프라 | Raspberry Pi (Ubuntu), Docker, Jenkins, nginx, Let's Encrypt |

## 구조

```
TerminalNexus/
├── src/main/java/kr/pe/tn/
│   ├── api/          REST·STOMP 컨트롤러
│   ├── config/       Security, WebSocket 설정
│   ├── domain/       기능별 도메인 (게임, 게시판, 주식, 방문 통계, 관리자 등)
│   ├── filter/       JWT, 로그인 필터
│   └── handler/      예외·WebSocket 처리
├── frontend/
│   ├── src/pages/    화면 (게임은 pages/play/, 게임마다 RULES.md)
│   ├── src/content/  학습 글·실무 절차서·규칙 글 원문
│   ├── src/locales/  한국어·영어 문구
│   └── scripts/      사전 렌더링, IndexNow, 게임 엔진 시험
├── nginx/tnhub.conf  운영 nginx 설정 (배포 때 자동 적용)
├── ops/              DB 백업·복원 시험·상태 확인 스크립트
├── Jenkinsfile       CI/CD 파이프라인
└── docs/             문서
```

## 빠르게 실행하기

필요한 것: Java 21, Node.js 20 이상, MySQL 8

```bash
./mvnw spring-boot:run                                   # 백엔드 http://localhost:8080
cd frontend && npm install --legacy-peer-deps && npm run dev   # 프론트엔드 http://localhost:5173
```

데이터베이스 준비, 환경 변수, 시험 실행 방법은 [docs/DEVELOPMENT.md](docs/DEVELOPMENT.md)에 있습니다.

## 문서

| 문서 | 내용 |
|---|---|
| [docs/FEATURES.md](docs/FEATURES.md) | 기능 전체 목록과 주소, 로그인 필요 여부 |
| [docs/ADMIN.md](docs/ADMIN.md) | 관리자 대시보드, 관리자 바, 방문 통계 계산 방식 |
| [docs/DEVELOPMENT.md](docs/DEVELOPMENT.md) | 로컬 실행, 환경 변수, 시험 명령, 로컬 검증 요령 |
| [docs/SECURITY.md](docs/SECURITY.md) | 요청 제한, 계정별 로그인 잠금, 업로드·헤더 방어 |
| [docs/DEPENDENCIES.md](docs/DEPENDENCIES.md) | 백엔드·프론트 라이브러리 버전 원칙, 취약 버전 정리 기록 |
| [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) | 배포 파이프라인, 운영 환경 변수, nginx, 배포 후 확인 |
| [docs/OPERATIONS.md](docs/OPERATIONS.md) | DB 자동 백업과 복원 시험, 상태 확인 주소, 장애 감시 |
| [docs/DONATION.md](docs/DONATION.md) | 후원 수단(송금 링크, PortOne) 설정과 서버 파일 |
| [docs/TROUBLESHOOTING.md](docs/TROUBLESHOOTING.md) | 실제로 겪은 장애와 해결 기록 |
| [docs/CHANGELOG.md](docs/CHANGELOG.md) | 배포 기록 |
| [docs/HANDOFF.md](docs/HANDOFF.md) | 지금 상태, 다음 할 일, 정해 둔 원칙 |
| [docs/FRUIT_AI.md](docs/FRUIT_AI.md), [docs/PORTONE_INTEGRATION.md](docs/PORTONE_INTEGRATION.md) | 과일 AI(RAG) 구조, PortOne 결제 연동 기록 |
| [docs/MONETIZATION.md](docs/MONETIZATION.md), [docs/PROMOTION.md](docs/PROMOTION.md) | 광고 수익과 홍보 계획 |
| [frontend/README.md](frontend/README.md) | 프론트엔드 폴더 구조, 글 추가 방법 |

## 만든 사람

에고수 · [사이트 소개](https://tnhub.kr/about)
