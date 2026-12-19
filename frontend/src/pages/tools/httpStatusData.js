// HTTP 상태 코드. 이름은 RFC 9110 기준, 4xx·5xx 설명에는 자주 만나는 원인과 점검 위치를 적었다.
// [코드, 이름, 한국어 설명, 영어 설명, 비표준 표시]
export const HTTP_STATUS = [
  [100, 'Continue', '본문을 보내도 된다는 중간 응답. Expect: 100-continue 요청에 대한 답', 'Interim reply to Expect: 100-continue; the client may send the body'],
  [101, 'Switching Protocols', '프로토콜 전환 승인. WebSocket 연결이 성공하면 이 코드', 'Protocol switch accepted; a successful WebSocket upgrade returns this'],
  [200, 'OK', '성공', 'Success'],
  [201, 'Created', '새 자원을 만듦. Location 헤더에 새 주소', 'A new resource was created; Location holds its URL'],
  [202, 'Accepted', '요청을 받았고 처리는 나중에(비동기 작업)', 'Accepted for later processing (async job)'],
  [204, 'No Content', '성공했지만 돌려줄 본문 없음. 삭제·저장 API에 흔함', 'Success with no body; common for delete or save APIs'],
  [206, 'Partial Content', 'Range 요청에 대한 일부 응답. 동영상 탐색, 이어받기', 'Partial reply to a Range request: video seeking, resumed downloads'],
  [301, 'Moved Permanently', '영구 이동. 검색엔진이 새 주소로 바꿔 기억. 브라우저가 오래 캐시함', 'Permanent move. Search engines update the URL; browsers cache it for long'],
  [302, 'Found', '임시 이동. 로그인 뒤 돌려보내기 등에 흔함', 'Temporary redirect, common after login'],
  [303, 'See Other', 'POST 처리 뒤 결과 페이지를 GET으로 보라는 이동', 'After a POST, fetch the result page with GET'],
  [304, 'Not Modified', '캐시가 아직 유효함. 본문 없이 응답(ETag, If-Modified-Since)', 'Cached copy is still valid; no body (ETag, If-Modified-Since)'],
  [307, 'Temporary Redirect', '임시 이동, 메서드와 본문 유지(POST는 POST로)', 'Temporary redirect that keeps the method and body'],
  [308, 'Permanent Redirect', '영구 이동, 메서드와 본문 유지', 'Permanent redirect that keeps the method and body'],
  [400, 'Bad Request', '요청 형식 오류. JSON 문법, 필수 값 누락, 잘못된 쿼리 문자열', 'Malformed request: bad JSON, missing fields, invalid query string'],
  [401, 'Unauthorized', '인증 필요 또는 실패. 로그인 안 함, 토큰 만료·누락', 'Authentication missing or failed: not logged in, expired or missing token'],
  [403, 'Forbidden', '인증은 됐지만 권한 없음. nginx에서는 파일 권한, index 파일 없음(목록 보기 꺼짐), deny 규칙. Spring Security는 CSRF 토큰 누락도 403', 'Authenticated but not allowed. In nginx: file permissions, no index file with autoindex off, deny rules. Spring Security also returns 403 for a missing CSRF token'],
  [404, 'Not Found', '주소에 해당하는 자원 없음. 오타, root/alias 경로, SPA 새로고침(try_files 필요)', 'Nothing at that URL: typos, root/alias paths, SPA refresh (needs try_files)'],
  [405, 'Method Not Allowed', '그 주소에서 허용하지 않는 메서드. GET 전용에 POST 등. Allow 헤더에 허용 목록', 'Method not allowed at that URL; Allow lists the accepted ones'],
  [406, 'Not Acceptable', 'Accept 헤더가 원하는 형식으로 응답할 수 없음', 'Cannot answer in a format the Accept header wants'],
  [408, 'Request Timeout', '클라이언트가 요청을 너무 늦게 보냄', 'The client took too long to send the request'],
  [409, 'Conflict', '현재 상태와 충돌. 중복 가입, 동시 수정', 'Conflicts with current state: duplicate signup, concurrent edits'],
  [410, 'Gone', '영구 삭제됨. 404보다 확실하게 "다시 없음"을 알림', 'Permanently removed; a firmer "gone for good" than 404'],
  [411, 'Length Required', 'Content-Length 헤더 필요', 'Content-Length header required'],
  [412, 'Precondition Failed', 'If-Match 등 조건이 맞지 않음(낙관적 잠금)', 'A precondition such as If-Match failed (optimistic locking)'],
  [413, 'Content Too Large', '본문이 너무 큼. nginx client_max_body_size 기본값 1m, Spring은 spring.servlet.multipart.max-file-size', 'Body too large. nginx client_max_body_size defaults to 1m; Spring uses spring.servlet.multipart.max-file-size'],
  [414, 'URI Too Long', '주소가 너무 김. 긴 값은 쿼리 대신 POST 본문으로', 'URL too long; send large values in a POST body instead'],
  [415, 'Unsupported Media Type', 'Content-Type이 맞지 않음. JSON API에 form 형식으로 보낸 경우 등', 'Wrong Content-Type, e.g. form data sent to a JSON API'],
  [418, "I'm a teapot", '만우절 농담 RFC 2324에서 온 코드. 실제 의미 없음', 'From the April Fools RFC 2324; no real meaning'],
  [422, 'Unprocessable Content', '형식은 맞지만 값 검증 실패(이메일 형식, 범위 초과)', 'Well-formed but fails validation (email format, out of range)'],
  [425, 'Too Early', 'TLS 0-RTT 재전송 위험이 있어 처리 거부', 'Refused because a TLS 0-RTT request might be replayed'],
  [426, 'Upgrade Required', '다른 프로토콜로 바꿔야 함', 'The client must switch protocols'],
  [429, 'Too Many Requests', '요청 횟수 제한에 걸림. Retry-After 뒤에 다시. nginx limit_req는 기본 503이라 limit_req_status 429로 바꿈', 'Rate limited; retry after Retry-After. nginx limit_req returns 503 unless limit_req_status 429 is set'],
  [431, 'Request Header Fields Too Large', '헤더가 너무 큼. 쿠키가 쌓인 경우가 많음', 'Headers too large, often from piled-up cookies'],
  [444, 'No Response', 'nginx 전용. 응답 없이 연결을 끊음(return 444)', 'nginx only: closes the connection without a reply (return 444)', true],
  [451, 'Unavailable For Legal Reasons', '법적 이유로 차단', 'Blocked for legal reasons'],
  [499, 'Client Closed Request', 'nginx 로그 전용. 응답 전에 클라이언트가 끊음. 백엔드가 느린 신호일 때가 많음', 'nginx logs only: the client hung up before the reply, often a sign of a slow backend', true],
  [500, 'Internal Server Error', '서버 코드 오류. 애플리케이션 로그의 예외 스택부터 확인', 'Server-side bug; start with the exception stack in the app log'],
  [501, 'Not Implemented', '서버가 그 기능(메서드)을 지원하지 않음', 'The server does not support that method or feature'],
  [502, 'Bad Gateway', '프록시가 백엔드에서 올바른 응답을 못 받음. 앱이 꺼짐, 포트·주소 틀림, 앱이 응답 중 죽음', 'The proxy got no valid answer from the backend: app down, wrong port or address, app crashed mid-reply'],
  [503, 'Service Unavailable', '일시적으로 처리 불가. 과부하, 점검, 백엔드 전부 다운. Retry-After를 붙이기도 함', 'Temporarily unavailable: overload, maintenance, all backends down; may include Retry-After'],
  [504, 'Gateway Timeout', '백엔드 응답이 너무 늦음. nginx proxy_read_timeout 기본 60초, 느린 쿼리 확인', 'Backend too slow; nginx proxy_read_timeout defaults to 60s, check slow queries'],
  [505, 'HTTP Version Not Supported', '요청한 HTTP 버전을 지원하지 않음', 'HTTP version not supported'],
];

export const STATUS_CLASSES = ['1', '2', '3', '4', '5'];

export const searchStatus = (query, cls = '', lang = 'ko') => {
  const q = query.trim().toLowerCase();
  let rows = cls ? HTTP_STATUS.filter((s) => String(s[0])[0] === cls) : HTTP_STATUS;
  if (!q) return rows;
  if (/^\d{1,3}$/.test(q)) return rows.filter((s) => String(s[0]).startsWith(q));
  if (/^\dxx$/.test(q)) return rows.filter((s) => String(s[0])[0] === q[0]);
  rows = rows.filter((s) => [s[1], lang === 'en' ? s[3] : s[2]].some((x) => x.toLowerCase().includes(q)));
  return rows;
};
