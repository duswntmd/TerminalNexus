// 체험 셸의 셸 스크립트 해석기: if/elif/else, case, for, while/until, 함수(local·return), $1·$#·"$@", $(( )), [ ]·[[ ]], read(반복문 입력), set -e, exit, break/continue.
// 사용자가 친 글을 자바스크립트로 실행(eval)하지 않고 문장 단위로 나눠 shell.js 의 run() 에 넘긴다.
// { } 묶음은 함수 정의에서만 쓸 수 있다.

const MAX_STEPS = 2000;
class SyntaxErr extends Error { constructor(msg, line, incomplete = false) { super(msg); this.line = line; this.incomplete = incomplete; } }

/** 따옴표·$( )·(( )) 안을 건드리지 않고 문장(; 와 줄바꿈)으로 나눈다 → [{ s, line, here }] */
export function splitStatements(text) {
  const out = []; let cur = ''; let q = null; let depth = 0; let line = 1; let start = 1; let heres = [];
  const push = () => { if (cur.trim()) out.push({ s: cur.trim(), line: start, here: null }); cur = ''; };
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (!cur.trim() && !/\s/.test(c)) start = line;
    if (c === '\n') line++;
    if (q) { cur += c; if (c === '\\' && q === '"' && i + 1 < text.length) cur += text[++i]; else if (c === q) q = null; continue; }
    if (c === '\\') { if (text[i + 1] === '\n') { i++; line++; cur += ' '; } else { cur += c + (text[i + 1] ?? ''); i++; } continue; }
    if (c === "'" || c === '"') { q = c; cur += c; continue; }
    if (c === '(') depth++;
    if (c === ')' && depth) depth--;
    if (depth) { cur += c; continue; }
    if (c === '#' && (!cur || /\s$/.test(cur))) { while (i + 1 < text.length && text[i + 1] !== '\n') i++; continue; }
    if (c === '<' && text[i + 1] === '<' && text[i + 2] !== '<') {
      const m = text.slice(i).match(/^<<(-?)\s*(['"]?)(\w+)\2/);
      if (m) { heres.push({ tab: !!m[1], quoted: !!m[2], end: m[3] }); i += m[0].length - 1; cur += ' '; continue; }
    }
    if (c === '\n' && heres.length) {
      const stmtHere = []; let rest = text.slice(i + 1);
      for (const h of heres) {
        const body = []; let closed = false;
        while (rest.length) {
          const n = rest.indexOf('\n'); const l0 = n < 0 ? rest : rest.slice(0, n); rest = n < 0 ? '' : rest.slice(n + 1); line++;
          const l = h.tab ? l0.replace(/^\t+/, '') : l0;
          if (l === h.end) { closed = true; break; }
          body.push(l);
        }
        if (!closed) throw new SyntaxErr(`here-document 가 '${h.end}' 로 끝나지 않았어요`, line);
        stmtHere.push({ body, quoted: h.quoted });
      }
      heres = []; push(); out[out.length - 1].here = stmtHere[stmtHere.length - 1];
      text = text.slice(0, i + 1) + rest; continue;
    }
    if (c === '\n') { if (/(&&|\|\||\|)\s*$/.test(cur)) { cur += ' '; continue; } push(); continue; }
    if (c === ';') { if (text[i + 1] === ';') { push(); out.push({ s: ';;', line, here: null }); i++; } else push(); continue; }
    cur += c;
  }
  if (q || depth) { const e = new SyntaxErr(`unexpected EOF while looking for matching \`${q || ')'}'`, start); e.before = out; throw e; }
  if (/(&&|\|\||\|)\s*$/.test(cur)) throw new SyntaxErr('syntax error: unexpected end of file', line, true);
  push();
  return out;
}

/** 한 문장을 && 와 || 로 나눈다 → [[앞 연산자, 글]] */
export function splitAndOr(s) {
  const out = []; let cur = ''; let q = null; let depth = 0; let br = 0; let op = '';
  for (let i = 0; i < s.length; i++) {
    const c = s[i]; const two = s.slice(i, i + 2);
    if (q) { cur += c; if (c === '\\' && q === '"') cur += s[++i] ?? ''; else if (c === q) q = null; continue; }
    if (c === '\\') { cur += c + (s[++i] ?? ''); continue; }
    if (c === "'" || c === '"') { q = c; cur += c; continue; }
    if (c === '(') depth++;
    if (c === ')' && depth) depth--;
    if (two === '[[' && !cur.trim().replace(/^!\s*/, '')) br = 1;
    if (br && two === ']]') { br = 0; cur += two; i++; continue; }
    if (!depth && !br && (two === '&&' || two === '||')) { out.push([op, cur.trim()]); cur = ''; op = two; i++; continue; }
    cur += c;
  }
  out.push([op, cur.trim()]);
  return out;
}

/** 문장 목록 → 구조 (cmd · if · while · for) */
export function parseScript(text) {
  const toks = []; let cutErr = null; let stmts;
  try { stmts = splitStatements(text); } catch (e) { if (!e.before) throw e; cutErr = e; stmts = e.before; }
  let expectPat = false; let needBrace = false; let caseDepth = 0;
  const NAME = '[A-Za-z_][\\w-]*';
  const FUNC = new RegExp(`^(?:function\\s+(${NAME})\\s*(?:\\(\\s*\\))?|(${NAME})\\s*\\(\\s*\\))\\s*(\\{(?=\\s|$))?\\s*([\\s\\S]*)$`);
  stmts.forEach(({ s: raw, line, here }) => {
    let s = raw;
    for (;;) {
      if (needBrace) {
        const b = s.match(/^\{(?=\s|$)\s*([\s\S]*)$/);
        if (!b) throw new SyntaxErr(`syntax error near unexpected token \`${s.split(/\s/)[0]}'`, line);
        needBrace = false; s = b[1]; if (!s) return; continue;
      }
      if (expectPat) {
        let m = s.match(/^esac(?=[\s<>|;]|$)\s*([\s\S]*)$/);
        if (m) { expectPat = false; caseDepth--; toks.push({ kw: 'esac', line, rest: m[1] }); return; }
        m = s.match(/^\(?\s*([^()]*?)\s*\)\s*([\s\S]*)$/);
        if (!m || !m[1]) throw new SyntaxErr(`syntax error near unexpected token \`${s.split(/\s/)[0]}'`, line);
        expectPat = false; toks.push({ kw: 'pat', line, pats: m[1], text: `${m[1]})` }); s = m[2]; if (!s) return; continue;
      }
      if (s === ';;') { toks.push({ kw: ';;', line }); expectPat = true; return; }
      let c = s.match(/^case\s+([\s\S]+?)\s+in(?:\s+([\s\S]*))?$/);
      if (c) { toks.push({ kw: 'case', line, word: c[1] }); expectPat = true; caseDepth++; s = c[2] || ''; if (!s) return; continue; }
      if (/^case(\s|$)/.test(s)) throw new SyntaxErr(`syntax error near \`${s}' (case 낱말 in 형태로 써요)`, line);
      c = s.match(/^esac(?=[\s<>|]|$)\s*([\s\S]*)$/);
      if (c) { caseDepth--; toks.push({ kw: 'esac', line, rest: c[1] }); return; }
      // case 안에서 ;; 없이 다음 패턴이 오면 bash 처럼 문법 오류
      if (caseDepth > 0 && /^\(?\s*[^\s()"'|;]+(?:\s*\|\s*[^\s()"'|;]+)*\s*\)(?=\s|$)/.test(s)) throw new SyntaxErr("syntax error near unexpected token `)' (앞 갈래의 ;; 를 빠뜨렸어요)", line);
      c = s.match(FUNC);
      if (c && (c[3] || !c[4])) { toks.push({ kw: 'func', line, name: c[1] || c[2] }); if (!c[3]) { needBrace = true; return; } s = c[4]; if (!s) return; continue; }
      if (c) throw new SyntaxErr('체험 셸은 { } 로 감싼 함수 정의만 지원해요. 예: hello() { echo hi; }', line);
      c = s.match(/^\}(?=[\s<>|]|$)\s*([\s\S]*)$/);
      if (c) { toks.push({ kw: '}', line, rest: c[1] }); return; }
      if (s === '{' || /^\{\s/.test(s)) throw new SyntaxErr('체험 셸은 { } 묶음을 함수 정의에서만 지원해요', line);
      let m = s.match(/^(then|do|else|if|elif|while|until)(?=\s|$)\s*([\s\S]*)$/);
      if (m) { toks.push({ kw: m[1], line }); s = m[2]; if (!s) return; continue; }
      m = s.match(/^(fi|done)(?=[\s<>|]|$)\s*([\s\S]*)$/);
      if (m) { toks.push({ kw: m[1], line, rest: m[2] }); return; }
      if (/^for(\s|\(\()/.test(s)) { toks.push({ kw: 'for', line, s }); return; }
      m = s.match(/^([\s\S]*[^|])\|\s*(while|until)\s+([\s\S]+)$/);
      if (m) { toks.push({ kw: m[2], line, input: m[1].trim() }); s = m[3]; continue; }
      toks.push({ s, line, here }); return;
    }
  });
  let i = 0;
  const near = (t) => new SyntaxErr(`syntax error near unexpected token \`${t.text || t.kw}'`, t.line);
  const eof = () => new SyntaxErr('syntax error: unexpected end of file', text.split('\n').length, true);
  const block = (ends, list = [], allowEmpty = false) => {
    for (;;) {
      const t = toks[i];
      if (!t) { if (ends.length) throw eof(); return { list }; }
      if (t.kw && ends.includes(t.kw)) { if (!list.length && !allowEmpty) throw near(t); i++; return { list, end: t }; }
      i++;
      if (!t.kw) { list.push({ type: 'cmd', ...t }); continue; }
      if (t.kw === 'if') {
        const node = { type: 'if', line: t.line, branches: [], other: null };
        for (;;) {
          const cond = block(['then']).list; const b = block(['elif', 'else', 'fi']);
          node.branches.push({ cond, body: b.list });
          if (b.end.kw === 'elif') continue;
          if (b.end.kw === 'else') { const e = block(['fi']); node.other = e.list; node.rest = e.end.rest; } else node.rest = b.end.rest;
          break;
        }
        list.push(node);
      } else if (t.kw === 'while' || t.kw === 'until') {
        const cond = block(['do']).list; const b = block(['done']);
        list.push({ type: 'while', until: t.kw === 'until', line: t.line, cond, body: b.list, rest: b.end.rest, input: t.input });
      } else if (t.kw === 'for') {
        const c = t.s.match(/^for\s*\(\(([^;]*);([^;]*);([\s\S]*)\)\)$/);
        const w = t.s.match(/^for\s+([A-Za-z_]\w*)(?:\s+in(?:\s+([\s\S]*))?)?$/);
        if (!c && !w) throw new SyntaxErr(`syntax error near \`${t.s}'`, t.line);
        if (!toks[i]) throw eof();
        if (toks[i].kw !== 'do') throw new SyntaxErr(`syntax error near unexpected token \`${toks[i].kw || toks[i].s.split(/\s/)[0]}'`, toks[i].line);
        i++;
        const b = block(['done']);
        list.push({ type: 'for', line: t.line, c: c && c.slice(1, 4), name: w?.[1], words: w && / in(\s|$)/.test(t.s) ? w[2] || '' : null, body: b.list, rest: b.end.rest });
      } else if (t.kw === 'case') {
        const node = { type: 'case', line: t.line, word: t.word, items: [] };
        for (;;) {
          const p = toks[i]; if (!p) throw eof();
          if (p.kw === 'esac') { i++; node.rest = p.rest; break; }
          if (p.kw !== 'pat') throw near(p);
          i++; const b = block([';;', 'esac'], [], true);
          node.items.push({ pats: p.pats, body: b.list });
          if (b.end.kw === 'esac') { node.rest = b.end.rest; break; }
        }
        list.push(node);
      } else if (t.kw === 'func') {
        const b = block(['}']);
        list.push({ type: 'func', line: t.line, name: t.name, body: b.list, rest: b.end.rest });
      } else throw near(t);
    }
  };
  // 진짜 bash 처럼 문법 오류가 나온 곳 앞까지는 실행할 수 있게 완성된 문장(done)을 오류에 담는다
  const main = [];
  try {
    const list = block([], main).list;
    if (cutErr) throw cutErr;
    return list;
  } catch (e) { e.done = main; throw e; }
}

/** $(( )) 와 (( )): 정수 계산. get/set 으로 변수를 읽고 쓴다 */
export function arith(src, get, set) {
  const toks = src.match(/\d+|[A-Za-z_]\w*|\+\+|--|\*\*|[-+*/%]=|[<>=!]=|&&|\|\||[-+*/%()<>=!]|\S/g) || [];
  let i = 0;
  const bad = () => { throw new Error(`${src.trim()}: syntax error: operand expected`); };
  const num = (n) => { const v = String(get(n)).trim(); return /^-?\d+$/.test(v) ? parseInt(v, 10) : 0; };
  const isName = (t) => /^[A-Za-z_]\w*$/.test(t || '');
  const atom = () => {
    const t = toks[i++];
    if (t === undefined) return bad();
    if (/^\d+$/.test(t)) return parseInt(t, 10);
    if (t === '(') { const v = tern(); if (toks[i++] !== ')') bad(); return v; }
    if (t === '-') return -atom();
    if (t === '+') return atom();
    if (t === '!') return atom() ? 0 : 1;
    if ((t === '++' || t === '--') && isName(toks[i])) { const n = toks[i++]; const v = num(n) + (t === '++' ? 1 : -1); set(n, v); return v; }
    if (!isName(t)) return bad();
    if (toks[i] === '++' || toks[i] === '--') { const v = num(t); set(t, v + (toks[i++] === '++' ? 1 : -1)); return v; }
    if (/^[-+*/%]?=$/.test(toks[i] || '')) { const op = toks[i++]; const r = tern(); const v = op === '=' ? r : bin(op[0], num(t), r); set(t, v); return v; }
    return num(t);
  };
  const PREC = [['||'], ['&&'], ['==', '!='], ['<', '>', '<=', '>='], ['+', '-'], ['*', '/', '%'], ['**']];
  const bin = (op, a, b) => {
    if ((op === '/' || op === '%') && b === 0) throw new Error(`${src.trim()}: division by 0 (error token is "${b}")`);
    return { '||': +(!!a || !!b), '&&': +(!!a && !!b), '==': +(a === b), '!=': +(a !== b), '<': +(a < b), '>': +(a > b), '<=': +(a <= b), '>=': +(a >= b), '+': a + b, '-': a - b, '*': a * b, '/': Math.trunc(a / b), '%': a % b, '**': a ** b }[op];
  };
  const expr = (lv) => {
    if (lv === PREC.length) return atom();
    let a = expr(lv + 1);
    while (PREC[lv].includes(toks[i])) { const op = toks[i++]; a = bin(op, a, expr(op === '**' ? lv : lv + 1)); }
    return a;
  };
  function tern() { const c = expr(0); if (toks[i] !== '?') return c; i++; const a = tern(); if (toks[i++] !== ':') bad(); const b = tern(); return c ? a : b; }
  if (!toks.length) return 0;
  const v = tern();
  if (i < toks.length) bad();
  return v;
}

/** 실행기. x: shell.js 가 넘기는 도구 */
export function installScript(x) {
  const { S, C, R, E, run, tokenize, expandWords, expandText, envGet, getNode, resolve, canRead, modeStr, plain } = x;
  const frames = []; // 실행 중인 스크립트: { name, args, e(set -e) }
  let steps = 0; let loopDepth = 0; let stdin = null; let pendingExit = false;
  const funcs = () => (S.funcs ||= {});
  const top = () => frames[frames.length - 1];
  const setVar = (n, v) => { S.env[n] = String(v); };

  // ---------- test, [ ], [[ ]] ----------
  const file = (p) => (p ? getNode(resolve(p)) : null);
  const UN = {
    '-z': (v) => v === '', '-n': (v) => v !== '', '-e': (v) => !!file(v), '-f': (v) => file(v)?.type === 'file', '-d': (v) => file(v)?.type === 'dir',
    '-L': (v) => file(v)?.type === 'link', '-s': (v) => { const n = file(v); return !!n && (n.type === 'dir' || !!(n.size ?? n.content?.length)); },
    '-r': (v) => { const n = file(v); return !!n && canRead(n); }, '-w': (v) => { const n = file(v); return !!n && x.canWrite(n); },
    '-x': (v) => { const n = file(v); return !!n && /x/.test(modeStr(n).slice(1, 10)); },
  };
  const INT = { '-eq': (a, b) => a === b, '-ne': (a, b) => a !== b, '-gt': (a, b) => a > b, '-ge': (a, b) => a >= b, '-lt': (a, b) => a < b, '-le': (a, b) => a <= b };
  const binary = (a, op, b) => {
    if (INT[op]) { for (const v of [a, b]) if (!/^\s*[-+]?\d+\s*$/.test(v)) throw new Error(`${v}: integer expression expected`); return INT[op](parseInt(a, 10), parseInt(b, 10)); }
    if (op === '=' || op === '==') return a === b;
    if (op === '!=') return a !== b;
    return null;
  };
  const evalTest = (a) => {
    if (!a.length) return false;
    if (a[0] === '!' && a.length > 1) return !evalTest(a.slice(1));
    if (a.length === 1) return a[0] !== '';
    if (a.length === 2) { if (!UN[a[0]]) throw new Error(`${a[0]}: unary operator expected`); return UN[a[0]](a[1]); }
    if (a.length === 3) { const r = binary(...a); if (r === null) throw new Error(`${a[1]}: binary operator expected`); return r; }
    const o = a.indexOf('-o'); if (o > 0) return evalTest(a.slice(0, o)) || evalTest(a.slice(o + 1));
    const n = a.indexOf('-a'); if (n > 0) return evalTest(a.slice(0, n)) && evalTest(a.slice(n + 1));
    throw new Error('too many arguments');
  };
  const test = (name) => (a) => {
    let args = a;
    if (name === '[') { if (a[a.length - 1] !== ']') return E("-bash: [: missing `]'", 2); args = a.slice(0, -1); }
    try { return R([], evalTest(args) ? 0 : 1); } catch (e) { return E(`-bash: ${name}: ${e.message}`, 2); }
  };
  C.test = test('test'); C['['] = test('[');
  const globRe = (p) => new RegExp('^' + p.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\?/g, '.') + '$');
  const evalDouble = (src) => { // [[ ... ]] 안: && || ! 와 비교 하나씩
    let val = null;
    for (const [op, part] of splitAndOr(src)) {
      if (op === '&&' && !val) continue;
      if (op === '||' && val) continue;
      const neg = /^!\s/.test(part);
      const tk = tokenize(neg ? part.slice(1).trim() : part, true); if (tk.error) throw new Error(tk.error);
      const t = tk.toks; const v = t.map((y) => y.v); let r;
      if (v[1] === '=~') r = new RegExp(v.slice(2).join('')).test(v[0]);
      else if (t.length === 3 && /^(==?|!=)$/.test(v[1]) && t[2].g) r = globRe(v[2]).test(v[0]) === (v[1] !== '!=');
      else if (t.length === 3 && (v[1] === '<' || v[1] === '>')) r = v[1] === '<' ? v[0] < v[2] : v[0] > v[2];
      else r = evalTest(v);
      val = neg ? !r : r;
    }
    return !!val;
  };

  // ---------- 작은 명령 ----------
  C.seq = (a) => {
    const n = a.map(Number); if (!n.length || n.some((v) => Number.isNaN(v))) return E(`seq: invalid floating point argument: '${a.find((v) => Number.isNaN(Number(v))) ?? ''}'`);
    const [from, step, to] = n.length === 1 ? [1, 1, n[0]] : n.length === 2 ? [n[0], 1, n[1]] : n;
    if (!step) return E("seq: invalid Zero increment value: '0'");
    const out = []; for (let v = from; (step > 0 ? v <= to : v >= to) && out.length < 1000; v += step) out.push(String(v));
    return R(out);
  };
  C.basename = (a) => { if (!a[0]) return E('basename: missing operand'); let b = a[0].replace(/\/+$/, '').split('/').pop() || '/'; if (a[1] && b !== a[1] && b.endsWith(a[1])) b = b.slice(0, -a[1].length); return R([b]); };
  C.dirname = (a) => { if (!a[0]) return E('dirname: missing operand'); const p = a[0].replace(/\/+$/, ''); const i = p.lastIndexOf('/'); return R([i < 0 ? '.' : i === 0 ? '/' : p.slice(0, i)]); };
  C.set = () => R();
  C.shift = () => { const f = top(); if (!f || !f.args.length) return R([], 1); f.args.shift(); return R(); };
  C.read = (a) => {
    let ask = ''; const names = [];
    for (let i = 0; i < a.length; i++) { if (a[i] === '-p') ask = a[++i] ?? ''; else if (!/^-/.test(a[i])) names.push(a[i]); }
    if (!names.length) names.push('REPLY');
    const put = (l) => { const p = l.trim().split(/\s+/); names.forEach((n, i) => setVar(n, i === names.length - 1 ? p.slice(i).join(' ') : p[i] ?? '')); };
    if (stdin) { if (!stdin.length) { names.forEach((n) => setVar(n, '')); return R([], 1); } put(stdin.shift()); return R(); }
    if (frames.length || loopDepth) return E('read: 체험 셸의 스크립트는 키보드 입력을 기다리지 않아요. 인자($1)나 done < 파일 을 쓰세요');
    return R([], 0, { ask: { prompt: ask || ' ', handle: (l) => { put(l); return R(); } } });
  };

  // ---------- 실행 ----------
  const err = (ctx, msg) => ctx.out.push({ t: msg, c: 'err' });
  const tag = (line) => (frames.length ? `${top().name}: line ${line}: ` : '-bash: ');
  const relabel = (l, line) => (frames.length && l && typeof l === 'object' && !Array.isArray(l) && l.c === 'err' && /^-bash: (?!line \d+: )/.test(l.t) ? { ...l, t: l.t.replace(/^-bash: /, tag(line)) } : l);

  // echo -n 다음 출력은 같은 줄에 이어 붙인다
  const emit = (ctx, lines, noNl) => {
    lines.forEach((l, k) => {
      const last = ctx.out[ctx.out.length - 1];
      if (!k && ctx.open && typeof last === 'string' && !(l && !Array.isArray(l) && l.c === 'err')) ctx.out[ctx.out.length - 1] = last + plain(l);
      else ctx.out.push(l);
    });
    if (lines.length) ctx.open = !!noNl;
  };
  const execCmd = (node, ctx, inCond) => {
    if (++steps > MAX_STEPS) { err(ctx, `체험 셸은 명령을 한 번에 ${MAX_STEPS}개까지만 실행해요. 끝나지 않는 반복문인지 확인해 보세요`); S.last = 130; return 'stop'; }
    const parts = splitAndOr(node.s); let ran = -1; let neg = false;
    for (let k = 0; k < parts.length; k++) {
      let p = parts[k][1]; const op = parts[k][0];
      if (op === '&&' && S.last !== 0) continue;
      if (op === '||' && S.last === 0) continue;
      if (!p) { err(ctx, `${tag(node.line)}syntax error near unexpected token \`${op || parts[k + 1]?.[0]}'`); S.last = 2; return frames.length ? 'exit' : null; }
      ran = k; neg = /^!\s/.test(p); if (neg) p = p.slice(1).trim();
      try {
        if (/^\(\([\s\S]*\)\)$/.test(p)) S.last = arith(expandText(p.slice(2, -2)), envGet, setVar) ? 0 : 1;
        else if (/^\[\[\s[\s\S]*\s\]\]$/.test(p)) S.last = evalDouble(p.slice(2, -2).trim()) ? 0 : 1;
        else {
          const w = p.match(/^(break|continue|exit|return)(?:\s+(\S+))?$/);
          if (w && w[1] === 'return') {
            if (!frames.length) { err(ctx, "-bash: return: can only `return' from a function or sourced script"); S.last = 1; continue; }
            if (w[2]) S.last = (parseInt(expandText(w[2].replace(/"/g, '')), 10) || 0) & 255;
            return 'return';
          }
          if (w && w[1] !== 'exit' && loopDepth) { S.last = 0; return w[1]; }
          if (w && w[1] === 'exit' && frames.length) { if (w[2]) S.last = (parseInt(expandText(w[2].replace(/"/g, '')), 10) || 0) & 255; return 'exit'; }
          if (/^set\s+[-+]/.test(p) && frames.length) { p.split(/\s+/).slice(1).forEach((o) => { if (/^[-+]\w*e/.test(o)) top().e = o[0] === '-'; }); S.last = 0; continue; }
          const here = node.here ? (node.here.quoted ? node.here.body : node.here.body.map(expandText)) : null;
          const r = run(p, true, ctx.depth, here);
          if (r.clear) ctx.out.length = 0;
          emit(ctx, r.lines.map((l) => relabel(l, node.line)), r.noNl);
          ['clear', 'exit', 'reboot', 'ask'].forEach((f) => { if (r[f]) ctx.flags[f] = r[f]; });
          if (r.exit || r.ask || r.reboot) return 'stop';
          if (pendingExit) { pendingExit = false; return frames.length ? 'exit' : 'stop'; }
        }
      } catch (e) { err(ctx, `${tag(node.line)}${e.message}`); S.last = 1; }
      if (neg) S.last = S.last ? 0 : 1;
    }
    if (S.last !== 0 && !inCond && !neg && ran === parts.length - 1 && top()?.e) return 'exit';
    return null;
  };
  const execList = (list, ctx, inCond = false) => {
    for (const n of list) { const sig = n.type === 'cmd' ? execCmd(n, ctx, inCond) : execCompound(n, ctx); if (sig) return sig; }
    return null;
  };
  const loop = (body, ctx) => { // 반복 한 번. 'end' 면 반복을 끝낸다
    if (++steps > MAX_STEPS) { err(ctx, '체험 셸이 끝나지 않는 반복문을 멈췄어요'); S.last = 130; return 'stop'; }
    const sig = execList(body, ctx);
    return sig === 'break' ? 'end' : sig === 'continue' ? null : sig;
  };
  const caseRe = (p) => {
    let re = '';
    for (let k = 0; k < p.length; k++) {
      const ch = p[k];
      if (ch === '*') re += '.*';
      else if (ch === '?') re += '.';
      else if (ch === '[' && p.indexOf(']', k + 2) > 0) { const e = p.indexOf(']', k + 2); let body = p.slice(k + 1, e); if (body[0] === '!') body = '^' + body.slice(1); re += `[${body.replace(/\\/g, '\\\\')}]`; k = e; }
      else re += ch.replace(/[.+^${}()|[\]\\]/g, '\\$&');
    }
    return new RegExp(`^${re}$`);
  };
  const splitPats = (src) => { const out = []; let cur = ''; let q = null; for (const ch of src) { if (q) { cur += ch; if (ch === q) q = null; } else if (ch === '"' || ch === "'") { q = ch; cur += ch; } else if (ch === '|') { out.push(cur.trim()); cur = ''; } else cur += ch; } out.push(cur.trim()); return out; };
  const execBody = (n, ctx) => {
    if (n.type === 'func') { funcs()[n.name] = n.body; S.last = 0; return null; }
    if (n.type === 'case') {
      const tw = tokenize(n.word, true); if (tw.error) throw new Error(tw.error);
      const word = tw.toks.map((y) => y.v).join(' ');
      for (const it of n.items) {
        const hit = splitPats(it.pats).some((pt) => { const tk = tokenize(pt, true); if (tk.error || !tk.toks.length) return false; const t0 = tk.toks[0]; return t0.g ? caseRe(t0.v).test(word) : t0.v === word; });
        if (hit) { S.last = 0; return execList(it.body, ctx); }
      }
      S.last = 0; return null;
    }
    if (n.type === 'if') {
      for (const b of n.branches) { const s = execList(b.cond, ctx, true); if (s) return s; if (S.last === 0) return execList(b.body, ctx); }
      if (n.other) return execList(n.other, ctx);
      S.last = 0; return null;
    }
    loopDepth++; let last = 0;
    try {
      const once = () => { const s = loop(n.body, ctx); last = S.last; return s; };
      if (n.type === 'while') {
        for (;;) {
          const c = execList(n.cond, ctx, true); if (c) return c === 'break' ? null : c;
          if ((S.last === 0) === n.until) break;
          const s = once(); if (s === 'end') break; if (s) return s;
        }
      } else if (n.c) {
        const calc = (t) => arith(expandText(t), envGet, setVar);
        if (n.c[0].trim()) calc(n.c[0]);
        while (!n.c[1].trim() || calc(n.c[1])) { const s = once(); if (s === 'end') break; if (s) return s; if (n.c[2].trim()) calc(n.c[2]); }
      } else {
        const tk = n.words === null ? null : tokenize(n.words); if (tk?.error) throw new Error(tk.error);
        const items = tk ? expandWords(tk.toks) : [...(top()?.args || [])];
        for (const v of items) { setVar(n.name, v); const s = once(); if (s === 'end') break; if (s) return s; }
      }
    } catch (e) { err(ctx, `${tag(n.line)}${e.message}`); last = 1; } finally { loopDepth--; }
    S.last = last; return null;
  };
  const execCompound = (n, ctx) => {
    if (n.type === 'func') return execBody(n, ctx);
    let rest = n.rest || ''; const saved = stdin;
    const inp = rest.match(/^<\s*("[^"]*"|\S+)\s*([\s\S]*)$/);
    if (n.input) stdin = capture(n.input, ctx);
    if (inp) {
      const p = expandText(inp[1].replace(/"/g, '')); const f = getNode(resolve(p)); rest = inp[2];
      if (!f || f.type !== 'file' || !canRead(f)) { err(ctx, `${tag(n.line)}${p}: ${!f ? 'No such file or directory' : f.type === 'dir' ? 'Is a directory' : 'Permission denied'}`); S.last = 1; return null; }
      stdin = f.content ? f.content.split('\n') : [];
    }
    try {
      if (!rest) return execBody(n, ctx);
      const sub = { ...ctx, out: [] }; const sig = execBody(n, sub); const code = S.last;
      const isErr = (l) => l && typeof l === 'object' && !Array.isArray(l) && l.c === 'err';
      C.__block = () => ({ out: sub.out.filter((l) => !isErr(l)), err: sub.out.filter(isErr), code });
      try { run(`__block ${rest}`, true, ctx.depth).lines.forEach((l) => ctx.out.push(l)); } finally { delete C.__block; }
      return sig;
    } finally { stdin = saved; }
  };
  const capture = (text, ctx) => { const r = run(text, true, ctx.depth); const keep = []; r.lines.forEach((l) => { if (l && typeof l === 'object' && !Array.isArray(l) && l.c === 'err') ctx.out.push(l); else keep.push(plain(l)); }); return keep; };

  /** 글 전체 실행. 문법 오류는 { error, line, incomplete } */
  const runText = (text, depth = 0) => {
    let list; try { list = parseScript(text); } catch (e) { if (!(e instanceof SyntaxErr)) throw e; return { error: e.message, line: e.line, incomplete: e.incomplete, done: e.done }; }
    return runList(list, depth);
  };
  const runList = (list, depth) => {
    if (!depth && !frames.length) steps = 0;
    const ctx = { out: [], flags: {}, depth };
    execList(list, ctx);
    return { lines: ctx.out, noNl: ctx.open, ...ctx.flags };
  };
  const runFile = (name, text, args, depth, sourced) => {
    const env = S.env; const fns = funcs(); const cwd = S.stack[S.stack.length - 1].cwd; const old = S.oldpwd; const ld = loopDepth; const height = S.stack.length;
    if (!sourced) { S.env = { ...env }; S.funcs = { ...fns }; loopDepth = 0; }
    if (!frames.length && !depth) steps = 0;
    frames.push({ name, args: [...args], e: false });
    try {
      S.last = 0;
      const r = runText(text, depth + 1);
      if (r.error) { const before = r.done?.length ? runList(r.done, depth + 1).lines : []; S.last = 2; return { lines: [...before, { t: `${name}: line ${r.line}: ${r.error}`, c: 'err' }] }; }
      return r;
    } finally {
      frames.pop(); loopDepth = ld;
      if (!sourced) { S.env = env; S.funcs = fns; S.stack.length = Math.min(S.stack.length, height); S.stack[S.stack.length - 1].cwd = cwd; S.oldpwd = old; }
    }
  };
  // ---------- 함수 ----------
  const isErrLine = (l) => l && typeof l === 'object' && !Array.isArray(l) && l.c === 'err';
  const callFunc = (name, args, input, depth) => {
    if (frames.filter((f) => f.func).length >= 100) return E(`-bash: ${name}: maximum function nesting level exceeded (100)`);
    const parent = top(); const body = funcs()[name];
    const frame = { name: parent ? parent.name : '-bash', args: [...args], e: parent?.e || false, func: name, locals: {} };
    frames.push(frame);
    const savedIn = stdin; const ld = loopDepth;
    if (input && input.length) stdin = [...input];
    loopDepth = 0;
    const ctx = { out: [], flags: {}, depth: depth + 1 };
    let sig;
    try { S.last = 0; sig = execList(body, ctx); } finally {
      frames.pop(); stdin = savedIn; loopDepth = ld;
      Object.entries(frame.locals).forEach(([k, v]) => { if (v === undefined) delete S.env[k]; else S.env[k] = v; });
    }
    if (sig === 'exit' || ctx.flags.exit) pendingExit = true;
    return { out: ctx.out.filter((l) => !isErrLine(l)), err: ctx.out.filter(isErrLine), code: S.last, noNl: ctx.open };
  };
  C.local = (a) => {
    const f = [...frames].reverse().find((fr) => fr.func);
    if (!f) return E('-bash: local: can only be used in a function');
    for (const v of a) {
      const m = v.match(/^([A-Za-z_]\w*)(?:=([\s\S]*))?$/);
      if (!m) return E(`-bash: local: \`${v}': not a valid identifier`);
      if (!(m[1] in f.locals)) f.locals[m[1]] = Object.prototype.hasOwnProperty.call(S.env, m[1]) ? S.env[m[1]] : undefined;
      S.env[m[1]] = m[2] ?? '';
    }
    return R();
  };
  C.unset = (a) => {
    let fn = false; let names = a;
    if (a[0] === '-f') { fn = true; names = a.slice(1); } else if (a[0] === '-v') names = a.slice(1);
    names.forEach((n) => { if (fn) delete funcs()[n]; else if (Object.prototype.hasOwnProperty.call(S.env, n)) delete S.env[n]; else delete funcs()[n]; });
    return R();
  };
  const origType = C.type;
  C.type = (a) => {
    const r = origType(a.filter((n) => !funcs()[n]));
    const fl = a.filter((n) => funcs()[n]).flatMap((n) => [`${n} is a function`, `${n} ()`, '{', '    (본문 생략)', '}']);
    return { ...r, out: [...fl, ...r.out] };
  };
  C.declare = (a) => {
    if (a[0] === '-F') return R(Object.keys(funcs()).map((n) => `declare -f ${n}`));
    if (a[0] === '-f') return R(Object.keys(funcs()).filter((n) => !a[1] || a.slice(1).includes(n)).flatMap((n) => [`${n} ()`, '{', '    (본문 생략)', '}']));
    a.filter((v) => !/^-/.test(v)).forEach((v) => { const m = v.match(/^([A-Za-z_]\w*)(?:=([\s\S]*))?$/); if (m) S.env[m[1]] = m[2] ?? S.env[m[1]] ?? ""; });
    return R();
  };

  /** $1, $#, $@, $0 */
  const param = (n) => {
    const f = top();
    if (n === '#') return String(f ? f.args.length : 0);
    if (n === '@' || n === '*') return f ? f.args.join(' ') : '';
    if (n === '0') return f ? f.name : '-bash';
    return f?.args[n - 1] ?? '';
  };
  const check = (text) => { try { parseScript(text); return null; } catch (e) { if (!(e instanceof SyntaxErr)) throw e; return { error: e.message, line: e.line }; } };
  const hasFunc = (n) => Object.prototype.hasOwnProperty.call(funcs(), n);
  return { runText, runFile, check, param, hasFunc, callFunc, args: () => top()?.args || [], arith: (s) => arith(s, envGet, setVar) };
}
