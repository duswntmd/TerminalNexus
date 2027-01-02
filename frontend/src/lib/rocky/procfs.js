// 체험 셸의 프로세스 찾기와 /proc/PID: pidof, pgrep, cat /proc/PID/limits·status·cmdline, ls /proc/PID/fd.
// 프로세스 목록은 shell.js 의 procs() ([pid, user, 명령줄]) 를 그대로 쓴다.

export function installProcfs({ S, C, R, E, procs, isRoot, curUser }) {
  const base = (cmd) => cmd.split(' ')[0].replace(/^-/, '').replace(/:$/, '').split('/').pop();
  const svcOf = (pid) => Object.entries(S.services).find(([, s]) => s.active && s.pid === pid);

  C.pidof = (a) => {
    const names = a.filter((x) => !x.startsWith('-'));
    if (!names.length) return { out: [], err: [], code: 1 };
    const pids = procs().filter(([, , c]) => names.includes(base(c))).map(([p]) => p).sort((x, y) => y - x);
    return pids.length ? R([pids.join(' ')]) : { out: [], err: [], code: 1 };
  };

  C.pgrep = (a) => {
    let user = null; const opt = new Set(); const pats = [];
    for (let i = 0; i < a.length; i++) {
      const x = a[i];
      if (x === '-u') user = a[++i];
      else if (x.startsWith('-')) x.slice(1).split('').forEach((c) => opt.add(c));
      else pats.push(x);
    }
    if (!pats.length && !user) return E(['pgrep: no matching criteria specified', "Try `pgrep --help' for more information."], 2);
    let re;
    try { re = pats.length ? new RegExp(pats[0]) : /./; } catch { return E(`pgrep: invalid regular expression: ${pats[0]}`, 2); }
    const hit = procs().filter(([, u, c]) => (!user || u === user) && (opt.has('f') ? re.test(c) : re.test(base(c))) && !/^\[/.test(c));
    if (!hit.length) return { out: [], err: [], code: 1 };
    return R(hit.map(([p, , c]) => (opt.has('a') ? `${p} ${c}` : opt.has('l') ? `${p} ${base(c)}` : String(p))));
  };

  const limits = (pid) => {
    const svc = svcOf(pid);
    const soft = svc ? (svc[1].nofile || 1024) : 1024;
    const hard = svc ? (svc[1].nofile || 524288) : 524288;
    const row = (name, s, h, unit = '') => `${name.padEnd(26)}${String(s).padEnd(21)}${String(h).padEnd(21)}${unit}`;
    return [
      row('Limit', 'Soft Limit', 'Hard Limit', 'Units'),
      row('Max cpu time', 'unlimited', 'unlimited', 'seconds'),
      row('Max file size', 'unlimited', 'unlimited', 'bytes'),
      row('Max core file size', '0', 'unlimited', 'bytes'),
      row('Max processes', '15015', '15015', 'processes'),
      row('Max open files', soft, hard, 'files'),
      row('Max locked memory', '8388608', '8388608', 'bytes'),
    ];
  };
  // 서비스는 한도에 가까울수록 많이 연 것처럼 보인다 (gateway 같은 실전 상황에서 비교용)
  const fdCount = (pid) => { const svc = svcOf(pid); if (!svc) return 4 + (pid % 9); return svc[1].needNofile ? Math.min(svc[1].nofile || 1024, 1800) - 3 : 20 + (pid % 60); };

  const procFile = (path) => {
    const m = path.match(/^\/proc\/(\d+|self)\/(limits|status|cmdline|fd)\/?$/); if (!m) return null;
    const pid = m[1] === 'self' ? 1202 : +m[1];
    const p = procs().find((x) => x[0] === pid);
    if (!p) return { err: `cat: ${path}: No such file or directory` };
    if (m[2] === 'limits') return { lines: limits(pid) };
    if (m[2] === 'cmdline') return { lines: [p[2]] };
    if (m[2] === 'status') return { lines: [`Name:\t${base(p[2]).slice(0, 15)}`, 'State:\tS (sleeping)', `Pid:\t${pid}`, `PPid:\t${pid === 1 ? 0 : 1}`, `Uid:\t${p[1] === 'root' ? 0 : 1000}\t${p[1] === 'root' ? 0 : 1000}\t${p[1] === 'root' ? 0 : 1000}\t${p[1] === 'root' ? 0 : 1000}`, `FDSize:\t${fdCount(pid) < 64 ? 64 : 2048}`, `VmRSS:\t   ${3000 + pid} kB`, 'Threads:\t1'] };
    return { dir: true, pid, user: p[1] };
  };

  const origCat = C.cat;
  C.cat = (a, stdin) => {
    const files = a.filter((x) => !x.startsWith('-'));
    if (!files.length || !files.every((f) => /^\/proc\/(\d+|self)\//.test(f))) return origCat(a, stdin);
    const out = []; const err = [];
    files.forEach((f) => { const r = procFile(f); if (!r) err.push(`cat: ${f}: No such file or directory`); else if (r.err) err.push(r.err); else if (r.dir) err.push(`cat: ${f}: Is a directory`); else out.push(...r.lines); });
    return { out, err, code: err.length ? 1 : 0 };
  };

  const origLs = C.ls;
  C.ls = (a, stdin) => {
    const paths = a.filter((x) => !x.startsWith('-'));
    if (paths.length === 1 && /^\/proc\/?$/.test(paths[0])) {
      const pids = procs().map(([p]) => String(p));
      return R([[...pids, ...Object.keys(S.fs.children.proc?.children || {}).sort()].join('  ')]);
    }
    if (paths.length !== 1) return origLs(a, stdin);
    const m = paths[0].match(/^\/proc\/(\d+|self)\/fd\/?$/); if (!m) return origLs(a, stdin);
    const r = procFile(paths[0]);
    if (!r || r.err) return E(`ls: cannot access '${paths[0]}': No such file or directory`, 2);
    if (!isRoot() && r.user !== curUser()) return E(`ls: cannot open directory '${paths[0]}': Permission denied`, 2);
    const n = fdCount(r.pid);
    return R(Array.from({ length: n }, (_, i) => String(i)));
  };
}
