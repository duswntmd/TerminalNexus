// 오류 문구 사전: 내용 형식, 붙여 넣은 로그에서 찾기, 사이트 안 연결을 확인한다.
// 실행: node scripts/errors-test.mjs
import fs from 'fs';
import { ERRORS, ERROR_CATS } from '../src/content/errors.js';
import { matchLine, matchLog, similarErrors } from '../src/content/errorMatch.js';
import { errorMetaDesc, siteLink } from '../src/content/errorLinks.js';
import { runnableInShell, usedIn } from '../src/content/commandRefs.js';
import { SHELL_COMMANDS } from '../src/content/shellCommands.js';
import { createRockyShell } from '../src/lib/rocky/shell.js';
import { buildIndex, search } from '../src/content/searchIndex.js';

const load = (l) => JSON.parse(fs.readFileSync(new URL(`../src/locales/${l}.json`, import.meta.url), 'utf8'));
const ko = load('ko'); const en = load('en');
const at = (o, key) => key.split('.').reduce((x, k) => (x == null ? undefined : x[k]), o);
const t = (key) => at(ko, key) ?? key;

let pass = 0; let fail = 0;
const check = (ok, label) => { if (ok) pass++; else { fail++; console.log('실패:', label); } };
const slugs = (text) => matchLog(text).map((f) => f.e.slug).join();

