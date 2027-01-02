// 체험 셸의 "디스크 꽉 참" 연습 상황. disk-demo start 를 치면
//  - /var/log/orderapi/order-api.log 가 21G 로 커지고(디버그 로그를 켜 둔 채 잊은 상황)
//  - 누군가 이미 rm 으로 지운 order-api.log.1(9.8G)을 orderapi(java) 가 아직 열어 두고 있어서
//  - / 가 100% 가 된다. du 로는 9.8G 가 안 보이고 lsof +L1 로만 보인다.
// truncate 로 큰 로그를 비우면 21G, orderapi 를 재시작하면 9.8G 가 돌아온다. shell.js 의 기본 명령 뒤에 installDisk(ctx) 로 붙인다.

const GiB = 1073741824;
const DIR = ['var', 'log', 'orderapi'];
const LIVE = 'order-api.log';
const HELD = { name: '/var/log/orderapi/order-api.log.1', bytes: Math.round(9.8 * GiB) };
const ROOT_SIZE = 35 * GiB; // /dev/mapper/rl-root 크기
const PID = 3377;

const SAMPLE = [
  '2026-12-27 10:41:07.112 DEBUG [http-nio-8080-exec-3] o.s.web.servlet.DispatcherServlet : GET "/api/order/1043", parameters={}',
  '2026-12-27 10:41:07.115 DEBUG [http-nio-8080-exec-3] org.hibernate.SQL : select o1_0.id,o1_0.status from orders o1_0 where o1_0.id=?',
  '2026-12-27 10:41:07.118 DEBUG [http-nio-8080-exec-3] o.s.web.servlet.DispatcherServlet : Completed 200 OK',
  '2026-12-27 10:41:09.902 ERROR [http-nio-8080-exec-7] c.e.order.OrderService : write failed: java.io.IOException: No space left on device',
].join('\n');

