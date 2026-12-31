// 체험 셸의 텍스트·작업 명령: cut, awk(자주 쓰는 형태), xargs, diff, lsof, crontab.
// awk 는 사용자가 친 글을 eval 하지 않고, 실무에서 쓰는 형태(-F, 조건, print 칸, 합계/개수 END)만 직접 해석한다.
// shell.js 의 createRockyShell 안에서 installText(ctx) 로 붙인다.

const str = (l) => (typeof l === 'string' ? l : Array.isArray(l) ? l.map((x) => x.t).join('') : l?.t ?? '');

/** "1,3", "2-", "-3", "1-3" → 칸 번호 판정 함수 */
const listSel = (spec) => {
  const parts = String(spec || '').split(',').map((p) => {
    const m = p.match(/^(\d*)-(\d*)$/);
    if (m) return [m[1] ? +m[1] : 1, m[2] ? +m[2] : Infinity];
    return [+p, +p];
  });
  if (parts.some(([a, b]) => !a || Number.isNaN(a) || Number.isNaN(b))) return null;
  return (i) => parts.some(([a, b]) => i >= a && i <= b);
};

// ---------- awk 의 작은 해석기 ----------
const splitFields = (line, fs) => (fs === ' ' ? line.trim().split(/\s+/).filter(Boolean) : line.split(fs.length === 1 ? fs : new RegExp(fs)));

const term = (raw, ctx) => {
  const t = raw.trim();
  if (/^".*"$/.test(t)) return t.slice(1, -1);
  if (t === 'NR') return ctx.NR;
  if (t === 'NF') return ctx.f.length;
  if (t === '$0') return ctx.line;
  if (t === '$NF') return ctx.f[ctx.f.length - 1] ?? '';
  let m = t.match(/^\$(\d+)(\s*\+\s*0)?$/);
  if (m) { const v = +m[1] === 0 ? ctx.line : ctx.f[+m[1] - 1] ?? ''; return m[2] ? parseFloat(v) || 0 : v; }
  m = t.match(/^\$\(NF-(\d+)\)$/);
  if (m) return ctx.f[ctx.f.length - 1 - +m[1]] ?? '';
  if (/^-?\d+(\.\d+)?$/.test(t)) return +t;
  if (/^[a-zA-Z_]\w*$/.test(t)) return ctx.vars[t] ?? '';
  // 칸·변수·숫자 두 개의 사칙연산 (평균 sum/NR, $3*$4)
  m = t.match(/^(\$?\w+(?:\.\d+)?)\s*([-+*/%])\s*(\$?\w+(?:\.\d+)?)$/);
  if (m) {
    const [a, b] = [m[1], m[3]].map((x) => parseFloat(term(x, ctx)) || 0);
    if ('/%'.includes(m[2]) && !b) throw new Error('awk: division by zero');
    const v = { '+': a + b, '-': a - b, '*': a * b, '/': a / b, '%': a % b }[m[2]];
    return Number.isInteger(v) ? v : +v.toPrecision(6);
  }
  throw new Error(`awk: 체험판이 모르는 식: ${t}`);
};

const asNum = (v) => (typeof v === 'number' ? v : /^\s*-?\d+(\.\d+)?/.test(v) ? parseFloat(v) : NaN);

const cond = (expr, ctx) => {
  const e = expr.trim();
  if (!e) return true;
  const ors = e.split('||');
  if (ors.length > 1) return ors.some((x) => cond(x, ctx));
  const ands = e.split('&&');
  if (ands.length > 1) return ands.every((x) => cond(x, ctx));
  if (e.startsWith('!')) return !cond(e.slice(1), ctx);
  let m = e.match(/^\/(.*)\/$/);
  if (m) return new RegExp(m[1]).test(ctx.line);
  m = e.match(/^(.+?)\s*(!~|~)\s*\/(.*)\/$/);
  if (m) { const ok = new RegExp(m[3]).test(String(term(m[1], ctx))); return m[2] === '~' ? ok : !ok; }
  m = e.match(/^(.+?)\s*(>=|<=|==|!=|>|<)\s*(.+)$/);
  if (m) {
    const a = term(m[1], ctx); const b = term(m[3], ctx);
    const na = asNum(a); const nb = asNum(b);
    const num = !Number.isNaN(na) && !Number.isNaN(nb) && !/^"/.test(m[3].trim());
    const x = num ? na : String(a); const y = num ? nb : String(b);
    return { '>': x > y, '<': x < y, '>=': x >= y, '<=': x <= y, '==': x === y, '!=': x !== y }[m[2]];
  }
  return !!term(e, ctx);
};

