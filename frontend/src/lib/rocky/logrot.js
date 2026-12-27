// 체험 셸의 gzip·gunzip·zcat 과 logrotate(-d 미리 보기, -f 강제, -v 자세히).
// 설정 해석은 lib/logrotate.js 를 웹 점검 도구와 함께 쓴다. shell.js 에서 installLogrotate(ctx) 로 붙인다.
import { parseLogrotate, effectiveOpts } from '../logrotate.js';

const CONF = `# see "man logrotate" for details

# global options do not affect preceding include directives

# rotate log files weekly
weekly

# keep 4 weeks worth of backlogs
rotate 4

# create new (empty) log files after rotating old ones
create

# use date as a suffix of the rotated file
dateext

# uncomment this if you want your log files compressed
#compress

# packages drop log rotation information into this directory
include /etc/logrotate.d

# system-specific logs may be also be configured here.`;

const RSYSLOG = `/var/log/cron
/var/log/maillog
/var/log/messages
/var/log/secure
/var/log/spooler
{
    missingok
    sharedscripts
    postrotate
        /usr/bin/systemctl -s HUP kill rsyslog.service >/dev/null 2>&1 || true
    endscript
}`;

const DNF = `/var/log/hawkey.log {
    missingok
    notifempty
    rotate 4
    weekly
    create
}`;

const TABOO = /(\.rpmsave|\.rpmorig|\.rpmnew|\.disabled|\.dpkg-old|\.dpkg-dist|\.bak|\.swp|~|,v)$/;
const sizeOf = (n) => n.size ?? new TextEncoder().encode(n.content || '').length;
const gzSize = (b) => (b ? Math.max(30, Math.ceil(b * 0.1)) : 20);