export function installDisk(ctx) {
  const { S, C, R, E, isRoot, getNode, mkdirp, now, log } = ctx;
  const demo = () => S.diskDemo;
  const dir = () => getNode(DIR);
  // 크기를 정해 둔 파일(ISO, fallocate, 연습 로그)은 / 사용량에 더한다. 다른 파일 시스템(/boot, 마운트한 곳)은 뺀다
  const SKIP = new Set(['boot', 'proc', 'sys', 'dev', 'run']);
  const sizedBytes = () => {
    const mounted = new Set((S.mounts || []).map((m) => m.target));
    const walk = (n, path) => {
      if (n.type !== 'dir') return n.size ?? 0;
      if (path !== '/' && mounted.has(path)) return 0;
      return Object.entries(n.children).reduce((s, [k, c]) => (path === '/' && SKIP.has(k) ? s : s + walk(c, (path === '/' ? '' : path) + '/' + k)), 0);
    };
    return walk(S.fs, '/');
  };
  const usedBytes = (base) => Math.min(ROOT_SIZE, base + sizedBytes() + heldBytes());
  const heldBytes = () => (demo()?.held || []).reduce((s, h) => s + h.bytes, 0);
  let lastBase = 2.1 * GiB; // df 기본값(도커 설치 여부에 따라 다름). df 를 부를 때마다 갱신
  const full = () => !!demo() && usedBytes(lastBase) >= ROOT_SIZE - 64 * 1048576;

  C['disk-demo'] = (a) => {
    if (!isRoot()) return E('disk-demo: root 로 실행하세요 (sudo -i)');
    if (a[0] === 'stop') {
      S.diskDemo = null;
      const p = getNode(DIR.slice(0, -1)); if (p) delete p.children[DIR[DIR.length - 1]];
      delete S.services.orderapi;
      return R([{ t: '연습 상황을 치웠어요.', c: 'dim' }]);
    }
    if (a[0] && a[0] !== 'start') return E('사용법: disk-demo start | stop  (체험 셸에만 있는 연습용 명령)');
    const d = mkdirp(DIR);
    d.owner = 'orderapi';
    const t = now();
    d.children = {
      [LIVE]: { type: 'file', content: SAMPLE, size: 0, mode: '644', owner: 'orderapi', mtime: t },
      archive: { type: 'dir', mode: '755', owner: 'orderapi', mtime: t, children: Object.fromEntries([20, 21, 22, 23, 24, 25].map((day) => [`order-api-2026-12-${day}.log.gz`, { type: 'file', content: '', size: Math.round(0.35 * GiB), mode: '644', owner: 'orderapi', mtime: t }])) },
    };
    S.services.orderapi = { active: true, enabled: true, pkg: 'bash', desc: 'Order API', pid: PID, port: 8080, user: 'orderapi', exec: '/usr/bin/java -jar /opt/orderapi/order-api.jar', since: Date.now() };
    S.diskDemo = { held: [{ ...HELD, fd: '7w', node: 67160133 }] };
    // 남은 공간을 이 로그가 딱 채우게 한다 (ISO 등 다른 큰 파일이 있어도 100% 가 되도록)
    C.df(['-h']);
    d.children[LIVE].size = Math.max(GiB, ROOT_SIZE - usedBytes(lastBase));
    log(`java[${PID}]`, 'write failed: java.io.IOException: No space left on device');
    log('orderapi', 'ERROR c.e.order.OrderService : write failed: java.io.IOException: No space left on device');
    return R([{ t: '(연습 상황: "주문이 안 들어간다"는 연락을 받았어요. 누군가 큰 로그를 rm 으로 지웠는데도 여전히 꽉 차 있다고 합니다. 원인을 찾아 공간을 돌려 보세요)', c: 'dim' }]);
  };

  // df: / 줄의 Size·Used·Avail·Use% 를 지금 사용량으로 바꾼다 (-h, 기본, -T 모두)
  const baseDf = C.df;
  C.df = (a, stdin) => {
    const r = baseDf(a, stdin);
    if (r.code) return r;
    const h = a.some((x) => /^-\w*h/.test(x));
    const hv = (b) => { if (b <= 0) return '0'; const g = b / GiB; return g >= 10 ? `${Math.round(g)}G` : g >= 1 ? `${g.toFixed(1)}G` : `${Math.round(b / 1048576)}M`; };
    const parse = (w) => { const m = w.match(/^([\d.]+)([KMGT]?)$/); if (!m) return null; return h ? +m[1] * 1024 ** ' KMGT'.indexOf(m[2] || ' ') : +m[1] * 1024; };
    const val = (b) => (h ? hv(b) : String(Math.round(b / 1024)));
    r.out = r.out.map((l) => {
      if (typeof l !== 'string' || !/^\/dev\/mapper\/rl-root\s/.test(l)) return l;
      const tok = l.split(/(\s+)/); // 공백도 남겨서 칸 너비 유지
      const words = tok.filter((_, i) => i % 2 === 0);
      const pi = words.findIndex((w) => /%$/.test(w));
      if (pi < 3) return l;
      const base = parse(words[pi - 2]); if (base == null) return l;
      lastBase = base; const used = usedBytes(base); const avail = ROOT_SIZE - used;
      const repl = { [pi - 2]: val(used), [pi - 1]: val(avail), [pi]: `${Math.ceil((used / ROOT_SIZE) * 100)}%` };
      // 오른쪽 정렬 칸: 값이 길어지면 앞 공백을 줄이고(최소 1칸), 짧아지면 늘린다
      let wi = -1;
      for (let i = 0; i < tok.length; i += 2) {
        wi++;
        if (!(wi in repl)) continue;
        const diff = repl[wi].length - tok[i].length;
        tok[i] = repl[wi];
        if (i > 0) tok[i - 1] = ' '.repeat(Math.max(1, tok[i - 1].length - diff));
      }
      return tok.join('');
    });
    return r;
  };

  // df -i: inode(파일 개수) 표. 블록 표를 받아 크기에서 inode 수를 어림하고, 쓴 개수는 체험판 파일 수로 센다
  const dfBlocks = C.df;
  // fakeFiles: 실전 inode 의 큐 폴더처럼 파일 수백만 개를 숫자로만 가진 폴더
  const countNodes = (n) => (n.type === 'dir' ? 1 + (n.fakeFiles || 0) + Object.values(n.children).reduce((x, c) => x + countNodes(c), 0) : 1);
  const IBASE = { '/': 72311, '/boot': 360, '/dev': 412, '/dev/shm': 1, '/run': 1024 };
  C.df = (a, stdin) => {
    const wantI = a.some((x) => /^-\w*i/.test(x));
    if (!wantI) return dfBlocks(a, stdin);
    const h = a.some((x) => /^-\w*h/.test(x));
    const rest = a.map((x) => (/^-\w+$/.test(x) ? x.replace(/[ihT]/g, '') : x)).filter((x) => x !== '-');
    const r = dfBlocks(rest, stdin);
    if (r.code) return r;
    const hv = (v) => { if (v < 1024) return String(v); const u = ['K', 'M', 'G']; let x = v; let i = -1; while (x >= 1024 && i < 2) { x /= 1024; i++; } return (x < 10 ? (Math.ceil(x * 10) / 10).toFixed(1) : String(Math.ceil(x))) + u[i]; };
    const fmt = (v) => (h ? hv(v) : String(v));
    const rows = r.out.slice(1).map((l) => {
      const w = String(l).trim().split(/\s+/);
      const name = w[0]; const kb = +w[1]; const target = w.slice(5).join(' ');
      const m = (S.mounts || []).find((x) => x.target === target);
      if (m && m.type === 'iso9660') return [name, '0', '0', '0', '-', target];
      const total = name === 'devtmpfs' ? 478912 : name === 'tmpfs' ? Math.round(kb / 4) : Math.round(kb / 2);
      let used = IBASE[target] ?? (target.startsWith('/run/user') ? 25 : 3);
      if (target === '/') used += countNodes(S.fs);
      else if (m) { const tn = getNode(target.split('/').filter(Boolean)); if (tn) used += countNodes(tn) - 1; }
      used = Math.min(used, total);
      return [name, fmt(total), fmt(used), fmt(total - used), `${Math.ceil((used / total) * 100)}%`, target];
    });
    const head = ['Filesystem', 'Inodes', 'IUsed', 'IFree', 'IUse%', 'Mounted on'];
    const wd = [0, 1, 2, 3, 4].map((i) => Math.max(head[i].length, ...rows.map((x) => x[i].length)));
    const line = (c) => [c[0].padEnd(wd[0]), ...[1, 2, 3, 4].map((i) => c[i].padStart(wd[i])), c[5]].join(' ');
    return R([line(head), ...rows.map(line)]);
  };

  // lsof +L1 / lsof 경로: 지운 파일을 붙잡은 java 를 보여 준다
  const baseLsof = C.lsof;
  C.lsof = (a, stdin) => {
    if (!demo() || !isRoot()) return baseLsof(a, stdin);
    const sv = S.services.orderapi;
    if (a.includes('+L1')) {
      const head = 'COMMAND  PID     USER   FD   TYPE DEVICE    SIZE/OFF NLINK     NODE NAME';
      if (!demo().held.length || !sv?.active) return R([head], 1);
      return R([head, ...demo().held.map((x) => `java    ${sv.pid} orderapi   ${x.fd.padStart(3)}   REG  253,0 ${String(x.bytes).padStart(11)}     0 ${x.node} ${x.name} (deleted)`)]);
    }
    const path = a.filter((x) => !x.startsWith('-') && !x.startsWith('+')).pop();
    if (path && /^\/var\/log\/orderapi(\/order-api\.log)?\/?$/.test(path) && sv?.active) {
      const n = dir()?.children[LIVE];
      return R(['COMMAND  PID     USER   FD   TYPE DEVICE    SIZE/OFF     NODE NAME', `java    ${sv.pid} orderapi    6w   REG  253,0 ${n ? n.size ?? (n.content || '').length : 0} 67160121 /var/log/orderapi/${LIVE}`]);
    }
    return baseLsof(a, stdin);
  };

  // 재시작·중지하면 지운 파일을 놓아 준다
  const baseCtl = C.systemctl;
  C.systemctl = (a, stdin) => {
    const r = baseCtl(a, stdin);
    const sub = a.find((x) => !x.startsWith('-'));
    if (demo() && !r.code && ['restart', 'stop', 'try-restart'].includes(sub) && a.some((x) => /^orderapi(\.service)?$/.test(x))) demo().held = [];
    return r;
  };

  // truncate -s 0 파일 (열린 파일도 안전하게 비우는 방법)
  C.truncate = (a) => {
    const si = a.findIndex((x) => x === '-s' || x.startsWith('--size') || /^-s\d/.test(x));
    if (si < 0) return E("truncate: you must specify either '--size' or '--reference'\nTry 'truncate --help' for more information.");
    const raw = a[si] === '-s' ? a[si + 1] : a[si].replace(/^(--size=?|-s)/, '');
    const m = (raw || '').match(/^(\d+)([KMG]?)$/i);
    if (!m) return E(`truncate: invalid number: '${raw}'`);
    const bytes = +m[1] * ({ '': 1, k: 1024, m: 1048576, g: GiB })[m[2].toLowerCase()];
    const files = a.filter((x, i) => i !== si && !(a[si] === '-s' && i === si + 1) && !x.startsWith('-'));
    if (!files.length) return E('truncate: missing file operand');
    const err = [];
    files.forEach((f) => {
      const parts = ctx.resolve(f); const n = getNode(parts);
      if (!n) { err.push(`truncate: cannot open '${f}' for writing: No such file or directory`); return; }
      if (n.type === 'dir') { err.push(`truncate: cannot open '${f}' for writing: Is a directory`); return; }
      if (!isRoot() && n.owner !== ctx.curUser()) { err.push(`truncate: cannot open '${f}' for writing: Permission denied`); return; }
      const cur = n.size ?? (n.content || '').length;
      if (bytes < cur) { n.content = bytes ? (n.content || '').slice(0, bytes) : ''; }
      n.size = bytes; n.mtime = now();
    });
    return { out: [], err, code: err.length ? 1 : 0 };
  };
  C[':'] = () => R();

  // 서비스가 쓰고 있는 로그를 rm 으로 지우면 이름만 사라지고 공간은 그대로 (흔한 실수)
  const baseRm = C.rm;
  C.rm = (a, stdin) => {
    const sv = S.services.orderapi;
    const n = dir()?.children[LIVE];
    const r = baseRm(a, stdin);
    if (demo() && sv?.active && n && !dir()?.children[LIVE]) {
      demo().held.push({ name: `/var/log/orderapi/${LIVE}`, bytes: n.size ?? (n.content || '').length, fd: '6w', node: 67160121 });
      if (demo().held.length) r.out = [...(r.out || []), { t: '(지웠지만 orderapi 가 아직 이 파일을 열어 두고 있어서 공간은 돌아오지 않아요. lsof +L1 로 확인해 보세요)', c: 'dim' }];
    }
    return r;
  };

  // 꽉 찬 동안에는 > 로 새 내용을 쓰면 실패한다 (shell.js writeFile 이 이 함수를 본다)
  return full;
}
