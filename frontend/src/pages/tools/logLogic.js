// nginx(또는 Apache) combined 형식 접속 로그 분석. 모두 브라우저 안에서 계산한다.
// 형식: IP - 사용자 [시각] "메서드 경로 프로토콜" 상태 바이트 "리퍼러" "UA" [뒤에 붙은 값들]
const LINE = /^(\S+) \S+ (\S+) \[([^\]]+)\] "([^"\\]*(?:\\.[^"\\]*)*)" (\d{3}) (\d+|-)(?: "([^"\\]*(?:\\.[^"\\]*)*)" "([^"\\]*(?:\\.[^"\\]*)*)")?(.*)$/;
const MONTHS = { Jan: 0, Feb: 1, Mar: 2, Apr: 3, May: 4, Jun: 5, Jul: 6, Aug: 7, Sep: 8, Oct: 9, Nov: 10, Dec: 11 };
export const MAX_LINES = 200000;

/** 한 줄 → 객체 또는 null */
export const parseLine = (line) => {
  const m = LINE.exec(line);
  if (!m) return null;
  const [, ip, user, time, request, status, bytes, referer = '', ua = '', rest] = m;
  const parts = request.split(' ');
  const hasMethod = parts.length >= 2 && /^[A-Z]+$/.test(parts[0]);
  const method = hasMethod ? parts[0] : '';
  const target = hasMethod ? parts[1] : '';
  // 뒤에 붙은 숫자 중 소수점 있는 첫 값을 요청 시간으로 본다 ($request_time 0.123)
  const rt = /(?:^|\s)(?:rt=|request_time=)?(\d+\.\d{1,3})(?=\s|$)/.exec(rest || '');
  return {
    ip, user: user === '-' ? '' : user, time, minute: time.slice(0, 17), method,
    path: target.split('?')[0], status: Number(status), bytes: bytes === '-' ? 0 : Number(bytes),
    referer: referer === '-' ? '' : referer, ua, requestTime: rt ? Number(rt[1]) : null, raw: request,
  };
};

/** [시각 문자열] → Date (실패하면 null). 예: 19/Dec/2026:10:15:32 +0900 */
export const parseTime = (s) => {
  const m = /^(\d{2})\/(\w{3})\/(\d{4}):(\d{2}):(\d{2}):(\d{2}) ([+-])(\d{2})(\d{2})$/.exec(s);
  if (!m || !(m[2] in MONTHS)) return null;
  const off = (m[7] === '-' ? -1 : 1) * (Number(m[8]) * 60 + Number(m[9]));
  return new Date(Date.UTC(+m[3], MONTHS[m[2]], +m[1], +m[4], +m[5], +m[6]) - off * 60000);
};

const top = (map, n) => [...map.entries()].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1)).slice(0, n);
const inc = (map, k, by = 1) => map.set(k, (map.get(k) || 0) + by);
const BOT = /bot|crawl|spider|slurp|curl|wget|python|go-http|java\/|httpclient|headless|scan/i;

export const analyzeLog = (text, { topN = 10 } = {}) => {
  const lines = text.split(/\r?\n/);
  const truncated = lines.length > MAX_LINES;
  const status = new Map();
  const classes = { 2: 0, 3: 0, 4: 0, 5: 0, 1: 0 };
  const paths = new Map();
  const ips = new Map();
  const uas = new Map();
  const errPaths = new Map();
  const errMinutes = new Map();
  const methods = new Map();
  const slow = [];
  let total = 0;
  let parsed = 0;
  let bytes = 0;
  let bots = 0;
  let first = null;
  let last = null;
  const bad = [];
  for (const line of truncated ? lines.slice(0, MAX_LINES) : lines) {
    if (!line.trim()) continue;
    total++;
    const r = parseLine(line);
    if (!r) { if (bad.length < 3) bad.push(line.slice(0, 160)); continue; }
    parsed++;
    inc(status, r.status);
    classes[Math.floor(r.status / 100)] = (classes[Math.floor(r.status / 100)] || 0) + 1;
    if (r.path) inc(paths, r.path);
    if (r.method) inc(methods, r.method);
    inc(ips, r.ip);
    if (r.ua) inc(uas, r.ua);
    if (BOT.test(r.ua)) bots++;
    bytes += r.bytes;
    if (r.status >= 400) inc(errPaths, `${r.status} ${r.path || r.raw || '(빈 요청)'}`);
    if (r.status >= 500) inc(errMinutes, r.minute);
    if (r.requestTime != null) slow.push([r.requestTime, `${r.method} ${r.path}`.trim(), r.status, r.time]);
    const d = parseTime(r.time);
    if (d) { if (!first || d < first) first = d; if (!last || d > last) last = d; }
  }
  slow.sort((a, b) => b[0] - a[0]);
  return {
    total, parsed, truncated, bad, bytes, bots,
    first, last,
    classes,
    status: [...status.entries()].sort((a, b) => b[1] - a[1]),
    methods: top(methods, 8),
    paths: top(paths, topN),
    ips: top(ips, topN),
    uas: top(uas, 5),
    errors: top(errPaths, topN),
    errMinutes: [...errMinutes.entries()].sort((a, b) => b[1] - a[1]).slice(0, topN),
    slow: slow.slice(0, topN),
    hasRequestTime: slow.length > 0,
  };
};

export const formatBytes = (n) => {
  const u = ['B', 'KB', 'MB', 'GB', 'TB'];
  let i = 0;
  let v = n;
  while (v >= 1024 && i < u.length - 1) { v /= 1024; i++; }
  return `${i ? v.toFixed(1) : v} ${u[i]}`;
};
