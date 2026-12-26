# 보안 장치

사이트에 들어가 있는 방어를 한곳에 모은 문서입니다. 새 기능을 넣을 때 이 목록에서 빠지는 곳이 없는지 확인합니다.

## 요청 제한 (nginx, `nginx/tnhub.conf`)

| 대상 | 기준 | 넘으면 |
|------|------|--------|
| `POST /login` | IP마다 분당 20회 (순간 20회 더) | 429 |
| 가입 `POST /api/user` | IP마다 분당 5회 | 429 |
| `/api/` 쓰기(GET 제외) | IP마다 분당 120회 (순간 60회 더) | 429 |

## 계정별 로그인 잠금 (백엔드, `filter/LoginAttemptGuard.java`)

- 같은 아이디로 15분 안에 10번 틀리면 그 아이디를 15분 동안 받지 않습니다. 여러 IP로 한 계정을 두드리는 경우를 막는 장치이고, IP 제한(nginx)과 함께 씁니다.
- 잠긴 동안은 맞는 비밀번호도 429와 `Retry-After`(초)로 돌려보냅니다. 화면은 이 값으로 "N분 뒤에 다시"를 보여 줍니다(`auth.locked`).
- 아이디는 대소문자·앞뒤 공백을 무시하고, 성공하면 기록을 지웁니다.
- 기록은 메모리에만 둡니다. 서버를 다시 켜면 풀리고, DB나 예약 작업을 쓰지 않습니다. 아무 아이디나 넣어 메모리를 채우지 못하게 5만 개까지만 기억합니다.
- 잘못된 로그인 본문(JSON 아님)은 500이 아니라 401로 끝납니다.
- 시험: `LoginAttemptGuardTest`(시간 흐름), `LoginLockTest`(실제 `/login` 으로 10번 실패 → 429)

## 계정별 글쓰기 제한 (백엔드, `domain/common/guard/WriteThrottle.java`)

- 자유게시판 글: 30초에 한 번, 한 시간에 20개까지. 댓글: 5초에 한 번, 한 시간에 120개까지.
- 넘으면 429 와 Retry-After, 화면에는 "글은 30초에 한 번 쓸 수 있어요" 같은 문구가 뜹니다.
- 입력 검사(빈 제목·길이)를 통과한 요청만 셉니다. 메모리에만 두어서 재시작하면 초기화됩니다.
- nginx 의 IP 단위 제한은 요청 수를, 이것은 계정 단위의 실제 글 수를 막습니다.
- 실시간 채팅(`api/ChatController.java`): 1초에 한 번·시간당 600개, 한 메시지 500자(넘으면 자름), 빈 메시지 버림. 로그인한 웹소켓 연결만 보내고 입장할 수 있고, 보내는 사람 이름과 메시지 종류(CHAT)는 서버가 정합니다(입장·퇴장 알림 흉내, 남의 이름 사칭 방지). 없는 방 이름으로는 보낼 수 없습니다.

## 파일 업로드 (`api/UploadController.java`)

- 확장자 허용 목록만 받습니다. html·svg·js 처럼 브라우저에서 실행되는 형식은 거절합니다.
- 이미지·영상·음악만 화면에 바로 보여 주고, 나머지는 내려받기로 강제합니다.
- 응답에 `nosniff`와 `sandbox` CSP를 붙이고, 업로드 폴더 밖을 가리키는 경로(`../`)는 404입니다.
- 시험: `UploadControllerTest`

## 응답 헤더 (nginx)

HSTS, `X-Content-Type-Options: nosniff`, `X-Frame-Options: SAMEORIGIN`, `Referrer-Policy`, `Permissions-Policy`(카메라·마이크·위치 끔), CSP(`object-src 'none'; base-uri 'self'; frame-ancestors 'self'`)

## 그 밖에

- CORS는 사이트 주소와 로컬 개발 주소만 허용합니다(`config/SecurityConfig.java`).
- 상태 확인 `/api/health`는 버전·메모리 같은 내부 정보를 내보내지 않습니다.
- 서비스 워커(`public/sw.js`)는 `/api`, 로그인, 관리자, 업로드 주소를 저장하지 않습니다. 로그인한 사람의 응답이 기기에 남지 않게 하기 위해서입니다.

## 알고 있는 한계

- 로그인 토큰(access·refresh)을 브라우저 localStorage 에 둡니다. 화면에 스크립트를 끼워 넣는 구멍(XSS)이 생기면 토큰을 가져갈 수 있습니다. 그래서 게시글 본문은 DOMPurify 로 거르고(유튜브 삽입만 허용), 화면 코드의 `dangerouslySetInnerHTML` 은 번역 문구에만 씁니다. access 토큰은 1시간, refresh 는 7일이고 refresh 는 쓸 때마다 새로 바꾸며 서버에 기록합니다.
- 더 줄이려면 refresh 를 HttpOnly 쿠키만으로 주고받게 바꾸는 방법이 있습니다(지금도 쿠키로도 내려 줌). 로그인·재발급·로그아웃 흐름을 함께 바꿔야 해서 운영에서 로그인 시험을 할 수 있을 때 진행합니다.
- 실습 셸의 awk 는 사용자가 친 글을 `eval` 하지 않고 정해 둔 형태만 직접 해석합니다(`lib/rocky/textops.js`).
- 도구(sshd·fstab 점검, 로그 분석 등)는 붙여 넣은 내용을 서버로 보내지 않습니다.