export function installLogrotate(ctx) {
  const { S, C, E, getNode, mkdirp, now, isRoot } = ctx;
  const P = (path) => path.split('/').filter(Boolean);
  const ensure = (path, content) => {
    const parts = P(path); if (getNode(parts)) return;
    mkdirp(parts.slice(0, -1)).children[parts[parts.length - 1]] = { type: 'file', content, mode: '644', owner: 'root', mtime: now() };
  };
  ensure('/etc/logrotate.conf', CONF);
  ensure('/etc/logrotate.d/rsyslog', RSYSLOG);
  ensure('/etc/logrotate.d/dnf', DNF);
  ensure('/var/lib/logrotate/logrotate.status', 'logrotate state -- version 2');

  const today = () => { const d = new Date(Date.now() + 9 * 3600000); return d.toISOString().slice(0, 10).replace(/-/g, ''); };
  const nodeAt = (path) => getNode(P(path));
  const dirOf = (path) => getNode(P(path).slice(0, -1));
  const base = (path) => P(path).pop();

  // ---------- gzip / gunzip / zcat ----------
  const gzOne = (path, keep, err, out, verbose) => {
    const n = nodeAt(path);
    if (!n) { err.push(`gzip: ${path}: No such file or directory`); return; }
    if (n.type === 'dir') { err.push(`gzip: ${path} is a directory -- ignored`); return; }
    if (/\.gz$/.test(path)) { err.push(`gzip: ${path} already has .gz suffix -- unchanged`); return; }
    const d = dirOf(path); const name = base(path);
    if (d.children[name + '.gz']) { err.push(`gzip: ${path}.gz already exists; not overwritten`); return; }
    const orig = sizeOf(n);
    d.children[name + '.gz'] = { type: 'file', content: '', size: gzSize(orig), gz: { content: n.content || '', size: n.size ?? null }, mode: n.mode, owner: n.owner, mtime: n.mtime };
    if (!keep) delete d.children[name];
    if (verbose) out.push(`${path}:\t ${orig ? (100 - (gzSize(orig) / orig) * 100).toFixed(1) : '0.0'}% -- ${keep ? 'created' : 'replaced with'} ${path}.gz`);
  };
  const gunOne = (path, keep, err) => {
    const n = nodeAt(path);
    if (!n) { err.push(`gzip: ${path}: No such file or directory`); return; }
    if (!/\.gz$/.test(path)) { err.push(`gzip: ${path}: unknown suffix -- ignored`); return; }
    const d = dirOf(path); const name = base(path).replace(/\.gz$/, '');
    if (d.children[name]) { err.push(`gzip: ${path.replace(/\.gz$/, '')} already exists; not overwritten`); return; }
    const g = n.gz || { content: '', size: Math.max(0, (n.size || 0) * 10) };
    d.children[name] = { type: 'file', content: g.content, ...(g.size != null ? { size: g.size } : {}), mode: n.mode, owner: n.owner, mtime: n.mtime };
    if (!keep) delete d.children[base(path)];
  };
  const files = (a) => a.filter((x) => !x.startsWith('-'));
  C.gzip = (a) => {
    const fl = a.filter((x) => x.startsWith('-')).join('');
    const list = files(a);
    if (!list.length) return E('gzip: compressed data not written to a terminal. Use -f to force compression.\nFor help, type: gzip -h');
    const err = []; const out = [];
    if (/d/.test(fl)) list.forEach((f) => gunOne(f, /k/.test(fl), err));
    else list.forEach((f) => gzOne(f, /k/.test(fl), err, out, /v/.test(fl)));
    return { out, err, code: err.length ? 1 : 0 };
  };
  C.gunzip = (a) => C.gzip(['-d', ...a]);
  C.zcat = (a) => {
    const out = []; const err = [];
    files(a).forEach((f) => {
      const n = nodeAt(f);
      if (!n) { err.push(`gzip: ${f}: No such file or directory`); return; }
      if (!n.gz) { err.push(`gzip: ${f}: not in gzip format`); return; }
      if (n.gz.content) out.push(...n.gz.content.split('\n'));
    });
    return { out, err, code: err.length ? 1 : 0 };
  };

  // ---------- logrotate ----------
  // 설정 파일과 include(폴더면 안의 파일 전부)를 읽어 블록 목록을 만든다
  const loadConfig = (path, log, errs, seen = new Set(), inherited = {}) => {
    const n = nodeAt(path);
    if (!n) { errs.push(`error: cannot stat ${path}: No such file or directory`); return []; }
    if (n.type === 'dir') {
      return Object.keys(n.children).sort().filter((k) => !TABOO.test(k)).flatMap((k) => loadConfig(`${path.replace(/\/$/, '')}/${k}`, log, errs, seen, inherited));
    }
    if (seen.has(path)) return [];
    seen.add(path);
    log.push(`reading config file ${path}`);
    const p = parseLogrotate(n.content || '');
    p.errors.forEach((e) => errs.push(e.unknown ? `error: ${path}:${e.line} unknown option '${e.unknown}' -- ignoring line` : `error: ${path}:${e.line} ${e.msg}`));
    const g = { ...inherited, ...p.globals };
    const own = p.blocks.map((b) => ({ ...b, opts: effectiveOpts(g, b), file: path }));
    const inc = p.includes.filter((i) => i.scope === 'global').flatMap((i) => loadConfig(i.path, log, errs, seen, g));
    return [...own, ...inc];
  };
  const expand = (pattern) => {
    const parts = P(pattern); const last = parts.pop(); const d = getNode(parts);
    if (!d || d.type !== 'dir') return [];
    if (!/[*?]/.test(last)) return d.children[last] ? [pattern] : [];
    const re = new RegExp('^' + last.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\?/g, '.') + '$');
    return Object.keys(d.children).filter((k) => re.test(k) && d.children[k].type !== 'dir').sort().map((k) => '/' + [...parts, k].join('/'));
  };
  const human = (b) => `${b} bytes`;

  C.logrotate = (a) => {
    if (!isRoot()) return E('error: error setting owner of /var/lib/logrotate/logrotate.status: Operation not permitted (sudo 로 실행하세요)');
    const debug = a.includes('-d') || a.includes('--debug');
    const force = a.includes('-f') || a.includes('--force');
    const verbose = debug || a.includes('-v') || a.includes('--verbose');
    const confs = a.filter((x, i) => !x.startsWith('-') && a[i - 1] !== '-s');
    if (!confs.length) return E(['logrotate 3.18.0 - Copyright (C) 1995-2001 Red Hat, Inc.', 'Usage: logrotate [-dfv?] [-d|--debug] [-f|--force] [-s|--state=statefile] <configfile>']);
    const log = []; const errs = []; let code = 0;
    if (debug) log.push('WARNING: logrotate in debug mode does nothing except printing debug messages!  Consider using verbose mode (-v) instead if this is not what you want.', '');
    const blocks = confs.flatMap((c) => loadConfig(c, log, errs));
    log.push('Reading state from file: /var/lib/logrotate/logrotate.status', `Handling ${blocks.length} logs`);
    blocks.forEach((b) => {
      const o = b.opts;
      const keep = o.rotate || 0;
      log.push('', `rotating pattern: ${b.paths.join(' ')} ${o.size ? `${o.size} bytes` : o.period ? `${o.period} ` : 'weekly '}(${keep} rotations)`);
      log.push(`${o.notifempty ? 'empty log files are not rotated' : 'empty log files are rotated'}, old logs are removed`);
      let rotated = 0;
      b.paths.forEach((pat) => {
        const hits = expand(pat);
        if (!hits.length) {
          if (o.missingok) { log.push(`considering log ${pat}`, `  log ${pat} does not exist -- skipping`); }
          else { errs.push(`error: stat of ${pat} failed: No such file or directory`); code = 1; }
          return;
        }
        hits.forEach((path) => {
          const n = nodeAt(path); const sz = sizeOf(n);
          log.push(`considering log ${path}`);
          if (o.notifempty && !sz) { log.push('  log does not need rotating (log is empty)'); return; }
          const big = o.size ? sz >= o.size : o.maxsize ? sz >= o.maxsize : false;
          if (!force && !big) { log.push(o.size ? `  log does not need rotating ('size' ${human(o.size)} not reached: ${sz})` : `  log does not need rotating (log has been rotated at ${new Date(Date.now() + 9 * 3600000).toISOString().slice(0, 10)} 00:00, which is less than a ${o.period === 'daily' ? 'day' : o.period === 'monthly' ? 'month' : 'week'} ago)`); return; }
          log.push(`  log needs rotating${big ? ` (size ${sz} >= ${o.size || o.maxsize})` : ' (forced)'}`);
          rotated++;
          rotateOne(path, n, o, log, debug, errs);
        });
      });
      const post = o.scripts?.postrotate;
      if (rotated && post?.length) {
        log.push('running postrotate script');
        if (!debug) post.forEach((line) => { const m = line.match(/systemctl\s+(?:-s\s+HUP\s+kill|reload|restart|kill\s+-s\s+HUP)\s+(\S+?)(?:\.service)?(?:\s|$)/); if (m && S.services[m[1]]) S.services[m[1]].reopened = Date.now(); });
      }
    });
    if (code === 0 && errs.length) code = 1;
    return { out: verbose ? log : [], err: errs, code };
  };

  function rotateOne(path, n, o, log, debug, errs) {
    const d = dirOf(path); const name = base(path);
    const ext = o.compress && !o.delaycompress ? '.gz' : '';
    const keep = o.rotate || 0;
    const mk = (src, gz) => ({ type: 'file', content: gz ? '' : src.content || '', ...(gz ? { size: gzSize(sizeOf(src)), gz: { content: src.content || '', size: src.size ?? null } } : src.size != null ? { size: src.size } : {}), mode: src.mode, owner: src.owner, mtime: now() });
    if (o.dateext) {
      const target = `${name}-${today()}`;
      if (d.children[target] || d.children[target + '.gz']) { errs.push(`error: destination ${path}-${today()}${ext} already exists, skipping rotation`); return; }
      log.push(`${o.copytruncate ? 'copying' : 'renaming'} ${path} to ${path}-${today()}`);
      if (debug) return;
      d.children[target] = mk(n, false);
      if (ext) { d.children[target + '.gz'] = mk(n, true); delete d.children[target]; log.push('compressing log with: /bin/gzip'); }
      const old = Object.keys(d.children).filter((k) => k.startsWith(name + '-') && /-\d{8}(\.gz)?$/.test(k)).sort();
      old.slice(0, Math.max(0, old.length - keep)).forEach((k) => { log.push(`removing old log ${path.replace(/[^/]+$/, '')}${k}`); delete d.children[k]; });
    } else {
      const nm = (i, gz) => `${name}.${i}${gz ? '.gz' : ''}`;
      // 가장 오래된 것부터 지우고 한 칸씩 민다
      for (let i = keep + 5; i >= 1; i--) {
        const cur = d.children[nm(i, true)] ? nm(i, true) : d.children[nm(i, false)] ? nm(i, false) : null;
        if (!cur) continue;
        if (i >= keep) { log.push(`removing old log ${path}.${i}${cur.endsWith('.gz') ? '.gz' : ''}`); if (!debug) delete d.children[cur]; continue; }
        log.push(`renaming ${path}.${i}${cur.endsWith('.gz') ? '.gz' : ''} to ${path}.${i + 1}${cur.endsWith('.gz') ? '.gz' : ''}`);
        if (!debug) { d.children[nm(i + 1, cur.endsWith('.gz'))] = d.children[cur]; delete d.children[cur]; }
      }
      if (keep === 0) { log.push(`${o.copytruncate ? 'truncating' : 'removing'} ${path} (rotate 0)`); if (!debug) { if (o.copytruncate) { n.content = ''; n.size = 0; } else delete d.children[name]; } return; }
      log.push(`${o.copytruncate ? 'copying' : 'renaming'} ${path} to ${path}.1`);
      if (!debug) {
        d.children[nm(1, false)] = mk(n, false);
        // delaycompress: 방금 돌린 .1 은 두고 .2 를 압축
        if (o.compress && o.delaycompress && d.children[nm(2, false)]) { d.children[nm(2, true)] = mk(d.children[nm(2, false)], true); delete d.children[nm(2, false)]; log.push(`compressing log with: /bin/gzip (${path}.2)`); }
        if (ext) { d.children[nm(1, true)] = mk(n, true); delete d.children[nm(1, false)]; log.push('compressing log with: /bin/gzip'); }
      }
    }
    if (o.copytruncate) { log.push(`truncating ${path}`); if (!debug) { n.content = ''; n.size = 0; n.mtime = now(); } }
    else if (o.create !== false) {
      const c = o.create || {};
      log.push(`creating new ${path} mode = 0${(c.mode || n.mode || '644').slice(-3)} uid = ${c.owner || n.owner} gid = ${c.group || c.owner || n.owner}`);
      if (!debug) d.children[name] = { type: 'file', content: '', mode: (c.mode || n.mode || '644').slice(-3), owner: c.owner || n.owner, mtime: now() };
    } else if (!debug) delete d.children[name];
  }
}