const printArgs = (args, ctx) => {
  if (!args.trim()) return ctx.line;
  // "a" $1 "b" 처럼 붙여 쓴 것은 이어 붙이고, 쉼표는 공백으로
  return args.split(/,(?=(?:[^"]*"[^"]*")*[^"]*$)/).map((part) => {
    const toks = part.match(/"[^"]*"|\$\(NF-\d+\)|\$\w+(\s*\+\s*0)?|[^\s"]+/g) || [];
    return toks.map((tk) => String(term(tk, ctx))).join('');
  }).join(' ');
};

/** 동작 { ... } 안: print, 변수 += / ++ 를 ; 로 */
const action = (body, ctx, out) => {
  for (const st of body.split(';').map((s) => s.trim()).filter(Boolean)) {
    let m = st.match(/^print\s*(.*)$/);
    if (m) { out.push(printArgs(m[1], ctx)); continue; }
    m = st.match(/^([a-zA-Z_]\w*)\s*\+=\s*(.+)$/);
    if (m) { ctx.vars[m[1]] = (asNum(ctx.vars[m[1]]) || 0) + (asNum(term(m[2], ctx)) || 0); continue; }
    m = st.match(/^([a-zA-Z_]\w*)\s*(\+\+)$/) || st.match(/^(\+\+)([a-zA-Z_]\w*)$/);
    if (m) { const k = m[1] === '++' ? m[2] : m[1]; ctx.vars[k] = (asNum(ctx.vars[k]) || 0) + 1; continue; }
    m = st.match(/^([a-zA-Z_]\w*)\s*=\s*(.+)$/);
    if (m) { ctx.vars[m[1]] = term(m[2], ctx); continue; }
    throw new Error(`awk: 체험판이 모르는 문장: ${st}`);
  }
};

/** 프로그램을 [패턴, 동작] 묶음으로 나눈다. BEGIN/END 포함 */
export const parseAwk = (prog) => {
  const rules = [];
  let s = prog.trim();
  while (s) {
    const brace = s.indexOf('{');
    if (brace < 0) { rules.push({ pat: s.trim(), body: null }); break; }
    const pat = s.slice(0, brace).trim();
    let depth = 0; let end = -1; let inStr = false;
    for (let i = brace; i < s.length; i++) {
      if (s[i] === '"') inStr = !inStr;
      if (inStr) continue;
      if (s[i] === '{') depth++;
      if (s[i] === '}' && --depth === 0) { end = i; break; }
    }
    if (end < 0) throw new Error('awk: syntax error: { 의 짝 } 이 없습니다');
    rules.push({ pat, body: s.slice(brace + 1, end) });
    s = s.slice(end + 1).trim();
  }
  return rules;
};

export const runAwk = (prog, lines, fs = ' ') => {
  const rules = parseAwk(prog);
  const out = [];
  const ctx = { NR: 0, f: [], line: '', vars: {} };
  for (const r of rules.filter((x) => x.pat === 'BEGIN')) action(r.body || '', ctx, out);
  const main = rules.filter((x) => x.pat !== 'BEGIN' && x.pat !== 'END');
  for (const line of lines) {
    ctx.NR++; ctx.line = line; ctx.f = splitFields(line, fs);
    for (const r of main) if (cond(r.pat, ctx)) { if (r.body === null) out.push(line); else action(r.body, ctx, out); }
  }
  for (const r of rules.filter((x) => x.pat === 'END')) action(r.body || '', ctx, out);
  return out;
};

// ---------- diff ----------
export const lineDiff = (a, b) => {
  const n = a.length; const m = b.length;
  const L = Array.from({ length: n + 1 }, () => new Array(m + 1).fill(0));
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) L[i][j] = a[i] === b[j] ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]);
  const ops = []; let i = 0; let j = 0;
  while (i < n && j < m) {
    if (a[i] === b[j]) { ops.push([' ', a[i]]); i++; j++; } else if (L[i + 1][j] >= L[i][j + 1]) { ops.push(['-', a[i]]); i++; } else { ops.push(['+', b[j]]); j++; }
  }
  while (i < n) ops.push(['-', a[i++]]);
  while (j < m) ops.push(['+', b[j++]]);
  return ops;
};

