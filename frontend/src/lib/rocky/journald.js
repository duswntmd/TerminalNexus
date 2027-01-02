// 체험 셸의 journald 용량 관리: journalctl --disk-usage, --vacuum-size/--vacuum-time/--vacuum-files, --rotate,
// 그리고 journald.conf 의 SystemMaxUse 를 systemd-journald 재시작 때 적용(넘치는 보관 파일을 지움).
// 저널 파일은 /var/log/journal/<machine-id>/ 아래 size 를 정해 둔 파일로 흉내 낸다. 보관 파일 이름에는 @ 가 있고, jAge(며칠 전) 를 가진다.

const UNITS = { '': 1, B: 1, K: 1024, M: 1024 ** 2, G: 1024 ** 3, T: 1024 ** 4 };
export const parseSize = (v) => { const m = String(v || '').trim().match(/^(\d+(?:\.\d+)?)\s*([KMGT]?)(?:i?B)?$/i); return m ? Math.round(+m[1] * UNITS[m[2].toUpperCase()]) : null; };
const human = (b) => { const u = ['B', 'K', 'M', 'G', 'T']; let x = b; let i = 0; while (x >= 1024 && i < 4) { x /= 1024; i++; } return i === 0 ? `${b}B` : `${x.toFixed(1)}${u[i]}`; };
const ageSec = (v) => { const m = String(v).match(/^(\d+)\s*(s|m|min|h|d|w|weeks?|days?|months?|y|years?)?$/); if (!m) return null; const n = +m[1]; const k = (m[2] || 's')[0]; return n * ({ s: 1, m: /^mo/.test(m[2] || '') ? 2592000 : 60, h: 3600, d: 86400, w: 604800, y: 31536000 }[k] || 1); };

export function installJournald({ S, C, R, E, getNode: getParts, isRoot, log }) {
  const getNode = (p) => getParts(p.split('/').filter(Boolean));
  const roots = () => ['/var/log/journal', '/run/log/journal'].map((p) => [p, getNode(p)]).filter(([, n]) => n && n.type === 'dir');
  // [{ path, dir, name, node, archived }]
  const files = () => roots().flatMap(([p, n]) => Object.entries(n.children).filter(([, d]) => d.type === 'dir').flatMap(([id, d]) =>
    Object.entries(d.children).filter(([k, f]) => f.type === 'file' && /\.journal~?$/.test(k)).map(([k, f]) => ({ path: `${p}/${id}/${k}`, dir: `${p}/${id}`, parent: d, name: k, node: f, archived: k.includes('@') }))));
  const total = () => files().reduce((s, f) => s + (f.node.size || 0), 0);
  // 오래된 보관 파일부터 (jAge 큰 것, 같으면 이름순)
  const oldestFirst = () => files().filter((f) => f.archived).sort((a, b) => (b.node.jAge || 0) - (a.node.jAge || 0) || a.name.localeCompare(b.name));
  const vacuum = ({ size = null, time = null, count = null }) => {
    const out = []; let freed = 0; const dirs = new Set();
    const list = oldestFirst();
    let cur = total(); let left = list.length;
    for (const f of list) {
      const bySize = size != null && cur > size;
      const byTime = time != null && (f.node.jAge || 0) * 86400 > time;
      const byCount = count != null && left > Math.max(0, count - 1);
      if (!bySize && !byTime && !byCount) continue;
      delete f.parent.children[f.name];
      const b = f.node.size || 0; freed += b; cur -= b; left--; dirs.add(f.dir);
      out.push(`Deleted archived journal ${f.path} (${human(b)}).`);
    }
    const where = [...dirs][0] || (files()[0]?.dir ?? '/var/log/journal');
    out.push(`Vacuuming done, freed ${human(freed)} of archived journals from ${where}.`);
    return { out, freed };
  };

  const conf = () => {
    const text = getNode('/etc/systemd/journald.conf')?.content || '';
    const kv = {}; let sec = '';
    text.split('\n').forEach((l) => { const t = l.trim(); const s = t.match(/^\[(\w+)\]$/); if (s) { sec = s[1]; return; } const e = t.match(/^(\w+)\s*=\s*(.*)$/); if (e && sec === 'Journal') kv[e[1]] = e[2]; });
    return kv;
  };
  // systemd-journald 가 시작할 때 SystemMaxUse 를 넘는 보관 파일을 지운다 (실제 journald 도 시작·회전 때 맞춘다)
  const applyLimit = () => {
    const max = parseSize(conf().SystemMaxUse);
    if (max == null) return;
    const r = vacuum({ size: max });
    if (r.freed) log('systemd-journald[556]', `Vacuuming done, freed ${human(r.freed)} of archived journals (SystemMaxUse=${conf().SystemMaxUse}).`);
  };

  const origSys = C.systemctl;
  C.systemctl = (a, stdin) => {
    const r = origSys(a, stdin);
    const verb = a.find((x) => !x.startsWith('-'));
    if (!r.code && ['start', 'restart', 'reload-or-restart', 'try-restart'].includes(verb) && a.some((x) => /^systemd-journald(\.service)?$/.test(x))) {
      const s = S.services['systemd-journald']; if (s) { s.since = Date.now(); s.restarts = (s.restarts || 0) + 1; }
      applyLimit();
    }
    return r;
  };

  const origJ = C.journalctl;
  C.journalctl = (a, stdin) => {
    const has = (k) => a.find((x) => x === k || x.startsWith(`${k}=`));
    const val = (k) => { const i = a.findIndex((x) => x === k); if (i >= 0) return a[i + 1]; const x = a.find((y) => y.startsWith(`${k}=`)); return x ? x.slice(k.length + 1) : null; };
    if (has('--disk-usage')) return R([`Archived and active journals take up ${human(total())} in the file system.`]);
    const vs = has('--vacuum-size'); const vt = has('--vacuum-time'); const vf = has('--vacuum-files');
    if (vs || vt || vf || has('--rotate')) {
      if (!isRoot()) return E('Failed to open system journal: Permission denied (root 로 실행하세요)');
      const out = [];
      if (has('--rotate')) files().filter((f) => !f.archived).forEach((f) => { const nm = f.name.replace(/\.journal$/, `@${(f.node.serial = (f.node.serial || 0) + 1).toString(16).padStart(8, '0')}0000000000000000-000${Date.now().toString(16)}.journal`); f.parent.children[nm] = { ...f.node, jAge: 0 }; f.parent.children[f.name] = { ...f.node, size: 8388608, jAge: 0 }; });
      const opts = {};
      if (vs) { const b = parseSize(val('--vacuum-size')); if (b == null) return E(`Failed to parse size value: ${val('--vacuum-size')}`); opts.size = b; }
      if (vt) { const t = ageSec(val('--vacuum-time')); if (t == null) return E(`Failed to parse timestamp: ${val('--vacuum-time')}`); opts.time = t; }
      if (vf) { const n = parseInt(val('--vacuum-files'), 10); if (!(n >= 0)) return E(`Failed to parse n_max_files: ${val('--vacuum-files')}`); opts.count = n; }
      if (vs || vt || vf) out.push(...vacuum(opts).out);
      return R(out);
    }
    return origJ(a, stdin);
  };

  return { total, parseSize };
}
