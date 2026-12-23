// 접속 로그 분석기(src/pages/tools/logLogic.js) 확인. 실행: node scripts/log-test.mjs
import { analyzeLog, parseLine, parseTime, formatBytes } from '../src/pages/tools/logLogic.js';

let pass = 0;
let fail = 0;
const check = (ok, label) => { if (ok) pass++; else { fail++; console.log('실패:', label); } };

const L1 = '203.0.113.5 - - [19/Dec/2026:10:15:32 +0900] "GET /api/health?x=1 HTTP/1.1" 200 15 "-" "curl/8.5.0"';
const r = parseLine(L1);
check(r && r.ip === '203.0.113.5' && r.method === 'GET' && r.path === '/api/health' && r.status === 200 && r.bytes === 15, '기본 줄');
check(r.ua === 'curl/8.5.0' && r.referer === '' && r.minute === '19/Dec/2026:10:15', 'UA·분');
check(parseTime(r.time).toISOString() === '2026-12-19T01:15:32.000Z', '시각 (KST → UTC)');

const L2 = '198.51.100.7 - alice [19/Dec/2026:10:16:01 +0900] "POST /api/login HTTP/2.0" 502 0 "https://example.com/a \\"q\\"" "Mozilla/5.0" 1.502 1.500';
const r2 = parseLine(L2);
check(r2 && r2.user === 'alice' && r2.status === 502 && r2.requestTime === 1.502, `요청 시간·이스케이프 따옴표 ${JSON.stringify(r2)}`);
check(r2.referer === 'https://example.com/a \\"q\\"', '리퍼러');

const L3 = '192.0.2.1 - - [19/Dec/2026:10:16:05 +0900] "\\x16\\x03\\x01" 400 157 "-" "-"';
const r3 = parseLine(L3);
check(r3 && r3.status === 400 && r3.method === '' && r3.path === '', 'TLS 잡음 줄');
check(parseLine('203.0.113.5 - - [19/Dec/2026:10:15:32 +0900] "GET / HTTP/1.1" 304 -') !== null, 'common 형식(UA 없음)');
check(parseLine('garbage line') === null, '못 읽는 줄');

const text = [L1, L2, L3, L1.replace('/api/health?x=1', '/'), L2.replace('10:16:01', '10:16:40'), '', 'bad'].join('\n');
const a = analyzeLog(text);
check(a.total === 6 && a.parsed === 5 && a.bad.length === 1, `줄 수 ${a.total}/${a.parsed}`);
check(a.classes[2] === 2 && a.classes[4] === 1 && a.classes[5] === 2, '상태 분류');
check(a.errMinutes[0][0] === '19/Dec/2026:10:16' && a.errMinutes[0][1] === 2, '분당 5xx');
check(a.errors[0][0] === '502 /api/login' && a.errors[0][1] === 2, '오류 경로');
check(a.ips[0][1] === 2 && a.bots === 2, `IP·봇 ${a.bots}`);
check(a.hasRequestTime && a.slow[0][0] === 1.502, '느린 요청');
check(a.last - a.first === 68000, '기간');
check(formatBytes(0) === '0 B' && formatBytes(1536) === '1.5 KB' && formatBytes(5 * 1024 ** 3) === '5.0 GB', '바이트 표시');

// 큰 입력도 빠르게
const big = Array.from({ length: 50000 }, (_, i) => L1.replace('203.0.113.5', `203.0.113.${i % 250}`)).join('\n');
const t0 = Date.now();
const b = analyzeLog(big);
check(b.parsed === 50000 && Date.now() - t0 < 3000, `5만 줄 ${Date.now() - t0}ms`);

console.log(`log-test: 통과 ${pass}, 실패 ${fail}`);
process.exit(fail ? 1 : 0);