export function installText(ctx) {
  const { S, C, R, E, readInput, flagsOf, isRoot, curUser, exec, getNode, mkdirp, now } = ctx;
  if (getNode && !getNode(SAMPLE_LOG_PATH.split('/').filter(Boolean))) {
    // 연습 로그는 함수 정의보다 아래에 있어도 호출 시점엔 준비돼 있다 (모듈 최상위 선언)
    mkdirp(['var', 'log', 'sample']).children['access.log'] = { type: 'file', content: sampleAccessLog(), mode: '644', owner: 'root', mtime: now() };
  }

  C.cut = (a, stdin) => {
    let d = '\t'; let f = null; let c = null; const files = [];
    for (let i = 0; i < a.length; i++) {
      const x = a[i];
      if (x === '-d') d = a[++i] ?? '';
      else if (x.startsWith('-d')) d = x.slice(2);
      else if (x === '-f') f = a[++i];
      else if (x.startsWith('-f')) f = x.slice(2);
      else if (x === '-c') c = a[++i];
      else if (x.startsWith('-c')) c = x.slice(2);
      else files.push(x);
    }
    if (!f && !c) return E(['cut: you must specify a list of bytes, characters, or fields', "Try 'cut --help' for more information."]);
    if (d.length !== 1) return E('cut: the delimiter must be a single character');
    const sel = listSel(f || c);
    if (!sel) return E(`cut: invalid field value '${f || c}'`);
    const r = readInput(files, stdin, 'cut'); if (r.e) return E(r.e);
    return R(r.lines.map(str).map((l) => (c ? [...l].filter((_, i) => sel(i + 1)).join('') : l.includes(d) ? l.split(d).filter((_, i) => sel(i + 1)).join(d) : l)));
  };

  C.awk = (a, stdin) => {
    let fs = ' '; let prog = null; const files = [];
    for (let i = 0; i < a.length; i++) {
      const x = a[i];
      if (x === '-F') fs = a[++i] ?? ' ';
      else if (x.startsWith('-F')) fs = x.slice(2);
      else if (prog === null) prog = x;
      else files.push(x);
    }
    if (prog === null) return E(['usage: awk [-F fs] \'prog\' [file ...]']);
    if (fs === '\\t' || fs === 't') fs = '\t';
    const r = readInput(files, stdin, 'awk'); if (r.e) return E(r.e.replace(/^awk: cannot open '(.*)' for reading/, "awk: fatal: cannot open file `$1' for reading"));
    try {
      return R(runAwk(prog, r.lines.map(str), fs));
    } catch (e) {
      return E([e.message, '(체험 셸의 awk 는 -F, 조건, print 칸·문자열, 변수 += / ++, BEGIN·END 를 지원합니다)'], 2);
    }
  };

  C.xargs = (a, stdin) => {
    let rep = null; let per = 0; let nul = false; let i = 0;
    for (; i < a.length; i++) {
      if (a[i] === '-I') rep = a[++i];
      else if (a[i].startsWith('-I')) rep = a[i].slice(2);
      else if (a[i] === '-n') per = +a[++i];
      else if (/^-n\d+$/.test(a[i])) per = +a[i].slice(2);
      else if (a[i] === '-0') nul = true;
      else if (/^-[rt]$/.test(a[i])) continue;
      else break;
    }
    const cmd = a.slice(i).length ? a.slice(i) : ['echo'];
    const text = (stdin || []).map(str).join('\n');
    const items = (nul ? text.split('\0') : text.split(/\s+/)).map((x) => x.trim()).filter(Boolean);
    if (!items.length) return R();
    const groups = rep ? items.map((x) => [x]) : per > 0 ? Array.from({ length: Math.ceil(items.length / per) }, (_, k) => items.slice(k * per, k * per + per)) : [items];
    const out = []; const err = []; let code = 0;
    for (const g of groups.slice(0, 50)) {
      const args = rep ? cmd.map((w) => w.split(rep).join(g[0])) : [...cmd, ...g];
      const r = exec(args);
      out.push(...(r.out || [])); err.push(...(r.err || []));
      if (r.code) code = 123;
    }
    return { out, err, code };
  };

  C.diff = (a) => {
    const [fl, files] = flagsOf(a);
    if (files.length !== 2) return E(["diff: missing operand after '" + (files[0] || 'diff') + "'", "diff: Try 'diff --help' for more information."], 2);
    const ra = readInput([files[0]], null, 'diff'); if (ra.e) return E(`diff: ${files[0]}: No such file or directory`, 2);
    const rb = readInput([files[1]], null, 'diff'); if (rb.e) return E(`diff: ${files[1]}: No such file or directory`, 2);
    const ops = lineDiff(ra.lines, rb.lines);
    if (ops.every(([o]) => o === ' ')) return R();
    const out = [];
    if (fl.has('u')) {
      out.push({ t: `--- ${files[0]}`, c: 'dim' }, { t: `+++ ${files[1]}`, c: 'dim' }, { t: `@@ -1,${ra.lines.length} +1,${rb.lines.length} @@`, c: 'dim' });
      ops.forEach(([o, l]) => out.push(o === ' ' ? ` ${l}` : { t: `${o}${l}`, c: o === '+' ? 'diff-add' : 'diff-del' }));
    } else {
      ops.forEach(([o, l]) => { if (o !== ' ') out.push({ t: `${o === '-' ? '<' : '>'} ${l}`, c: o === '+' ? 'diff-add' : 'diff-del' }); });
    }
    return { out, err: [], code: 1 };
  };

  C.lsof = (a) => {
    if (!isRoot()) return R([{ t: '(일반 계정은 자기 프로세스만 보입니다. sudo lsof 로 실행하세요)', c: 'dim' }], 1);
    const head = 'COMMAND    PID   USER   FD   TYPE DEVICE SIZE/OFF NODE NAME';
    const pi = a.indexOf('-i');
    if (pi >= 0) {
      const want = (a[pi + 1] || '').replace(/^(tcp|udp)?:/i, '');
      const rows = C.ss(['-tulnp']).out.slice(1).map(str).filter((l) => /LISTEN|UNCONN/.test(l)).map((l) => {
        const m = l.match(/(\S+):(\d+)\s.*?\(\("([^"]+)",pid=(\d+)/) || l.match(/(\S+):(\d+)\s/);
        return m ? { addr: m[1], port: m[2], name: m[3] || '?', pid: m[4] || '?', udp: l.startsWith('udp') } : null;
      }).filter(Boolean).filter((x) => !want || x.port === want);
      if (!rows.length) return R([], 1);
      return R([head, ...rows.map((x) => `${x.name.padEnd(9).slice(0, 9)} ${String(x.pid).padStart(5)}   root    3u  IPv4  2${x.port}      0t0  ${x.udp ? 'UDP' : 'TCP'} ${x.addr === '0.0.0.0' || x.addr === '*' ? '*' : x.addr}:${x.port}${x.udp ? '' : ' (LISTEN)'}`)]);
    }
    if (a.includes('+L1')) return R([head, { t: '(지웠는데 아직 열려 있는 파일이 없습니다. 있다면 NAME 끝에 (deleted) 가 붙습니다)', c: 'dim' }]);
    const path = a.filter((x) => !x.startsWith('-') && !x.startsWith('+')).pop();
    if (path) return R([], 1);
    return R([head, 'systemd      1   root  cwd    DIR  253,0      235  128 /', 'sshd      1102   root    3u  IPv4  21102      0t0  TCP *:22 (LISTEN)', { t: '(체험판은 일부만 보여 줍니다. lsof -i :포트, lsof +L1, lsof /경로 를 써 보세요)', c: 'dim' }]);
  };

  // crontab: 계정마다 S.crontabs[user] 문자열
  C.crontab = (a, stdin) => {
    if (!S.crontabs) S.crontabs = {};
    let user = curUser();
    const ui = a.indexOf('-u');
    if (ui >= 0) {
      if (!isRoot()) return E('must be privileged to use -u');
      user = a[ui + 1];
      if (!user) return E('crontab: option requires an argument -- \'u\'');
    }
    const rest = a.filter((x, i) => !(ui >= 0 && (i === ui || i === ui + 1)));
    if (rest.includes('-l')) return S.crontabs[user] ? R(S.crontabs[user].split('\n')) : E(`no crontab for ${user}`);
    if (rest.includes('-r')) { if (!S.crontabs[user]) return E(`no crontab for ${user}`); delete S.crontabs[user]; return R(); }
    if (rest.includes('-e')) return R([{ t: '(체험판에는 편집기 화면이 없습니다. 이렇게 넣어 보세요)', c: 'dim' }, `crontab -l > /tmp/cron.txt; echo "0 2 * * * /root/backup.sh >> /var/log/backup.log 2>&1" >> /tmp/cron.txt; crontab /tmp/cron.txt`]);
    const src = rest[0];
    let text;
    if (src === '-') text = (stdin || []).map(str).join('\n');
    else if (src) { const r = readInput([src], null, 'crontab'); if (r.e) return E(`${src}: No such file or directory`); text = r.lines.join('\n'); } else return E(['crontab: usage error: file name or - (for stdin) must be specified', 'usage: crontab [-u user] [ -e | -l | -r ] [file]']);
    const lines = text.split('\n').map((l) => l.trim()).filter(Boolean);
    const bad = lines.find((l) => !l.startsWith('#') && !/^\w+=/.test(l) && !/^@(reboot|daily|hourly|weekly|monthly|yearly|annually)\s+\S/.test(l) && !/^(\S+\s+){5}\S/.test(l));
    if (bad) return E([`"-":1: bad minute`, 'errors in crontab file, can\'t install.', { t: `(형식: 분 시 일 월 요일 명령. 문제 줄: ${bad})`, c: 'dim' }]);
    S.crontabs[user] = lines.join('\n');
    return R();
  };
}

// ---------- 연습용 웹 접속 로그 (/var/log/sample/access.log) ----------
// 문서용 주소(192.0.2.x, 198.51.100.x, 203.0.113.x)만 쓴다. 203.0.113.77 이 wp-login.php 를 두드리고, /api/order 가 가끔 500.
export const SAMPLE_LOG_PATH = '/var/log/sample/access.log';
export const sampleAccessLog = () => {
  let seed = 20261226;
  const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
  const pick = (arr) => arr[Math.floor(rnd() * arr.length)];
  const users = ['192.0.2.10', '192.0.2.11', '192.0.2.25', '198.51.100.4', '198.51.100.23', '198.51.100.40', '203.0.113.9', '192.0.2.31'];
  const pages = [['/', 200], ['/', 200], ['/learn', 200], ['/playbook', 200], ['/api/products', 200], ['/api/products', 200], ['/static/app.js', 200], ['/static/app.css', 200], ['/favicon.ico', 200], ['/api/cart', 200], ['/old-page', 404]];
  const ua = ['"Mozilla/5.0 (Windows NT 10.0; Win64; x64)"', '"Mozilla/5.0 (iPhone; CPU iPhone OS 17_0)"', '"curl/7.76.1"'];
  const out = [];
  for (let i = 0; i < 240; i++) {
    const sec = 36000 + i * 15;
    const t = `26/Dec/2026:${String(Math.floor(sec / 3600)).padStart(2, '0')}:${String(Math.floor(sec / 60) % 60).padStart(2, '0')}:${String(sec % 60).padStart(2, '0')} +0900`;
    let ip; let method = 'GET'; let path; let st; let agent = pick(ua);
    if (i % 4 === 1 && i > 60 && i < 200) { ip = '203.0.113.77'; method = 'POST'; path = pick(['/wp-login.php', '/wp-login.php', '/xmlrpc.php', '/.env']); st = 404; agent = '"python-requests/2.31"'; } else if (i % 23 === 7) { ip = pick(users); method = 'POST'; path = '/api/order'; st = 500; } else { ip = pick(users); [path, st] = pick(pages); if (path === '/api/cart' && rnd() < 0.3) { method = 'POST'; } }
    const size = st === 404 ? 153 : st === 500 ? 287 : 300 + Math.floor(rnd() * 9000);
    out.push(`${ip} - - [${t}] "${method} ${path} HTTP/1.1" ${st} ${size} "-" ${agent}`);
  }
  return out.join('\n');
};

/** tar: c(묶기)·t(목록)·x(풀기), z·j·J·v·f, -C 폴더. 묶음 파일 노드의 archive 에 [경로, 노드 복사본] 을 담는다 */
export function installTar(ctx) {
  const { C, R, E, getNode, resolve, mkdirp, now, canRead, curUser } = ctx;
  const clone = (n) => JSON.parse(JSON.stringify(n));
  const sizeOf = (n) => (n.type === 'dir' ? Object.values(n.children || {}).reduce((s, x) => s + sizeOf(x), 0) : n.size || (n.content || '').length);
  const walk = (node, rel, out) => {
    out.push([rel + (node.type === 'dir' ? '/' : ''), node]);
    if (node.type === 'dir') Object.keys(node.children || {}).sort().forEach((k) => walk(node.children[k], `${rel}/${k}`, out));
  };
  C.tar = (a) => {
    let mode = null; let v = false; let file = null; let dir = null; const paths = [];
    const args = [...a];
    if (args[0] && /^[a-zA-Z]+$/.test(args[0]) && /[ctx]/.test(args[0])) args[0] = `-${args[0]}`; // tar czf 처럼 - 없이
    for (let i = 0; i < args.length; i++) {
      const x = args[i];
      if (x === '-C') { dir = args[++i]; continue; }
      if (/^--/.test(x)) continue;
      if (/^-[a-zA-Z]+$/.test(x)) {
        for (const ch of x.slice(1)) {
          if ('ctx'.includes(ch)) mode = ch;
          else if (ch === 'v') v = true;
          else if (ch === 'f') file = args[++i];
        }
        continue;
      }
      paths.push(x);
    }
    if (!mode) return E(["tar: You must specify one of the '-Acdtrux', '--delete' or '--test-label' options", "Try 'tar --help' or 'tar --usage' for more information."], 2);
    if (!file) return E('tar: Refusing to read archive contents from terminal (missing -f option?)', 2);
    const fileParts = resolve(file);
    if (mode === 'c') {
      if (!paths.length) return E('tar: Cowardly refusing to create an empty archive', 2);
      const entries = []; const err = []; const out = [];
      let stripped = false;
      for (const p of paths) {
        const n = getNode(resolve(dir && !p.startsWith('/') ? `${dir.replace(/\/$/, '')}/${p}` : p));
        if (!n) { err.push(`tar: ${p}: Cannot stat: No such file or directory`); continue; }
        if (!canRead(n)) { err.push(`tar: ${p}: Cannot open: Permission denied`); continue; }
        if (p.startsWith('/')) stripped = true;
        const list = []; walk(n, p.replace(/^\/+/, '').replace(/\/+$/, ''), list);
        list.forEach(([rel, node]) => { entries.push([rel, node.type === 'dir' ? { ...clone(node), children: {} } : clone(node)]); if (v) out.push(rel); });
      }
      if (!entries.length) return { out: [], err: [...err, 'tar: Exiting with failure status due to previous errors'], code: 2 };
      const parent = mkdirp(fileParts.slice(0, -1));
      parent.children[fileParts[fileParts.length - 1]] = { type: 'file', content: '', archive: entries, size: Math.max(512, Math.round(entries.reduce((s, [, n]) => s + sizeOf(n), 0) * 0.3)), mode: '644', owner: curUser(), mtime: now() };
      return { out, err: [...(stripped ? ["tar: Removing leading `/' from member names"] : []), ...err], code: err.length ? 2 : 0 };
    }
    const arc = getNode(fileParts);
    if (!arc) return E([`tar: ${file}: Cannot open: No such file or directory`, 'tar: Error is not recoverable: exiting now'], 2);
    if (!arc.archive) return E(['tar: This does not look like a tar archive', 'tar: Exiting with failure status due to previous errors'], 2);
    if (mode === 't') {
      return R(arc.archive.map(([rel, n]) => (v ? `${n.type === 'dir' ? 'd' : '-'}rw-r--r-- ${n.owner || 'root'}/${n.owner || 'root'} ${String(sizeOf(n)).padStart(8)} 2026-12-26 10:00 ${rel}` : rel)));
    }
    // x: 지금 폴더(또는 -C) 아래에 다시 만든다
    const base = dir ? resolve(dir) : resolve('.');
    if (dir && !getNode(base)) return E(`tar: ${dir}: Cannot open: No such file or directory`, 2);
    const out = [];
    for (const [rel, n] of arc.archive) {
      const parts = [...base, ...rel.replace(/\/$/, '').split('/').filter(Boolean)];
      if (n.type === 'dir') mkdirp(parts);
      else mkdirp(parts.slice(0, -1)).children[parts[parts.length - 1]] = clone(n);
      if (v) out.push(rel);
    }
    return R(out);
  };
}
