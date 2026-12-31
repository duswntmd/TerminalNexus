// 명령어 사전의 "이 명령을 쓰는 곳". 절차서 단계 코드, 연습 명령, 학습 글 코드 블록을 훑어
// 각 줄(파이프·&&·; 로 나눈 조각)의 첫 낱말이 그 명령인 것을 모은다. prerender 에서도 쓰므로 JSX 없이 둔다.

// 사전 항목 하나가 함께 다루는 명령 (pvs 항목은 vgs·lvs 도)
export const ALIASES = {
  pvs: ['vgs', 'lvs', 'pvcreate', 'vgextend', 'vgcreate', 'lvcreate'],
  getenforce: ['setenforce', 'sestatus'],
  mkfs: ['mkfs.xfs', 'mkfs.ext4', 'wipefs'],
  kill: ['pkill', 'killall'],
  xfs_growfs: ['resize2fs'],
  tracepath: ['traceroute', 'mtr'],
  ssh: ['ssh-keygen', 'ssh-copy-id', 'sshd'],
  dig: ['nslookup', 'host', 'getent'],
  timedatectl: ['chronyc'],
  restorecon: ['semanage', 'chcon'],
  ausearch: ['audit2why'],
  mount: ['umount', 'findmnt'],
  dnf: ['yum'],
  sudo: ['visudo'],
};

const SKIP = new Set(['sudo', 'time', 'nohup', 'watch', 'env', 'exec']);

/** 코드 한 덩어리에서 실제로 실행되는 명령 이름들 */
export const commandsIn = (code) => {
  const out = new Set();
  for (const raw of String(code || '').split('\n')) {
    const line = raw.replace(/^\s*(\[[^\]]*\][#$]?|[#$]|PS [^>]*>)\s+/, '').trim();
    if (!line || line.startsWith('#') || line.startsWith('//')) continue;
    for (const part of line.split(/\|\||&&|[|;]|\$\(|`/)) {
      const words = part.trim().split(/\s+/);
      let i = 0;
      while (i < words.length && (SKIP.has(words[i]) || /^-/.test(words[i]) || /^\w+=/.test(words[i]))) i++;
      const w = (words[i] || '').replace(/^\(+/, '');
      if (/^[a-z][\w.-]*$/.test(w)) out.add(w);
    }
  }
  return out;
};

const names = (cmd) => [cmd, ...(ALIASES[cmd] || [])];

/** { playbooks:[{slug,title}], drills:[...], articles:[...], errors:[...] } */
export const usedIn = (cmd, { PLAYBOOKS = [], DRILLS = [], ARTICLES = [], ERRORS = [] }) => {
  const want = names(cmd);
  const hit = (codes) => codes.some((c) => { const s = commandsIn(c); return want.some((n) => s.has(n)); });
  return {
    playbooks: PLAYBOOKS.filter((p) => hit(p.steps.map((s) => s.code))).map((p) => ({ slug: p.slug, title: p.title })),
    drills: DRILLS.filter((d) => hit(d.steps.map((s) => s.cmd))).map((d) => ({ slug: d.slug, title: d.title })),
    articles: ARTICLES.filter((a) => hit(a.body.filter((b) => b.code).map((b) => b.code))).map((a) => ({ slug: a.slug, title: a.title })),
    errors: ERRORS.filter((e) => hit(e.checks.map(([c]) => c))).map((e) => ({ slug: e.slug, title: e.msg })),
  };
};

/** 코드에 나온 명령 중 사전에 있는 것 (pvs 항목은 vgs 로 써도 찾는다). 나온 순서대로, 중복 없이 */
export const dictEntriesIn = (code, COMMANDS) => {
  const byName = new Map();
  for (const c of COMMANDS) { byName.set(c.name, c); (ALIASES[c.name] || []).forEach((a) => { if (!byName.has(a)) byName.set(a, c); }); }
  const out = [];
  for (const n of commandsIn(code)) { const c = byName.get(n); if (c && !out.includes(c)) out.push(c); }
  return out;
};

/** 실습 셸에서 그대로 쳐 볼 수 있는 예시인가: 한 줄이고, 나오는 명령이 전부 셸에 있을 때 */
export const runnableInShell = (code, SHELL_COMMANDS) => {
  if (!code || /\n|<<|\$\(|`/.test(code)) return false;
  const used = [...commandsIn(code)];
  return used.length > 0 && used.every((c) => SHELL_COMMANDS.has(c));
};
