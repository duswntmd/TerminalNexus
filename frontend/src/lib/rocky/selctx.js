// 체험 셸의 SELinux 파일 표시(context): ls -Z, chcon, matchpathcon, restorecon(바꾸기 전후 표시), id -Z,
// 그리고 httpd 가 설정(DocumentRoot·<Directory>)과 SELinux 표시를 따라 200/403/404 를 돌려주는 curl.
// "웹 폴더를 /data/www 로 옮겼더니 403" 을 손으로 풀어 보게 하려는 것이다.
// 표시는 파일 노드의 se 에 저장한다. 없으면 가장 가까운 윗 폴더의 se, 그것도 없으면 기본 정책(POLICY)을 따른다.
// 그래서 mv 는 표시를 그대로 들고 가고, 새로 만든 파일은 폴더 표시를 물려받는다(실제와 같다).
// shell.js 맨 아래에서 installSec 뒤에 installSelCtx(ctx) 로 붙인다 (ls·curl·systemctl·restorecon 을 감싼다).

const POLICY = [
  ['/var/www/cgi-bin', 'httpd_sys_script_exec_t'], ['/var/www', 'httpd_sys_content_t'], ['/var/log/httpd', 'httpd_log_t'], ['/var/log', 'var_log_t'],
  ['/etc/httpd', 'httpd_config_t'], ['/etc', 'etc_t'], ['/root', 'admin_home_t'], ['/tmp', 'user_tmp_t'], ['/usr/bin', 'bin_t'], ['/usr/sbin', 'bin_t'],
  ['/usr', 'usr_t'], ['/var/lib', 'var_lib_t'], ['/var', 'var_t'], ['/srv', 'var_t'], ['/opt', 'usr_t'], ['/boot', 'boot_t'], ['/dev', 'device_t'], ['/proc', 'proc_t'],
  ['/run', 'var_run_t'], ['/mnt', 'mnt_t'], ['/media', 'mnt_t'],
];
// httpd(httpd_t) 가 읽을 수 있는 표시
const HTTPD_READ = ['httpd_sys_content_t', 'httpd_sys_rw_content_t', 'httpd_sys_ra_content_t', 'httpd_sys_script_exec_t', 'public_content_t', 'public_content_rw_t'];
const FORBIDDEN_HTML = ['<!DOCTYPE HTML PUBLIC "-//IETF//DTD HTML 2.0//EN">', '<html><head>', '<title>403 Forbidden</title>', '</head><body>', '<h1>Forbidden</h1>', "<p>You don't have permission to access this resource.</p>", '</body></html>'];
const NOTFOUND_HTML = ['<!DOCTYPE HTML PUBLIC "-//IETF//DTD HTML 2.0//EN">', '<html><head>', '<title>404 Not Found</title>', '</head><body>', '<h1>Not Found</h1>', '<p>The requested URL was not found on this server.</p>', '</body></html>'];

export function basePolicy(path) {
  if (path === '/') return 'root_t';
  if (path === '/home') return 'home_root_t';
  if (/^\/home\/[^/]+$/.test(path)) return 'user_home_dir_t';
  if (path.startsWith('/home/')) return 'user_home_t';
  if (path === '/tmp') return 'tmp_t';
  const hit = POLICY.find(([p]) => path === p || path.startsWith(p + '/'));
  return hit ? hit[1] : 'default_t';
}

