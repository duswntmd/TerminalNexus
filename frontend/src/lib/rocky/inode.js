// inode 고갈: du --inodes, 파일 수백만 개가 든 폴더(fakeFiles)와 rm 의 "Argument list too long", find -delete.
// / 의 inode 가 다 차면 공간(df -h)이 남아도 새 파일·폴더를 만들 수 없다(No space left on device).

const SYS_IN = { usr: 61532, var: 3811, etc: 1487, root: 12, home: 40, opt: 8, tmp: 9, srv: 1, mnt: 1, media: 1 };

export function installInode({ S, C, R, E, getNode, resolve, mkdirp, isRoot, now }) {
  const fakeDir = () => (S.inodeFake ? getNode(S.inodeFake.split('/').filter(Boolean)) : null);
  const fakeCount = () => fakeDir()?.fakeFiles || 0;
  const onRoot = (parts) => !['boot', 'dev', 'proc', 'sys', 'run'].includes(parts[0]) && !(S.mounts || []).some((m) => m.target !== '/' && `/${parts.join('/')}`.startsWith(`${m.target}/`));
  // df -i (diskfull.js) 가 fakeFiles 까지 센 / 의 IFree 가 0 이면 꽉 찬 것
  const inodeFull = (parts) => {
    if (!fakeCount() || !onRoot(parts)) return false;
    const row = (C.df(['-i', '/']).out[1] || '').trim().split(/\s+/);
    return +row[3] === 0;
  };
  const hnum = (n) => (n < 1024 ? String(n) : n < 1024 * 1024 ? `${(n / 1024).toFixed(n < 10240 ? 1 : 0)}K` : `${(n / 1048576).toFixed(n < 10485760 ? 1 : 0)}M`);

  const origDu = C.du;
  C.du = (a, stdin) => {
    if (!a.includes('--inodes')) return origDu(a, stdin);
    let maxd = Infinity; const paths = []; let xdev = false; let human = false;
    for (let i = 0; i < a.length; i++) {
      const x = a[i];
      if (x === '--inodes') continue;
      const m = x.match(/^(?:--max-depth=|-d)(\d+)$/);
      if (m) maxd = +m[1];
      else if (x === '-d' || x === '--max-depth') maxd = +a[++i];
      else if (x.startsWith('-')) { if (x.includes('s')) maxd = 0; if (x.includes('x')) xdev = true; if (x.includes('h')) human = true; const dm = x.match(/d(\d+)/); if (dm) maxd = +dm[1]; }
      else paths.push(x);
    }
    const out = [];
    const walk = (n, parts, label, depth) => {
      if (n.type !== 'dir') return 1;
      let c = 1 + (n.fakeFiles || 0) + (parts.length === 1 ? SYS_IN[parts[0]] || 0 : 0);
      Object.keys(n.children || {}).sort().forEach((ch) => {
        const cp = [...parts, ch];
        if (parts.length === 0 && ['proc', 'sys'].includes(ch)) return;
        if (xdev && !onRoot(cp)) return;
        c += walk(n.children[ch], cp, label === '/' ? `/${ch}` : `${label}/${ch}`, depth + 1);
      });
      if (depth <= maxd) out.push(`${human ? hnum(c) : c}\t${label}`);
      return c;
    };
    const err = [];
    (paths.length ? paths : ['.']).forEach((p) => { const parts = resolve(p); const n = getNode(parts); if (!n) err.push(`du: cannot access '${p}': No such file or directory`); else walk(n, parts, p, 0); });
    return { out, err, code: err.length ? 1 : 0 };
  };

  // 파일 수백만 개: 셸이 * 를 펼치면 인자 목록 한도(ARG_MAX)를 넘는다
  const underFake = (p) => { const f = S.inodeFake; if (!f) return false; const abs = `/${resolve(p).join('/')}`; return abs.startsWith(`/${f.split('/').filter(Boolean).join('/')}/`); };
  const origRm = C.rm;
  C.rm = (a, stdin) => {
    const targets = a.filter((x) => !x.startsWith('-'));
    if (fakeCount() > 100000 && targets.filter(underFake).length >= 2) return E('-bash: /usr/bin/rm: Argument list too long', 126);
    return origRm(a, stdin);
  };
  const origLs = C.ls;
  C.ls = (a, stdin) => {
    const r = origLs(a, stdin);
    const d = fakeDir();
    const t = a.filter((x) => !x.startsWith('-'));
    if (d && d.fakeFiles && t.some((p) => `/${resolve(p).join('/')}` === `/${S.inodeFake.split('/').filter(Boolean).join('/')}`)) r.out.push({ t: `(체험판: 이 밖에 파일 ${d.fakeFiles.toLocaleString('en-US')}개. 실제 서버에서는 ls 가 정렬하느라 한참 멈춥니다. 셀 때는 ls -f 나 du --inodes)`, c: 'dim' });
    return r;
  };
  const origFind = C.find;
  C.find = (a, stdin) => {
    const d = fakeDir();
    const paths = [];
    for (const x of a) { if (x.startsWith('-') || x === '!' || x === '(') break; paths.push(x); }
    const fake = `/${(S.inodeFake || '').split('/').filter(Boolean).join('/')}`;
    const covers = d && d.fakeFiles && paths.some((p) => { const abs = `/${resolve(p).join('/')}`; return fake === abs || fake.startsWith(abs === '/' ? '/' : `${abs}/`); });
    if (!covers) return origFind(a, stdin);
    const mi = a.indexOf('-mtime'); const mt = mi >= 0 ? a[mi + 1] : null;
    const nameI = a.indexOf('-name'); const sample = Object.keys(d.children || {})[0] || 'x';
    const nameOk = nameI < 0 || new RegExp(`^${(a[nameI + 1] || '').replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\?/g, '.')}$`).test(sample);
    const typeI = a.indexOf('-type'); const typeOk = typeI < 0 || a[typeI + 1] === 'f';
    if (!nameOk || !typeOk) return origFind(a, stdin);
    if (a.includes('-delete')) {
      if (mt && /^\+\d+$/.test(mt)) d.fakeFiles = +mt.slice(1) >= 30 ? 61200 : 14300; // 최근 파일만 남는다
      else if (!mt || /^[+-]?0$/.test(mt) || mt.startsWith('-')) d.fakeFiles = mt && mt.startsWith('-') ? d.fakeFiles : 0;
      return origFind(a, stdin);
    }
    const r = origFind(a, stdin);
    r.out.push({ t: `(체험판: 이 밖에 ${d.fakeFiles.toLocaleString('en-US')}줄은 생략. 개수는 du --inodes ${fake} 로 보세요)`, c: 'dim' });
    return r;
  };

  // 연습용: 썸네일 캐시가 정리되지 않아 / 의 inode 를 다 쓴 상황 (실전 inode 와 같은 원리)
  C['inode-demo'] = (a) => {
    if (!isRoot()) return E('inode-demo: root 로 실행하세요 (sudo -i)');
    const path = ['var', 'cache', 'thumbs'];
    if (a[0] === 'stop') {
      const p = getNode(['var', 'cache']); if (p?.children?.thumbs) delete p.children.thumbs;
      if (S.inodeFake === '/var/cache/thumbs') delete S.inodeFake;
      return R(['연습 상황을 치웠어요.']);
    }
    if (a[0] !== 'start') return E('사용법: inode-demo start | stop');
    if (S.inodeFake && S.inodeFake !== '/var/cache/thumbs') return E('이미 다른 inode 연습(실전 모드)이 진행 중이에요. incident giveup 뒤에 하세요.');
    const d = mkdirp(path);
    for (let i = 1; i <= 4; i++) d.children[`thumb_${String(i).padStart(8, '0')}.jpg`] = { type: 'file', content: '', size: 2048, mode: '644', owner: 'root', mtime: now() };
    S.inodeFake = '/var/cache/thumbs'; d.fakeFiles = 1;
    const row = (C.df(['-i', '/']).out[1] || '').trim().split(/\s+/);
    d.fakeFiles = +row[3] + 1;
    return R(['연습 상황: 이미지 서버가 썸네일을 /var/cache/thumbs 에 만들기만 하고 지우지 않아 작은 파일이 ' + d.fakeFiles.toLocaleString('en-US') + '개 쌓였습니다.', '증상부터 보세요: df -h / 는 여유, touch /root/t 는 실패. 끝나면 inode-demo stop']);
  };

  return inodeFull;
}