const cats = new Set(ERROR_CATS.map(([k]) => k));
const seen = new Set();
const PRIVATE = /\b(10\.\d+\.\d+\.\d+|172\.(1[6-9]|2\d|3[01])\.\d+\.\d+|192\.168\.\d+\.\d+)\b/;
const pairs = (l, min) => Array.isArray(l) && l.length >= min && l.every((x) => x.length === 2);
for (const e of ERRORS) {
  check(/^[a-z0-9]+(-[a-z0-9]+)*$/.test(e.slug) && !seen.has(e.slug), `${e.slug}: 주소 형식·중복`); seen.add(e.slug);
  check(cats.has(e.cat), `${e.slug}: 분류`);
  check(e.ko.length >= 10 && /[.)]$/.test(e.ko), `${e.slug}: 한 줄 뜻`);
  check(e.mean.length >= 50 && e.tip.length >= 40, `${e.slug}: 풀이·주의점 길이`);
  check(pairs(e.causes, 2) && e.causes.every(([c, h]) => c && h), `${e.slug}: 원인마다 가르는 법`);
  check(pairs(e.checks, 2) && e.checks.every(([c, d]) => c && d), `${e.slug}: 확인 명령 2개 이상`);
  check(pairs(e.fix, 1) && e.fix.every(([d]) => d) && e.fix.some(([, c]) => c), `${e.slug}: 고치는 순서`);
  check(e.re.every((r) => !r.global && !r.sticky), `${e.slug}: 규칙에 g·y 없음 (부를 때마다 결과가 달라짐)`);
  check(matchLine(e.msg).some((x) => x.slug === e.slug), `${e.slug}: 대표 문구로 찾음`);
  for (const s of e.sample) for (const line of s.split('\n')) check(slugs(line) === e.slug, `${e.slug}: 예문 "${line.slice(0, 60)}" → ${slugs(line)}`);
  for (const s of [e.mean, e.tip, ...e.causes.flat(), ...e.checks.map((c) => c[1]), ...e.fix.map((f) => f[0])]) check((s.match(/`/g) || []).length % 2 === 0, `${e.slug}: \` 짝 "${s.slice(0, 40)}"`);
  check(e.links.length > 0 && e.links.every(siteLink), `${e.slug}: 없는 링크 ${e.links.filter((l) => !siteLink(l))}`);
  check(e.see.length > 0 && e.see.every((s) => s !== e.slug && ERRORS.some((x) => x.slug === s)), `${e.slug}: 함께 보는 문구 ${e.see}`);
  check((e.over || []).every((s) => ERRORS.some((x) => x.slug === s)), `${e.slug}: over ${e.over}`);
  const all = JSON.stringify(e);
  check(!PRIVATE.test(all) && !/tnhub\.kr/.test(all), `${e.slug}: 사설 IP·사이트 주소 없음`);
  const d = errorMetaDesc(e); check(d.length >= 50 && d.length <= 160, `${e.slug}: 검색 설명 길이 ${d.length}`);
}

// 좁은 문구가 넓은 문구를 가린다
check(slugs('user@192.0.2.1: Permission denied (publickey).') === 'ssh-permission-denied-publickey', 'publickey 는 파일 권한과 구분');
check(slugs('user@192.0.2.1: Permission denied (publickey,password).') === 'ssh-permission-denied-publickey', '여러 방식');
check(slugs('Permission denied, please try again.') === 'permission-denied', '그냥 Permission denied');
check(slugs('connect() to 127.0.0.1:8080 failed (13: Permission denied) while connecting to upstream') === 'nginx-permission-denied-13', 'SELinux 502 는 13 으로');
check(slugs('NO SPACE LEFT ON DEVICE') === 'no-space-left-on-device', '대소문자 무시');
check(slugs('정상 로그\nGET / 200\n') === '' && slugs('') === '', '오류가 없으면 비어 있음');

// 여러 줄 로그: 나온 순서, 줄 번호, 횟수
const log = matchLog('시작\r\nwrite: No space left on device\r\nwrite: No space left on device\r\nJob for app.service failed because the control process exited with error code.');
check(log.map((f) => f.e.slug).join() === 'no-space-left-on-device,systemd-job-failed', '나온 순서대로');
check(log[0].no === 2 && log[0].count === 2 && !/\r/.test(log[0].line), '줄 번호·횟수·CRLF');
const long = matchLog(`${'x\n'.repeat(5000)}Connection refused`);
check(long[0]?.no === 5001, '긴 로그는 끝부분을 보고 줄 번호는 그대로');
{
  const big = `${'a '.repeat(50000)}\n`.repeat(60) + '\\r '.repeat(30000); const s = Date.now(); matchLog(big); similarErrors(big);
  const ms = Date.now() - s; check(ms < 1500, `큰 글도 빨리 끝남 (${ms}ms)`);
}

// 비슷한 문구
check(similarErrors('no space').some((e) => e.slug === 'no-space-left-on-device'), '짧게 쳐도 찾음');
check(similarErrors('포트').some((e) => e.slug === 'address-already-in-use'), '한국어 낱말로도 찾음');
check(similarErrors('device left space').some((e) => e.slug === 'no-space-left-on-device'), '낱말 순서가 달라도');
check(similarErrors('qwerty zxcvb').length === 0 && similarErrors('!!').length === 0, '모르는 말은 빈 결과');

// 확인 명령을 실습 셸에서 치면 command not found 가 아니다
{
  const sh = createRockyShell({ user: 'tester' }); sh.exec('sudo -i'); let n = 0;
  for (const e of ERRORS) for (const [cmd] of e.checks) {
    if (!runnableInShell(cmd, SHELL_COMMANDS)) continue;
    n++;
    const out = sh.exec(cmd).lines.map((l) => (typeof l === 'string' ? l : Array.isArray(l) ? l.map((x) => x.t).join('') : l.t)).join('\n');
    check(!/command not found|syntax error/.test(out), `${e.slug}: 셸에서 "${cmd}" → ${out.slice(0, 80)}`);
    if (sh.isPending?.()) { check(false, `${e.slug}: "${cmd}" 뒤에 입력을 기다림`); sh.cancel(); }
  }
  check(n >= 60, `셸에서 쳐 볼 수 있는 확인 명령 ${n}개`);
}

// 사이트 검색·명령어 사전·문구
const index = buildIndex(t);
check(search(index, 'No space left on device')[0]?.path === '/errors/no-space-left-on-device', '사이트 검색 첫 결과');
check(search(index, 'lvextend')[0]?.path === '/commands/lvextend', '명령 이름 검색은 여전히 명령어 사전이 먼저');
check(usedIn('df', { ERRORS }).errors.length >= 1, '명령어 사전에서 오류 문구로 연결');
for (const k of Object.keys(ko.errors)) check(en.errors[k], `영어 문구 errors.${k}`);
for (const k of ['nav.errors.name', 'nav.errors.desc', 'search.type_error', 'my.kind_error', 'commands.ref_error']) check(at(ko, k) && at(en, k), `문구 ${k}`);

console.log(`오류 문구 사전 ${ERRORS.length}개: ${pass} 통과, ${fail} 실패`);
if (fail) process.exit(1);