export function installSelCtx({ S, C, R, E, getNode, resolve, mkdirp, isRoot, installed, log, now }) {
  S.sel ||= { ports: {}, fcontext: [], labeled: [] };
  S.sel.avc ||= [];
  const abs = (parts) => '/' + parts.join('/');
  const split = (path) => path.split('/').filter(Boolean);

  // 예전 저장 상태(labeled 목록)는 노드 표시로 옮긴다
  if (S.sel.labeled?.length) {
    S.sel.labeled.forEach((p) => { const n = getNode(split(p)); const t = expected(p); if (n) n.se = t; });
    S.sel.labeled = [];
  }

  function rule(path) {
    // 직접 등록한 규칙(semanage fcontext -a)이 기본 정책보다 먼저다. 나중에 등록한 것이 이긴다.
    for (let i = S.sel.fcontext.length - 1; i >= 0; i--) {
      try { if (new RegExp(`^${S.sel.fcontext[i].spec}$`).test(path)) return S.sel.fcontext[i].type; } catch { /* 잘못된 식은 건너뜀 */ }
    }
    return null;
  }
  function expected(path) { return rule(path) || basePolicy(path); }
  function labelOf(parts) {
    for (let i = parts.length; i >= 0; i--) {
      const n = getNode(parts.slice(0, i));
      if (n?.se) return n.se;
    }
    return basePolicy(abs(parts));
  }
  const userPart = (parts, type) => {
    const p = abs(parts);
    const fromSe = parts.some((_, i) => getNode(parts.slice(0, i + 1))?.se);
    if (fromSe || type === 'default_t' || /^\/(home|root|tmp)(\/|$)/.test(p)) return 'unconfined_u';
    return 'system_u';
  };
  const ctxStr = (parts) => { const t = labelOf(parts); return `${userPart(parts, t)}:object_r:${t}:s0`; };
  // 폴더 표시를 바꾸기 전에 아이들의 지금 표시를 고정한다 (-R 없이 바꾸면 아이들은 그대로여야 하므로)
  const freezeChildren = (node, parts) => {
    if (node.type !== 'dir') return;
    Object.entries(node.children).forEach(([name, ch]) => { if (!ch.se) ch.se = labelOf([...parts, name]); });
  };
  const walk = (parts, node, rec, fn) => {
    fn(parts, node);
    if (rec && node.type === 'dir') Object.entries(node.children).forEach(([name, ch]) => walk([...parts, name], ch, rec, fn));
  };

  // ---------- ls -Z ----------
  const origLs = C.ls;
  C.ls = (a, stdin) => {
    const hasZ = a.some((x) => x === '--context' || /^-[a-zA-Z]*Z/.test(x));
    if (!hasZ) return origLs(a, stdin);
    const fl = new Set(a.filter((x) => /^-[a-zA-Z]+$/.test(x)).join('').replace(/-/g, '').split(''));
    const targets = a.filter((x) => !x.startsWith('-'));
    if (!targets.length) targets.push('.');
    const long = fl.has('l'), dirOnly = fl.has('d'), all = fl.has('a') || fl.has('A');
    const out = []; const err = [];
    const line = (parts, name) => {
      const lab = ctxStr(parts);
      if (!long) return `${lab} ${name}`;
      const r = origLs(['-ld', abs(parts)]);
      const segs = r.out[0];
      const prefix = Array.isArray(segs) ? segs[0].t : String(segs);
      const m = prefix.match(/^(\S+) (\d+) (\S+) +(\S+) +(\S+) (.*)$/);
      if (!m) return `${lab} ${name}`;
      return [{ t: `${m[1].replace(/\.?$/, '.')} ${m[2]} ${m[3]} ${m[4]} ${lab} ${m[5]} ${m[6]}` }, Array.isArray(segs) ? { ...segs[1], t: name } : { t: name }];
    };
    const dirs = [];
    targets.forEach((t) => {
      const parts = resolve(t); const n = getNode(parts);
      if (!n) err.push(`ls: cannot access '${t}': No such file or directory`);
      else if (n.type === 'dir' && !dirOnly) dirs.push([t, n, parts]);
      else out.push(line(parts, t));
    });
    dirs.forEach(([t, n, parts], idx) => {
      const chk = origLs(['-d', t]);
      if (chk.err.length) { err.push(...chk.err); return; }
      const probe = origLs([t]);
      if (probe.err.length) { err.push(...probe.err); return; }
      if (out.length || dirs.length > 1) { if (idx || out.length) out.push(''); out.push(`${t}:`); }
      let names = Object.keys(n.children).sort();
      if (!all) names = names.filter((x) => !x.startsWith('.'));
      if (long) out.push(`total ${names.length * 4}`);
      names.forEach((x) => out.push(line([...parts, x], x)));
    });
    return { out, err, code: err.length ? 2 : 0 };
  };

  C.id = ((origId) => (a, stdin) => (a.includes('-Z') ? R(['unconfined_u:unconfined_r:unconfined_t:s0-s0:c0.c1023']) : origId(a, stdin)))(C.id || (() => R()));

  // ---------- chcon: 잠깐 바꾸기 (restorecon·전체 다시 표시하면 되돌아감) ----------
  C.chcon = (a) => {
    const rec = a.some((x) => /^-\w*R/.test(x)); const verbose = a.some((x) => /^-\w*v/.test(x));
    const i = a.indexOf('-t'); let type = i >= 0 ? a[i + 1] : null;
    const ref = a.find((x) => x.startsWith('--reference='));
    const files = a.filter((x, k) => !x.startsWith('-') && a[k - 1] !== '-t');
    if (ref) { const rp = resolve(ref.slice(12)); if (!getNode(rp)) return E(`chcon: failed to get security context of '${ref.slice(12)}': No such file or directory`); type = labelOf(rp); }
    if (!type && i < 0 && files.length >= 2 && files[0].split(':').length >= 3) type = files.shift().split(':')[2];
    if (!type || !files.length) return E(["chcon: missing operand", "Try 'chcon --help' for more information."]);
    const out = []; const err = [];
    for (const f of files) {
      const parts = resolve(f); const n = getNode(parts);
      if (!n) { err.push(`chcon: cannot access '${f}': No such file or directory`); continue; }
      const to = `unconfined_u:object_r:${type}:s0`;
      if (!/^[a-z0-9_]+_t$/.test(type)) { err.push(`chcon: failed to change context of '${f}' to '${to}': Invalid argument`); continue; }
      if (!isRoot()) { err.push(`chcon: failed to change context of '${f}' to '${to}': Operation not permitted`); continue; }
      if (!rec) freezeChildren(n, parts);
      walk(parts, n, rec, (p, node) => { node.se = type; if (verbose) out.push(`changing security context of '${abs(p)}'`); });
    }
    return { out, err, code: err.length ? 1 : 0 };
  };

  // mv 는 표시를 그대로 들고 간다: 옮기기 전에 지금 표시를 노드에 적어 둔다
  const origMv = C.mv;
  if (origMv) C.mv = (a, stdin) => {
    const files = a.filter((x) => !x.startsWith('-'));
    files.slice(0, -1).forEach((f) => { const p = resolve(f); const n = getNode(p); if (n && !n.se) n.se = labelOf(p); });
    return origMv(a, stdin);
  };

  // ---------- matchpathcon: 규칙상 "이래야 한다" ----------
  C.matchpathcon = (a) => {
    const verify = a.includes('-V'); const files = a.filter((x) => !x.startsWith('-'));
    if (!files.length) return E('usage:  matchpathcon [-V] [-N] [-h] [-f file_contexts_file] [-p prefix] [-P policy_root_path] filepath...');
    const out = []; const err = [];
    files.forEach((f) => {
      const parts = resolve(f); const p = abs(parts); const want = `system_u:object_r:${expected(p)}:s0`;
      if (!verify) { out.push(`${p}\t${want}`); return; }
      if (!getNode(parts)) { err.push(`matchpathcon(${p}) failed: No such file or directory`); return; }
      const have = ctxStr(parts);
      if (labelOf(parts) === expected(p)) out.push(`${p} verified.`);
      else out.push(`${p} has context ${have}, should be ${want}`);
    });
    return { out, err, code: err.length ? 1 : 0 };
  };

  // ---------- restorecon: 규칙대로 다시 표시 ----------
  C.restorecon = (a) => {
    const verbose = a.some((x) => /^-\w*v/.test(x)); const rec = a.some((x) => /^-\w*R/.test(x)); const dry = a.some((x) => /^-\w*n/.test(x));
    const targets = a.filter((x) => !x.startsWith('-'));
    if (!targets.length) return E('usage:  restorecon [-iIDFmnprRv0xT] [-e excludedir] pathname...');
    if (!isRoot() && !dry) return E('restorecon: SELinux: Could not set context: Operation not permitted');
    const out = [];
    for (const t of targets) {
      const parts = resolve(t); const node = getNode(parts);
      if (!node) return E(`restorecon: lstat(${t}) failed: No such file or directory`, 255);
      if (!rec && !dry) freezeChildren(node, parts);
      const changes = [];
      walk(parts, node, rec, (p, n) => {
        const have = labelOf(p); const want = expected(abs(p));
        if (have !== want) changes.push([p, n, have, want]);
      });
      changes.forEach(([p, n, have, want]) => {
        const u = userPart(p, have);
        if (verbose || dry) out.push(`${dry ? 'Would relabel' : 'Relabeled'} ${abs(p)} from ${u}:object_r:${have}:s0 to ${u}:object_r:${want}:s0`);
        if (!dry) n.se = want;
      });
    }
    return R(out);
  };

  // ---------- httpd 설정 읽기 ----------
  // 자주 쓰는 지시어. 이것과 한두 글자만 다른 이름은 오타로 본다 (모르는 지시어 전체를 막지는 않는다)
  const DIRECTIVES = ['SSLEngine', 'SSLCertificateFile', 'SSLCertificateKeyFile', 'SSLCertificateChainFile', 'SSLCACertificateFile', 'SSLProtocol', 'SSLCipherSuite', 'SSLHonorCipherOrder', 'ServerRoot', 'ServerName', 'ServerAdmin', 'DocumentRoot', 'DirectoryIndex', 'ErrorLog', 'CustomLog', 'LogLevel', 'LogFormat', 'Listen', 'Include', 'IncludeOptional', 'Require', 'AllowOverride', 'Options', 'AddDefaultCharset', 'EnableSendfile', 'KeepAlive', 'Timeout', 'Redirect', 'ProxyPass', 'ProxyPassReverse', 'Header', 'RewriteEngine', 'RewriteRule', 'RewriteCond'];
  const near = (a, b) => {
    if (Math.abs(a.length - b.length) > 2) return false;
    const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
    for (let j = 1; j <= b.length; j++) d[0][j] = j;
    for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    return d[a.length][b.length] <= 2;
  };
  const typo = (word) => word.length >= 6 && !DIRECTIVES.some((k) => k.toLowerCase() === word.toLowerCase()) && DIRECTIVES.some((k) => near(k.toLowerCase(), word.toLowerCase()));
  const read = (path) => { const n = getNode(split(path)); return n && n.type === 'file' ? n.content : null; };
  function httpdConf() {
    const res = { root: '/var/www/html', dirs: [], errors: [], warnings: [], listen: [] };
    const parseFile = (path, depth) => {
      if (depth > 3) return;
      const text = read(path); if (text == null) return;
      let open = null;
      text.split('\n').forEach((raw, i) => {
        const line = raw.replace(/^\s+|\s+$/g, ''); if (!line || line.startsWith('#')) return;
        let m;
        const word = line.split(/\s+/)[0];
        if (/^[A-Za-z]+$/.test(word) && typo(word)) { res.errors.push(`AH00526: Syntax error on line ${i + 1} of ${path}:`, `Invalid command '${word}', perhaps misspelled or defined by a module not included in the server configuration`); return; }
        if ((m = line.match(/^IncludeOptional\s+(\S+)/i) || line.match(/^Include\s+(\S+)/i))) {
          const pat = m[1].replace(/^"|"$/g, ''); const full = pat.startsWith('/') ? pat : `/etc/httpd/${pat}`;
          if (full.endsWith('/*.conf')) {
            const dir = getNode(split(full.slice(0, -7)));
            Object.keys(dir?.children || {}).filter((n) => n.endsWith('.conf')).sort().forEach((n) => parseFile(`${full.slice(0, -6)}${n}`, depth + 1));
          } else parseFile(full, depth + 1);
        } else if ((m = line.match(/^DocumentRoot\s+"?([^"\s]+)"?/i))) res.root = m[1].replace(/\/$/, '') || '/';
        else if ((m = line.match(/^Listen\s+(\S+)/i))) res.listen.push(m[1]);
        else if ((m = line.match(/^<Directory\s+"?([^">\s]+)"?\s*>/i))) {
          if (open) res.errors.push(`AH00526: Syntax error on line ${i + 1} of ${path}:`, `<Directory> 안에 <Directory> 를 또 열 수 없습니다.`);
          open = { path: m[1].replace(/\/$/, '') || '/', granted: null, file: path, line: i + 1 };
        } else if (/^<\/Directory>/i.test(line)) {
          if (!open) res.errors.push(`AH00526: Syntax error on line ${i + 1} of ${path}:`, '</Directory> without matching <Directory> section');
          else { res.dirs.push(open); open = null; }
        } else if ((m = line.match(/^Require\s+all\s+(granted|denied)/i))) { if (open) open.granted = m[1].toLowerCase() === 'granted'; }
      });
      if (open) res.errors.push(`AH00526: Syntax error on line ${open.line} of ${path}:`, `${path}:${open.line}: <Directory> was not closed.`);
    };
    parseFile('/etc/httpd/conf/httpd.conf', 0);
    if (!getNode(split(res.root))) res.warnings.push(`AH00112: Warning: DocumentRoot [${res.root}] does not exist`);
    return res;
  }
  const granted = (conf, path) => {
    const hits = conf.dirs.filter((d) => d.granted != null && (d.path === '/' || path === d.path || path.startsWith(d.path + '/')));
    if (!hits.length) return true;
    hits.sort((x, y) => x.path.length - y.path.length);
    return hits[hits.length - 1].granted;
  };
  const errLog = (mod, msg) => {
    const d = new Date();
    const stamp = `${d.toDateString().slice(0, 10)} ${d.toTimeString().slice(0, 8)}.${String(d.getMilliseconds()).padStart(3, '0')}${String(d.getMilliseconds() * 7 % 1000).padStart(3, '0')} ${d.getFullYear()}`;
    const dir = mkdirp(['var', 'log', 'httpd']);
    const f = dir.children.error_log ||= { type: 'file', content: '', mode: '644', owner: 'root', mtime: now() };
    const pid = S.services.httpd?.pid || 2345;
    const lineTxt = `[${stamp}] [${mod}] [pid ${pid}:tid ${pid + 22}] ${msg}`;
    f.content = f.content ? `${f.content}\n${lineTxt}` : lineTxt; f.mtime = now();
  };
  const avc = (perm, path, tcon, tclass, permissive) => {
    const t = Date.now() / 1000; const k = S.sel.avc.length;
    const name = path.split('/').pop() || '/';
    S.sel.avc.push({ at: Date.now(), line: `type=AVC msg=audit(${t.toFixed(3)}:${600 + k}): avc:  denied  { ${perm} } for  pid=${S.services.httpd?.pid || 2345} comm="httpd" ${tclass === 'dir' ? `name="${name}"` : `path="${path}"`} dev="dm-0" ino=${33554500 + k} scontext=system_u:system_r:httpd_t:s0 tcontext=unconfined_u:object_r:${tcon}:s0 tclass=${tclass} permissive=${permissive ? 1 : 0}` });
    if (S.sel.avc.length > 50) S.sel.avc.shift();
    if (installed('setroubleshoot-server')) log('setroubleshoot[3021]', `SELinux is preventing /usr/sbin/httpd from ${perm} access on the ${tclass} ${path}. For complete SELinux messages run: sealert -l 7f3c2a10-5d4e-4b61-9a0e-2c8d6b1e4f90`);
  };

  // httpd -t / apachectl configtest
  const configtest = () => {
    const c = httpdConf();
    if (c.errors.length) return E(c.errors, 1);
    return R([...c.warnings, 'Syntax OK']);
  };
  C.apachectl = (a) => {
    if (!installed('httpd')) return E('-bash: apachectl: command not found', 127);
    if (a[0] === 'configtest' || a[0] === '-t') return configtest();
    return E('apachectl 은 configtest 만 연습할 수 있어요. 시작·재시작은 systemctl restart httpd 로 하세요.');
  };
  C.httpd = (a) => {
    if (!installed('httpd')) return E('-bash: httpd: command not found', 127);
    if (a.includes('-t')) return configtest();
    if (a.includes('-v')) return R(['Server version: Apache/2.4.62 (Rocky Linux)', 'Server built:   Oct 21 2025 00:00:00']);
    return E('httpd 는 직접 실행하지 말고 systemctl start httpd 로 켜세요. (설정 검사는 httpd -t)');
  };

  // systemctl start/restart/reload httpd: 설정을 그때 읽는다 (고치고 재시작 안 하면 반영 안 됨)
  const origSystemctl = C.systemctl;
  C.systemctl = (a) => {
    const sub = a.find((x) => !x.startsWith('-'));
    const starts = ['start', 'restart', 'reload', 'try-restart', 'reload-or-restart'].includes(sub) || (sub === 'enable' && a.includes('--now'));
    if (!(starts && isRoot() && a.some((x) => /^httpd(\.service)?$/.test(x)) && installed('httpd'))) return origSystemctl(a);
    const c = httpdConf();
    if (c.errors.length) {
      c.errors.forEach((e) => log('httpd[2290]', e));
      log('systemd[1]', 'httpd.service: Main process exited, code=exited, status=1/FAILURE');
      log('systemd[1]', 'Failed to start The Apache HTTP Server.');
      if (S.services.httpd) Object.assign(S.services.httpd, { active: false, failCode: 1, failed: true });
      return E(['Job for httpd.service failed because the control process exited with error code.', 'See "systemctl status httpd.service" and "journalctl -xeu httpd.service" for details.']);
    }
    const r = origSystemctl(a);
    if (r.code === 0 && S.services.httpd) S.services.httpd.failCode = null;
    if (r.code === 0) { S.httpdLive = { root: c.root, dirs: c.dirs }; c.warnings.forEach((w) => log('httpd[2290]', w)); }
    return r;
  };

  // curl: httpd 가 듣고 있으면 설정·파일·SELinux 순서로 따져서 응답한다
  const origCurl = C.curl;
  C.curl = (a, stdin) => {
    const url = a.filter((x) => !x.startsWith('-')).pop() || '';
    const m = url.match(/^(?:https?:\/\/)?(localhost|127\.0\.0\.1)(?::(\d+))?(\/[^\s]*)?$/);
    const svc = S.services.httpd;
    if (!m || !svc?.active || +(m[2] || 80) !== (svc.port || 80)) return origCurl(a, stdin);
    const head = a.includes('-I') || a.includes('--head');
    const conf = S.httpdLive || httpdConf();
    const rel = (m[3] || '/').split('?')[0];
    const root = conf.root === '/' ? '' : conf.root;
    const fsPath = rel.endsWith('/') ? `${root}${rel}index.html` : `${root}${rel}`;
    const parts = split(fsPath);
    // 기본 문서 폴더에 아직 아무것도 없으면 원래 동작(시험 페이지)
    if (conf.root === '/var/www/html' && rel === '/' && !getNode(parts)) return origCurl(a, stdin);
    const reply = (status, body) => (head
      ? R([`HTTP/1.1 ${status}`, `Date: ${new Date().toUTCString()}`, 'Server: Apache/2.4.62 (Rocky Linux)', 'Content-Type: text/html; charset=UTF-8'])
      : R(body));
    if (!granted(conf, fsPath)) {
      errLog('authz_core:error', `[client ::1:51234] AH01630: client denied by server configuration: ${fsPath}`);
      return reply('403 Forbidden', FORBIDDEN_HTML);
    }
    const node = getNode(parts);
    if (!node) {
      if (rel === '/' && !getNode(split(conf.root))) errLog('core:error', `(2)No such file or directory: [client ::1:51234] AH00035: access to / denied (filesystem path '${conf.root}') because search permissions are missing on a component of the path`);
      return reply('404 Not Found', NOTFOUND_HTML);
    }
    if (S.selinux !== 'Disabled') {
      const rootParts = split(conf.root);
      const nfsOk = S.sel.bools?.httpd_use_nfs;
      const okType = (t) => HTTPD_READ.includes(t) || (t === 'nfs_t' && nfsOk);
      let bad = null;
      for (let i = rootParts.length; i <= parts.length; i++) {
        const p = parts.slice(0, i); const t = labelOf(p);
        if (!okType(t)) { bad = { p, t, dir: i < parts.length || getNode(p)?.type === 'dir' }; break; }
      }
      if (bad) {
        const permissive = S.selinux === 'Permissive';
        avc(bad.dir ? 'search' : 'getattr', abs(bad.p), bad.t, bad.dir ? 'dir' : 'file', permissive);
        if (!permissive) {
          if (bad.dir) errLog('core:error', `(13)Permission denied: [client ::1:51234] AH00035: access to ${rel} denied (filesystem path '${fsPath}') because search permissions are missing on a component of the path`);
          else errLog('core:error', `(13)Permission denied: [client ::1:51234] AH00132: file permissions deny server access: ${fsPath}`);
          return reply('403 Forbidden', FORBIDDEN_HTML);
        }
      }
    }
    if (node.type === 'dir') return reply('403 Forbidden', FORBIDDEN_HTML);
    return reply('200 OK', node.content === '' ? [] : node.content.split('\n'));
  };

  return { labelOf, expected, httpdConf };
}
