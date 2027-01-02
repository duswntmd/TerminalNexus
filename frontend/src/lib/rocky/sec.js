// 체험 셸의 보안 점검 명령: sshd -t/-T(설정 검사·실제 적용값), semanage port/fcontext, restorecon,
// authselect, faillock, chage, grubby, lastlog, 그리고 설정 파일을 고칠 때 쓰는 sed·printf. 보안 점검 조치·SSH 포트 변경·root 비밀번호 재설정 절차서와 같은 흐름을 손으로 해 볼 수 있게 한다.
// shell.js 의 createRockyShell 안에서 installSec(ctx) 로 붙인다. 저장 상태(S)에 없던 값은 여기서 처음 만든다.

const SSHD_KEYS = {
  port: 'num', listenaddress: 'any', permitrootlogin: ['yes', 'no', 'prohibit-password', 'without-password', 'forced-commands-only'],
  passwordauthentication: 'yn', pubkeyauthentication: 'yn', permitemptypasswords: 'yn', x11forwarding: 'yn', usepam: 'yn',
  kbdinteractiveauthentication: 'yn', challengeresponseauthentication: 'yn', gssapiauthentication: 'yn', gssapicleanupcredentials: 'yn',
  printmotd: 'yn', maxauthtries: 'num', maxsessions: 'num', logingracetime: 'any', clientaliveinterval: 'num', clientalivecountmax: 'num',
  allowusers: 'any', allowgroups: 'any', denyusers: 'any', denygroups: 'any', include: 'any', subsystem: 'any', syslogfacility: 'any',
  loglevel: 'any', banner: 'any', hostkey: 'any', authorizedkeysfile: 'any', usedns: 'yn', ciphers: 'any', macs: 'any', kexalgorithms: 'any',
};
const SSHD_DEFAULT = {
  port: '22', permitrootlogin: 'prohibit-password', passwordauthentication: 'yes', pubkeyauthentication: 'yes', permitemptypasswords: 'no',
  maxauthtries: '6', maxsessions: '10', logingracetime: '120', clientaliveinterval: '0', clientalivecountmax: '3', x11forwarding: 'no', usepam: 'yes', usedns: 'no',
};
const SSHD_SHOW = ['port', 'listenaddress', 'permitrootlogin', 'passwordauthentication', 'pubkeyauthentication', 'permitemptypasswords', 'maxauthtries', 'maxsessions', 'logingracetime', 'clientaliveinterval', 'clientalivecountmax', 'x11forwarding', 'usepam', 'usedns', 'allowusers', 'allowgroups', 'banner'];
const SEL_PORTS = {
  ssh_port_t: ['22'], http_port_t: ['80', '81', '443', '488', '8008', '8009', '8443', '9000'], http_cache_port_t: ['8080', '8118', '8123', '10001-10010'],
  mysqld_port_t: ['1186', '3306', '63132-63164'], ntp_port_t: ['123'], smtp_port_t: ['25', '465', '587'], postgresql_port_t: ['5432', '9898'],
};

export function installSec(ctx) {
  const { S, C, R, E, getNode, resolve, mkdirp, isRoot, userInfo, now, pad, log, KERNEL, canRead, writeFile, toPath } = ctx;
  const file = (content, mode = '644') => ({ type: 'file', content, mode, owner: 'root', mtime: now() });
  const ensure = (path, content, mode) => {
    const p = path.split('/').filter(Boolean);
    if (!getNode(p)) mkdirp(p.slice(0, -1)).children[p[p.length - 1]] = file(content, mode);
  };
  const read = (path) => { const n = getNode(path.split('/').filter(Boolean)); return n && n.type === 'file' ? n.content : null; };

  // ---------- 처음 상태 ----------
  mkdirp(['etc', 'ssh', 'sshd_config.d']);
  ensure('/etc/ssh/sshd_config.d/50-redhat.conf', 'Include /etc/crypto-policies/back-ends/opensshserver.config\nSyslogFacility AUTHPRIV\nChallengeResponseAuthentication no\nGSSAPIAuthentication yes\nGSSAPICleanupCredentials no\nUsePAM yes\nX11Forwarding yes\nPrintMotd no', '600');
  ensure('/etc/security/faillock.conf', '# Configuration for locking the user after multiple failed\n# authentication attempts.\n#\n# deny = 3\n# fail_interval = 900\n# unlock_time = 600\n# even_deny_root\n# root_unlock_time = 900');
  ensure('/etc/security/pwquality.conf', '# Configuration for systemwide password quality limits\n#\n# minlen = 8\n# dcredit = 0\n# ucredit = 0\n# lcredit = 0\n# ocredit = 0\n# minclass = 0');
  ensure('/etc/login.defs', 'MAIL_DIR\t/var/spool/mail\nPASS_MAX_DAYS\t99999\nPASS_MIN_DAYS\t0\nPASS_WARN_AGE\t7\nUID_MIN\t\t\t 1000\nUID_MAX\t\t\t60000\nUMASK\t\t022\nENCRYPT_METHOD SHA512');
  S.sel ||= { ports: JSON.parse(JSON.stringify(SEL_PORTS)), fcontext: [], labeled: [] };
  S.authsel ||= { profile: 'sssd', features: [] };
  S.fail ||= { root: [['2026-10-28 03:12:44', '203.0.113.77'], ['2026-10-28 03:12:49', '203.0.113.77'], ['2026-10-28 03:12:55', '203.0.113.77']] };
  S.aging ||= {};
  S.grubArgs ||= 'ro crashkernel=1G-4G:192M,4G-64G:256M,64G-:512M resume=/dev/mapper/rl-swap rd.lvm.lv=rl/root rd.lvm.lv=rl/swap';
  S.grubDefault ||= null;

  // ---------- sshd 설정 읽기 ----------
  // 파일 순서대로 읽고(Include 는 그 자리에서 펼침) 첫 값이 이긴다. Port 와 ListenAddress 는 모두 모은다.
  function sshdParse() {
    const errors = []; const seen = {}; const ports = []; const listen = [];
    const walk = (path, depth) => {
      if (depth > 4) return;
      const content = read(path); if (content == null) return;
      content.split('\n').forEach((raw, i) => {
        const line = raw.replace(/#.*/, '').trim(); if (!line) return;
        const m = line.match(/^(\S+)\s*=?\s*(.*)$/); if (!m) return;
        const key = m[1].toLowerCase(); const val = m[2].trim();
        const kind = SSHD_KEYS[key];
        if (!kind) { errors.push(`${path}: line ${i + 1}: Bad configuration option: ${m[1]}`); return; }
        if (key === 'include') {
          const pat = val.split(/\s+/)[0];
          if (pat.endsWith('/*.conf')) {
            const dir = getNode(pat.replace(/\/\*\.conf$/, '').split('/').filter(Boolean));
            Object.keys(dir?.children || {}).filter((n) => n.endsWith('.conf')).sort().forEach((n) => walk(`${pat.replace(/\*\.conf$/, '')}${n}`, depth + 1));
          } else walk(pat, depth + 1);
          return;
        }
        if (!val) { errors.push(`${path} line ${i + 1}: missing argument.`); return; }
        if (kind === 'num' && !/^\d+$/.test(val)) { errors.push(key === 'port' ? `${path} line ${i + 1}: Badly formatted port number.` : `${path} line ${i + 1}: invalid number.`); return; }
        if (key === 'port' && (+val < 1 || +val > 65535)) { errors.push(`${path} line ${i + 1}: Badly formatted port number.`); return; }
        if (kind === 'yn' && !['yes', 'no'].includes(val.toLowerCase())) { errors.push(`${path} line ${i + 1}: unsupported option "${val}".`); return; }
        if (Array.isArray(kind) && !kind.includes(val.toLowerCase())) { errors.push(`${path} line ${i + 1}: unsupported option "${val}".`); return; }
        if (key === 'port') { if (!ports.includes(val)) ports.push(val); return; }
        if (key === 'listenaddress') { listen.push(val); return; }
        if (!(key in seen)) seen[key] = val;
      });
    };
    walk('/etc/ssh/sshd_config', 0);
    return { errors, eff: { ...SSHD_DEFAULT, ...seen }, ports: ports.length ? ports : ['22'], listen };
  }
  const sshdPorts = () => sshdParse().ports;
  const selPortType = (port) => Object.entries(S.sel.ports).find(([, list]) => list.some((p) => {
    if (p.includes('-')) { const [a, b] = p.split('-').map(Number); return +port >= a && +port <= b; }
    return p === String(port);
  }))?.[0];

  C.sshd = (a) => {
    if (!isRoot()) return E('sshd: no hostkeys available -- exiting.', 1);
    const { errors, eff, ports, listen } = sshdParse();
    if (errors.length) return E([...errors, `/etc/ssh/sshd_config: terminating, ${errors.length} bad configuration options`], 255);
    if (a.includes('-T')) {
      const out = [];
      SSHD_SHOW.forEach((k) => {
        if (k === 'port') ports.forEach((p) => out.push(`port ${p}`));
        else if (k === 'listenaddress') (listen.length ? listen : ['0.0.0.0', '[::]']).forEach((l) => out.push(`listenaddress ${/:\d+$/.test(l) ? l : `${l}:${ports[0]}`}`));
        else if (eff[k] != null) out.push(`${k} ${String(eff[k]).toLowerCase() === eff[k] || /^(allow|deny)/.test(k) || k === 'banner' ? eff[k] : eff[k].toLowerCase()}`);
      });
      return R(out);
    }
    if (a.includes('-t')) return R();
    return E('sshd re-exec requires execution with an absolute path', 1);
  };

  // systemctl start/restart/reload sshd: 설정 오류·SELinux 포트 문제면 실제처럼 실패하고 로그를 남긴다
  const origSystemctl = C.systemctl;
  C.systemctl = (a) => {
    const sub = a.find((x) => !x.startsWith('-'));
    const touchesSshd = ['start', 'restart', 'reload', 'try-restart', 'reload-or-restart'].includes(sub) && a.some((x) => /^sshd(\.service)?$/.test(x));
    if (touchesSshd && isRoot()) {
      const { errors, ports } = sshdParse();
      const pid = 1500 + Math.floor(Math.random() * 400);
      const blocked = S.selinux === 'Enforcing' ? ports.filter((p) => selPortType(p) !== 'ssh_port_t') : [];
      if (errors.length || blocked.length) {
        errors.forEach((e) => log(`sshd[${pid}]`, e));
        blocked.forEach((p) => { avc('sshd', 'name_bind', `src=${p}`, 'sshd_t', 'unreserved_port_t', 'tcp_socket'); log(`sshd[${pid}]`, `error: Bind to port ${p} on 0.0.0.0 failed: Permission denied.`); log(`sshd[${pid}]`, `error: Bind to port ${p} on :: failed: Permission denied.`); });
        if (!errors.length && blocked.length === ports.length) log(`sshd[${pid}]`, 'fatal: Cannot bind any address.');
        if (errors.length || blocked.length === ports.length) {
          log('systemd[1]', 'sshd.service: Main process exited, code=exited, status=255/EXCEPTION');
          log('systemd[1]', 'Failed to start OpenSSH server daemon.');
          if (S.services.sshd) Object.assign(S.services.sshd, { active: false, failCode: 255, failed: true });
          return E([`Job for sshd.service failed because the control process exited with error code.`, `See "systemctl status sshd.service" and "journalctl -xeu sshd.service" for details.`]);
        }
      }
      const r = origSystemctl(a);
      if (r.code === 0 && S.services.sshd) S.services.sshd.failCode = null;
      if (r.code === 0) ports.filter((p) => !blocked.includes(p)).forEach((p) => log(`sshd[${pid}]`, `Server listening on 0.0.0.0 port ${p}.`));
      return r;
    }
    return origSystemctl(a);
  };

  // ss·netstat: sshd 가 실제로 듣는 포트(SELinux 가 허용한 것만)로 바꿔 보여 준다
  const origSs = C.ss;
  C.ss = (a) => {
    const r = origSs(a);
    const ports = sshdPorts().filter((p) => S.selinux !== 'Enforcing' || selPortType(p) === 'ssh_port_t');
    if (ports.length === 1 && ports[0] === '22') return r;
    const out = [];
    r.out.forEach((l) => {
      const m = l.match(/^(.*?)(0\.0\.0\.0|\[::\]):22(\s+)(.*)$/);
      if (!m || !l.includes('sshd') && !/:22\s/.test(l)) { out.push(l); return; }
      ports.forEach((p) => { const la = `${m[2]}:${p}`; out.push(`${m[1]}${la}${' '.repeat(Math.max(1, 20 - la.length))}${m[4]}`); });
    });
    return R(out, r.code);
  };

  // ---------- SELinux ----------
  // ---------- SELinux boolean·거부 로그 ----------
  S.sel.bools ||= { httpd_can_network_connect: false, httpd_can_network_connect_db: false, httpd_use_nfs: false, httpd_enable_homedirs: false, ftpd_full_access: false, samba_enable_home_dirs: false, use_nfs_home_dirs: false };
  S.sel.boolsP ||= { ...S.sel.bools }; // -P 로 남긴 값 (재부팅 뒤 값)
  S.sel.avc ||= [];
  const avc = (comm, perm, extra, scon, tcon, tclass) => {
    const t = Date.now() / 1000;
    S.sel.avc.push({ at: Date.now(), line: `type=AVC msg=audit(${t.toFixed(3)}:${400 + S.sel.avc.length}): avc:  denied  { ${perm} } for  pid=${1500 + S.sel.avc.length} comm="${comm}" ${extra} scontext=system_u:system_r:${scon}:s0 tcontext=system_u:object_r:${tcon}:s0 tclass=${tclass} permissive=0` });
    if (S.sel.avc.length > 50) S.sel.avc.shift();
  };
  ctx.avc = avc;
  const onOff = (v) => (v ? 'on' : 'off');
  C.getsebool = (a) => {
    if (S.selinux === 'Disabled') return E('getsebool:  SELinux is disabled');
    const names = a.includes('-a') ? Object.keys(S.sel.bools).sort() : a.filter((x) => !x.startsWith('-'));
    if (!names.length) return E('usage:  getsebool -a or getsebool boolean...');
    const bad = names.find((n) => !(n in S.sel.bools)); if (bad) return E(`Error getting active value for ${bad}`);
    return R(names.map((n) => `${n} --> ${onOff(S.sel.bools[n])}`));
  };
  C.setsebool = (a) => {
    if (!isRoot()) return E('Could not change active booleans: Permission denied');
    const [name, val] = a.filter((x) => !x.startsWith('-'));
    if (!name || val == null) return E('usage:  setsebool [ -NPV ] boolean value | bool1=val1 bool2=val2...');
    if (!(name in S.sel.bools)) return E(`Boolean ${name} is not defined`);
    if (!/^(on|off|1|0|true|false)$/.test(val)) return E(`Illegal value for boolean ${name}=${val}`);
    S.sel.bools[name] = /^(on|1|true)$/.test(val);
    if (a.includes('-P')) S.sel.boolsP[name] = S.sel.bools[name];
    return R();
  };
  C.ausearch = (a) => {
    if (!isRoot()) return E('Error opening config file (Permission denied)');
    const recent = a.includes('recent'); const since = Date.now() - 10 * 60 * 1000;
    const list = S.sel.avc.filter((x) => !recent || x.at >= since);
    if (!list.length) return E('<no matches>', 1);
    return R(list.flatMap((x) => ['----', `time->${new Date(x.at).toString().replace(/ GMT.*$/, '')}`, x.line]));
  };
  C.audit2why = (a, stdin) => {
    const lines = (stdin || []).filter((l) => typeof l === 'string' && l.includes('avc:'));
    if (!lines.length) return E('Nothing to do');
    return R(lines.flatMap((l) => {
      const out = [l, ''];
      if (/name_bind|name_connect/.test(l)) out.push('\tWas caused by:', '\t\tMissing type enforcement (TE) allow rule.', '', l.includes('name_connect') ? '\t\t해당 boolean 을 켜면 됩니다: setsebool -P httpd_can_network_connect on' : '\t\t포트를 서비스용으로 등록하면 됩니다: semanage port -a -t <서비스>_port_t -p tcp <포트>', '');
      else out.push('\tWas caused by:', '\t\tMissing type enforcement (TE) allow rule.', '', '\t\t파일 표시를 확인하세요: semanage fcontext -a ... && restorecon -Rv <경로>', '');
      return out;
    }));
  };

  C.semanage = (a) => {
    const [obj, ...rest] = a;
    if (!['port', 'fcontext', 'boolean'].includes(obj)) return E(['usage: semanage [-h]', '                {import,export,login,user,port,ibpkey,ibendport,interface,module,node,fcontext,boolean,permissive,dontaudit}', `semanage: error: argument subcommand: invalid choice: '${obj || ''}'`], 2);
    if (rest.includes('-l')) {
      if (obj === 'port') return R(['SELinux Port Type              Proto    Port Number', '', ...Object.entries(S.sel.ports).sort().map(([t, ps]) => `${pad(t, 30)} tcp      ${ps.join(', ')}`)]);
      if (obj === 'fcontext') return R(['SELinux fcontext                                   type               Context', '', '/var/www(/.*)?                                     all files          system_u:object_r:httpd_sys_content_t:s0', ...S.sel.fcontext.map((f) => `${pad(f.spec, 50)} all files          system_u:object_r:${f.type}:s0`)]);
      return R(['SELinux boolean                State  Default Description', '', ...Object.keys(S.sel.bools).sort().map((n) => `${pad(n, 30)} (${pad(onOff(S.sel.bools[n]), 5)},${onOff(S.sel.boolsP[n]).padStart(5)})  Allow ${n.replace(/_/g, ' ').replace(/^(\w+) /, '$1 to ')}`)]);
    }
    if (!isRoot()) return E('ValueError: SELinux policy is not managed or store cannot be accessed.');
    const opt = (k) => { const i = rest.indexOf(k); return i >= 0 ? rest[i + 1] : null; };
    const add = rest.includes('-a'); const del = rest.includes('-d'); const mod = rest.includes('-m');
    const type = opt('-t'); const target = rest.filter((x, i) => !x.startsWith('-') && !['-t', '-p'].includes(rest[i - 1])).pop();
    if (obj === 'port') {
      const proto = opt('-p');
      if (!proto || !target) return E('ValueError: Protocol udp or tcp is required');
      const cur = selPortType(target);
      if (add) {
        if (!type) return E('ValueError: Type is required');
        if (!S.sel.ports[type]) return E(`ValueError: Type ${type} is invalid, must be a port type`);
        if (cur) return E(`ValueError: Port ${proto}/${target} already defined`);
        S.sel.ports[type].push(target); return R();
      }
      if (mod) {
        if (!S.sel.ports[type]) return E(`ValueError: Type ${type} is invalid, must be a port type`);
        if (!cur) return E(`ValueError: Port ${proto}/${target} is not defined`);
        S.sel.ports[cur] = S.sel.ports[cur].filter((p) => p !== target); S.sel.ports[type].push(target); return R();
      }
      if (del) {
        if (!cur) return E(`ValueError: Port ${proto}/${target} is not defined`);
        if (SEL_PORTS[cur]?.includes(target)) return E(`ValueError: Port ${proto}/${target} is defined in policy, cannot be deleted`);
        S.sel.ports[cur] = S.sel.ports[cur].filter((p) => p !== target); return R();
      }
    }
    if (obj === 'fcontext') {
      if (!target) return E('ValueError: File specification is required');
      if (add) { if (!type) return E('ValueError: Type is required'); S.sel.fcontext = S.sel.fcontext.filter((f) => f.spec !== target); S.sel.fcontext.push({ spec: target, type }); return R(); }
      if (del) { const n = S.sel.fcontext.length; S.sel.fcontext = S.sel.fcontext.filter((f) => f.spec !== target); return n === S.sel.fcontext.length ? E(`ValueError: File context for ${target} is not defined`) : R(); }
    }
    if (obj === 'boolean') return E('semanage boolean 대신 setsebool -P 이름 on 을 써 보세요');
    return E('usage: semanage port [-h] (-l | -a | -d | -m) [-t TYPE] [-p PROTO] port');
  };

  C.restorecon = (a) => {
    if (!isRoot()) return E('restorecon: SELinux: Could not set context: Operation not permitted');
    const verbose = a.some((x) => /^-\w*v/.test(x)); const rec = a.some((x) => /^-\w*R/.test(x));
    const targets = a.filter((x) => !x.startsWith('-'));
    if (!targets.length) return E('usage:  restorecon [-iIDFmnprRv0xT] [-e excludedir] pathname...');
    const out = [];
    const rules = S.sel.fcontext.map((f) => ({ ...f, re: new RegExp(`^${f.spec}$`) }));
    const visit = (path, node) => {
      const rule = rules.find((r) => r.re.test(path));
      if (rule && !S.sel.labeled.includes(path)) {
        S.sel.labeled.push(path);
        if (verbose) out.push(`Relabeled ${path} from unconfined_u:object_r:default_t:s0 to unconfined_u:object_r:${rule.type}:s0`);
      }
      if (rec && node.type === 'dir') Object.entries(node.children).forEach(([n, c]) => visit(`${path === '/' ? '' : path}/${n}`, c));
    };
    for (const t of targets) {
      const abs = '/' + resolve(t).join('/'); const node = getNode(resolve(t));
      if (!node) return E(`restorecon: lstat(${t}) failed: No such file or directory`, 255);
      visit(abs, node);
    }
    return R(out);
  };

  // ---------- 계정 잠금·만료 ----------
  C.authselect = (a) => {
    const [sub, ...rest] = a; const A = S.authsel;
    const remind = ['Make sure that SSSD service is configured and enabled. See SSSD documentation for more information.', ' '];
    if (sub === 'current') return R([`Profile ID: ${A.profile}`, `Enabled features:${A.features.length ? '' : ' None'}`, ...A.features.map((f) => `- ${f}`)]);
    if (sub === 'check') return R(['Current configuration is valid.']);
    if (sub === 'list') return R(['- minimal\t Local users only for minimal installations', '- sssd\t Enable SSSD for system authentication (also for local users only)', '- winbind\t Enable winbind for system authentication']);
    if (sub === 'list-features') return R(['with-custom-automount', 'with-custom-groups', 'with-faillock', 'with-mkhomedir', 'with-pamaccess', 'with-pwhistory', 'with-silent-lastlog', 'with-sudo', 'without-nullok']);
    if (!isRoot()) return E('[error] Unable to write to /etc/authselect: Permission denied');
    if (sub === 'enable-feature' || sub === 'disable-feature') {
      const f = rest[0]; if (!f) return E(`authselect ${sub}: missing feature name`);
      A.features = sub === 'enable-feature' ? [...new Set([...A.features, f])] : A.features.filter((x) => x !== f);
      return R(remind);
    }
    if (sub === 'select') {
      const [profile, ...feats] = rest.filter((x) => !x.startsWith('-'));
      if (!['minimal', 'sssd', 'winbind'].includes(profile)) return E(`[error] Profile "${profile || ''}" was not found`);
      A.profile = profile; A.features = feats; return R(remind);
    }
    if (sub === 'apply-changes') return R(['Changes were successfully applied.']);
    return E('Usage: authselect COMMAND [OPTIONS]  (current, check, list, list-features, select, enable-feature, disable-feature)');
  };

  C.faillock = (a) => {
    if (!isRoot()) return E('faillock: Error opening /var/run/faillock: Permission denied');
    const ui = a.indexOf('--user'); const user = ui >= 0 ? a[ui + 1] : null;
    if (user && !userInfo(user)) return E(`faillock: Unknown user: ${user}`);
    if (a.includes('--reset')) { if (user) delete S.fail[user]; else S.fail = {}; return R(); }
    const users = user ? [user] : S.users.filter((u) => u.uid === 0 || u.uid >= 1000).map((u) => u.name);
    const out = [];
    users.forEach((u) => {
      out.push(`${u}:`, 'When                Type  Source                                           Valid');
      (S.fail[u] || []).forEach(([w, src]) => out.push(`${w} RHOST ${pad(src, 48)} V`));
    });
    return R(out);
  };

  const today = () => new Date().toLocaleDateString('en-US', { month: 'short', day: '2-digit', year: 'numeric' });
  // 비밀번호 나이 만료: chage 로 정한 마지막 변경일 + 최대일이 지났거나 -d 0 으로 강제된 계정
  const pwExpired = (name) => {
    const g = S.aging?.[name]; if (!g) return null;
    if (g.last === 'password must be changed') return 'root enforced';
    if (g.expire && g.expire !== 'never' && new Date(g.expire) < new Date()) return 'account';
    if (+g.max < 0 || +g.max >= 99999) return null;
    const d = new Date(g.last); d.setDate(d.getDate() + +g.max);
    return d < new Date() ? 'password aged' : null;
  };
  ctx.pwExpired = pwExpired;
  const origSu = C.su;
  C.su = (a, stdin) => {
    const target = a.filter((x) => x !== '-' && x !== '-l' && x !== '--login')[0] || 'root';
    const why = target !== 'root' && pwExpired(target);
    if (why === 'account') return E(['Your account has expired; please contact your system administrator.', 'su: User account has expired'], 1);
    if (why) return E([`You are required to change your password immediately (${why})`, `Changing password for ${target}.`, 'su: Authentication token is no longer valid; new one required', '(체험판: 새 비밀번호를 묻는 단계에서 멈춘 것과 같습니다. 사람 계정은 passwd, 서비스 계정은 chage 로 만료 정책을 봅니다)'], 1);
    return origSu(a, stdin);
  };
  C.chage = (a) => {
    const name = a.filter((x, i) => !x.startsWith('-') && !/^-[mMWIE]$/.test(a[i - 1] || '')).pop();
    if (!name) return E('Usage: chage [options] LOGIN  (-l 조회, -M 최대일, -m 최소일, -W 경고일, -E 만료일, -d 0 다음 로그인 때 변경)');
    if (!userInfo(name)) return E(`chage: user '${name}' does not exist in /etc/passwd`);
    const defs = read('/etc/login.defs') || '';
    const def = (k, d) => (defs.match(new RegExp(`^${k}\\s+(\\d+)`, 'm')) || [])[1] || d;
    const g = S.aging[name] ||= { last: 'Oct 28, 2026', max: def('PASS_MAX_DAYS', '99999'), min: def('PASS_MIN_DAYS', '0'), warn: def('PASS_WARN_AGE', '7'), inactive: '-1', expire: 'never' };
    if (a.includes('-l')) {
      if (!isRoot() && name !== ctx.curUser()) return E('chage: Permission denied.');
      const exp = g.last === 'password must be changed' || +g.max >= 99999 || +g.max < 0 ? (g.last === 'password must be changed' ? 'password must be changed' : 'never') : (() => { const d = new Date(g.last); d.setDate(d.getDate() + +g.max); return d.toLocaleDateString('en-US', { month: 'short', day: '2-digit', year: 'numeric' }); })();
      return R([
        `Last password change\t\t\t\t\t: ${g.last}`, `Password expires\t\t\t\t\t: ${exp}`, `Password inactive\t\t\t\t\t: ${g.inactive === '-1' ? 'never' : g.inactive}`,
        `Account expires\t\t\t\t\t\t: ${g.expire}`, `Minimum number of days between password change\t\t: ${g.min}`,
        `Maximum number of days between password change\t\t: ${g.max}`, `Number of days of warning before password expires\t: ${g.warn}`,
      ]);
    }
    if (!isRoot()) return E('chage: Permission denied.');
    const opt = (k) => { const i = a.indexOf(k); return i >= 0 ? a[i + 1] : null; };
    for (const [k, f] of [['-M', 'max'], ['-m', 'min'], ['-W', 'warn'], ['-I', 'inactive']]) {
      const v = opt(k); if (v == null) continue;
      if (!/^-?\d+$/.test(v)) return E(`chage: invalid numeric argument '${v}'`, 2);
      g[f] = v;
    }
    if (opt('-E')) g.expire = opt('-E') === '-1' ? 'never' : opt('-E');
    if (opt('-d') === '0') g.last = 'password must be changed'; else if (opt('-d')) g.last = today();
    return R();
  };
  // passwd 로 비밀번호를 바꾸면 마지막 변경일을 오늘로
  // 계정 잠금: passwd -l/-u/-S, usermod -L/-U (잠기면 비밀번호 로그인 불가, shadow 해시 앞에 !)
  S.locked ||= {};
  const origPasswd = C.passwd;
  C.passwd = (a) => {
    const target = a.filter((x) => !x.startsWith('-'))[0] || ctx.curUser();
    if (a.some((x) => ['-l', '-u', '-S', '--lock', '--unlock', '--status'].includes(x))) {
      if (!userInfo(target)) return E(`passwd: Unknown user name '${target}'.`);
      if (a.includes('-S') || a.includes('--status')) {
        if (!isRoot() && target !== ctx.curUser()) return E('passwd: Only root can specify a user name.');
        const g = S.aging[target] || {};
        return R([`${target} ${S.locked[target] ? 'LK' : 'PS'} 2026-10-28 ${g.min || 0} ${g.max || 99999} ${g.warn || 7} ${g.inactive || -1} (${S.locked[target] ? 'Password locked.' : 'Password set, SHA512 crypt.'})`]);
      }
      if (!isRoot()) return E('passwd: Only root can specify a user name.');
      const lock = a.includes('-l') || a.includes('--lock');
      if (lock) S.locked[target] = true; else delete S.locked[target];
      return R([`${lock ? 'Locking' : 'Unlocking'} password for user ${target}.`, 'passwd: Success']);
    }
    const r = origPasswd(a);
    if (r.code === 0 && S.aging[target]) S.aging[target].last = today();
    return r;
  };

  const origUsermod = C.usermod;
  C.usermod = (a) => {
    const L = a.includes('-L'); const U = a.includes('-U');
    if (!L && !U) return origUsermod(a);
    if (!isRoot()) return E(['usermod: Permission denied.', 'usermod: cannot lock /etc/passwd; try again later.']);
    const name = a[a.length - 1]; if (!userInfo(name)) return E(`usermod: user '${name}' does not exist`, 6);
    if (L) S.locked[name] = true; else delete S.locked[name];
    const rest = a.filter((x) => x !== '-L' && x !== '-U');
    return rest.length > 1 ? origUsermod(rest) : R();
  };

  C.lastlog = (a) => {
    const ui = a.indexOf('-u'); const only = ui >= 0 ? a[ui + 1] : null;
    if (only && !userInfo(only)) return E(`lastlog: Unknown user or range: ${only}`);
    const rows = S.users.filter((u) => !only || u.name === only).map((u) => {
      if (u.name === S.base) return `${pad(u.name, 16)} pts/0    192.168.10.2     Wed Oct 28 09:00:05 +0900 2026`;
      if (u.name === 'root') return `${pad('root', 16)} tty1                      Mon Oct 26 17:42:10 +0900 2026`;
      return `${pad(u.name, 16)}                           **Never logged in**`;
    });
    return R(['Username         Port     From             Latest', ...rows]);
  };

  // ---------- 텍스트 처리: sed, printf ----------
  // sed: s///(g·i·숫자), d, p, a·i·c 텍스트, 주소(N, N,M, $, /정규식/), -n, -E·-r, -e 여러 개, -i[접미사]
  const breToJs = (re, ext) => (ext ? re : re.replace(/\\([(){}+?|])|([(){}+?|])/g, (m, esc, raw) => (esc ? esc : `\\${raw}`)));
  const parseAddr = (s, ext) => {
    if (s[0] === '$') return [{ last: true }, s.slice(1)];
    let m = s.match(/^(\d+)/); if (m) return [{ n: +m[1] }, s.slice(m[1].length)];
    if (s[0] === '/') { const end = s.indexOf('/', 1); if (end < 0) throw new Error('unterminated address regex'); return [{ re: new RegExp(breToJs(s.slice(1, end), ext)) }, s.slice(end + 1)]; }
    return [null, s];
  };
  const parseScript = (script, ext) => {
    let s = script.trim(); let a1 = null; let a2 = null;
    [a1, s] = parseAddr(s, ext);
    if (a1 && s[0] === ',') [a2, s] = parseAddr(s.slice(1), ext);
    s = s.trim(); const cmd = s[0];
    if (cmd === 's') {
      const d = s[1]; const parts = []; let cur = ''; let i = 2;
      for (; i < s.length && parts.length < 2; i++) { if (s[i] === '\\' && s[i + 1] === d) { cur += d; i++; } else if (s[i] === d) { parts.push(cur); cur = ''; } else cur += s[i]; }
      if (parts.length < 2) throw new Error(`unterminated \`s' command`);
      const flags = s.slice(i);
      const rep = parts[1].replace(/\$/g, '$$$$').replace(/\\(\d)/g, '$$$1').replace(/(^|[^\\])&/g, '$1$$&').replace(/\\&/g, '&').replace(/\\n/g, '\n').replace(/\\t/g, '\t');
      return { a1, a2, cmd, re: new RegExp(breToJs(parts[0], ext), (flags.includes('g') ? 'g' : '') + (/[iI]/.test(flags) ? 'i' : '')), rep, nth: +(flags.match(/\d+/) || [0])[0], print: flags.includes('p') };
    }
    if ('dp'.includes(cmd) && cmd) return { a1, a2, cmd };
    if ('aic'.includes(cmd) && cmd) return { a1, a2, cmd, text: s.slice(1).replace(/^\\?\s?/, '') };
    throw new Error(`unknown command: \`${cmd || ''}'`);
  };
  const sedRun = (lines, cmds, quiet) => {
    const out = []; const inRange = cmds.map(() => false);
    lines.forEach((line, idx) => {
      let l = line; let deleted = false; const before = []; const after = [];
      const isLast = idx === lines.length - 1;
      const hit = (ad) => (ad.last ? isLast : ad.n != null ? ad.n === idx + 1 : ad.re.test(l));
      for (let k = 0; k < cmds.length && !deleted; k++) {
        const c = cmds[k]; let on;
        if (!c.a1) on = true;
        else if (!c.a2) on = hit(c.a1);
        else if (inRange[k]) { on = true; if (hit(c.a2) || (c.a2.n != null && idx + 1 >= c.a2.n)) inRange[k] = false; }
        else if (hit(c.a1)) { on = true; inRange[k] = !(c.a2.n != null && c.a2.n <= idx + 1); }
        if (!on) continue;
        if (c.cmd === 's') {
          let n = 0; const nl = c.nth ? l.replace(new RegExp(c.re.source, c.re.flags.includes('g') ? c.re.flags : c.re.flags + 'g'), (...m) => (++n === c.nth ? m[0].replace(new RegExp(c.re.source, c.re.flags.replace('g', '')), c.rep) : m[0])) : l.replace(c.re, c.rep);
          if (nl !== l && c.print) after.unshift(nl);
          l = nl;
        } else if (c.cmd === 'd') deleted = true;
        else if (c.cmd === 'p') out.push(l);
        else if (c.cmd === 'a') after.push(c.text);
        else if (c.cmd === 'i') before.push(c.text);
        else if (c.cmd === 'c') { before.push(c.text); deleted = true; }
      }
      out.push(...before);
      if (!deleted && !quiet) out.push(...l.split('\n'));
      out.push(...after);
    });
    return out;
  };
  C.sed = (a, stdin) => {
    let quiet = false; let ext = false; let inplace = null; const scripts = []; const files = [];
    for (let i = 0; i < a.length; i++) {
      const x = a[i];
      if (x === '-n' || x === '--quiet') quiet = true;
      else if (x === '-E' || x === '-r') ext = true;
      else if (x === '-e') scripts.push(a[++i] || '');
      else if (/^-i/.test(x) || x.startsWith('--in-place')) inplace = x.replace(/^(-i|--in-place=?)/, '');
      else if (/^-[nEr]+$/.test(x)) { if (x.includes('n')) quiet = true; if (/[Er]/.test(x)) ext = true; }
      else if (!scripts.length) scripts.push(x);
      else files.push(x);
    }
    if (!scripts.length) return E(['Usage: sed [OPTION]... {script-only-if-no-other-script} [input-file]...', '  예: sed -i \'s/^#PermitRootLogin.*/PermitRootLogin no/\' /etc/ssh/sshd_config'], 1);
    let cmds;
    try { cmds = scripts.flatMap((sc) => sc.split(/;(?![^/]*\/[^/]*\/?[gip0-9]*$)/).filter((p) => p.trim())).map((sc) => parseScript(sc, ext)); } catch (e) { return E(`sed: -e expression #1, char ${scripts[0].length}: ${e.message}`); }
    if (!files.length) {
      if (inplace != null) return E('sed: no input files');
      return R(sedRun(stdin || [], cmds, quiet));
    }
    const out = []; const err = [];
    for (const f of files) {
      const parts = resolve(f); const node = getNode(parts);
      if (!node) { err.push(`sed: can't read ${f}: No such file or directory`); continue; }
      if (node.type === 'dir') { err.push(`sed: couldn't edit ${f}: not a regular file`); continue; }
      if (!canRead(node)) { err.push(`sed: can't read ${f}: Permission denied`); continue; }
      const res = sedRun(node.content ? node.content.split('\n') : [], cmds, quiet);
      if (inplace == null) { out.push(...res); continue; }
      if (inplace) { const e = writeFile([...parts.slice(0, -1), parts[parts.length - 1] + inplace], node.content); if (e) { err.push(`sed: couldn't open temporary file ${f}${inplace}: Permission denied`); continue; } }
      const e = writeFile(parts, res.join('\n'));
      if (e) err.push(`sed: couldn't open temporary file ${toPath(parts.slice(0, -1))}/sedXyZ12: Permission denied`);
    }
    return err.length ? E(err, err.length === files.length ? 2 : 4, out) : R(out);
  };

  C.printf = (a) => {
    if (!a.length) return E('printf: usage: printf format [arguments]', 2);
    const [fmt, ...args] = a; let out = ''; let i = 0;
    const once = () => fmt.replace(/\\n/g, '\n').replace(/\\t/g, '\t').replace(/\\r/g, '\r').replace(/%(-?\d*)([sdq%])/g, (m, w, t) => {
      if (t === '%') return '%';
      let v = args[i++] ?? (t === 'd' ? '0' : '');
      if (t === 'd') v = String(parseInt(v, 10) || 0);
      const n = Math.abs(+w || 0);
      return w.startsWith('-') ? v.padEnd(n) : v.padStart(n);
    });
    do { out += once(); } while (i < args.length && /%[sdq]/.test(fmt));
    const lines = out.split('\n'); const noNl = !out.endsWith('\n');
    if (!noNl) lines.pop();
    return R(lines, 0, { noNl });
  };

  // ---------- 현황 점검: df -T, systemctl --failed, last, dmidecode, journalctl -p ----------
  const origDf = C.df;
  C.df = (a, stdin) => {
    const wantT = a.some((x) => /^-\w*T/.test(x));
    const r = origDf(a.map((x) => (/^-\w*T/.test(x) ? x.replace('T', '') : x)).filter((x) => x !== '-'), stdin);
    if (!wantT || r.code) return r;
    const types = {};
    C.mount([]).out.forEach((l) => { const m = l.match(/^\S+ on (\S+) type (\S+)/); if (m) types[m[1]] = m[2]; });
    return R(r.out.map((l, i) => {
      if (i === 0) return l.replace(/^(Filesystem\s+)/, (m) => `${m}Type     `);
      const fs = l.split(/\s+/)[0]; const target = l.split(/\s+/).pop();
      const ty = /^(devtmpfs|tmpfs)$/.test(fs) ? fs : types[target] || 'xfs';
      const head = l.match(/^\S+\s+/)[0];
      return head + ty.padEnd(8) + ' ' + l.slice(head.length);
    }), 0);
  };

  const origSystemctl2 = C.systemctl;
  C.systemctl = (a) => {
    if (a.includes('--failed') || a.includes('--state=failed') || a[0] === 'list-units' && a.includes('--failed')) {
      const failed = Object.entries(S.services).filter(([, s]) => s.failed);
      return R(['  UNIT                        LOAD   ACTIVE SUB    DESCRIPTION', ...failed.map(([n, s]) => `● ${pad(n + '.service', 27)} loaded failed failed ${s.desc}`), '', `${failed.length} loaded units listed.`]);
    }
    const r = origSystemctl2(a);
    const sub = a.find((x) => !x.startsWith('-'));
    a.filter((x) => !x.startsWith('-') && x !== sub).map((u) => u.replace(/\.service$/, '')).forEach((u) => {
      const sv = S.services[u]; if (!sv) return;
      if (['start', 'restart', 'reload', 'try-restart', 'reload-or-restart'].includes(sub)) sv.failed = r.code !== 0 || !!sv.failCode;
      if (['stop', 'reset-failed'].includes(sub) && r.code === 0) sv.failed = false;
    });
    if (sub === 'reset-failed') { Object.values(S.services).forEach((s) => { s.failed = false; s.failCode = null; }); return R(); }
    return r;
  };

  C.last = (a) => {
    const ni = a.indexOf('-n'); const n = ni >= 0 ? +a[ni + 1] || 10 : 10;
    const rows = [
      `${pad(S.base, 8)} pts/0        192.168.10.2     Wed Oct 28 09:00   still logged in`,
      `reboot   system boot  ${KERNEL.slice(0, 16)} Wed Oct 28 09:00   still running`,
      `root     tty1                          Mon Oct 26 17:42 - 17:55  (00:13)`,
      `${pad(S.base, 8)} pts/0        192.168.10.2     Mon Oct 26 17:40 - 17:58  (00:18)`,
      `reboot   system boot  ${KERNEL.slice(0, 16)} Mon Oct 26 17:39 - 09:00 (1+15:21)`,
    ];
    return R([...rows.slice(0, n), '', 'wtmp begins Mon Oct 26 17:39:12 2026']);
  };

  C.dmidecode = (a) => {
    if (!isRoot()) return E('/sys/firmware/dmi/tables/smbios_entry_point: Permission denied\nScanning /dev/mem for entry point.\n/dev/mem: Permission denied');
    const si = a.indexOf('-s');
    const vals = { 'system-manufacturer': 'QEMU', 'system-product-name': 'Standard PC (Q35 + ICH9, 2009)', 'system-serial-number': 'Not Specified', 'bios-version': '4.2023.08-4', 'bios-vendor': 'Proxmox distribution of EDK II' };
    if (si >= 0) { const k = a[si + 1]; return k in vals ? R([vals[k]]) : E(`Invalid string keyword: ${k}`, 2); }
    return R(['# dmidecode 3.6', 'Getting SMBIOS data from sysfs.', 'SMBIOS 3.0.0 present.', '', 'Handle 0x0100, DMI type 1, 27 bytes', 'System Information', `\tManufacturer: ${vals['system-manufacturer']}`, `\tProduct Name: ${vals['system-product-name']}`, '\tVersion: pc-q35-9.0', `\tSerial Number: ${vals['system-serial-number']}`, '\tUUID: 9a3f0c1e-2b7d-4e8f-9a1b-2c3d4e5f6a7b', '\tWake-up Type: Power Switch', '', '# 물리 서버라면 여기에 HPE, ProLiant DL380 Gen10, 서버 시리얼이 나옵니다 (유지보수 계약 확인용).']);
  };

  const origJournal = C.journalctl;
  C.journalctl = (a, stdin) => {
    const pi = a.indexOf('-p');
    if (pi < 0) return origJournal(a, stdin);
    const lvl = a[pi + 1] || '';
    const rest = a.filter((x, i) => i !== pi && i !== pi + 1);
    const r = origJournal(rest.includes('-n') ? rest : [...rest, '-n', '200'], stdin);
    if (r.code) return r;
    const re = /^(err|3|crit|2|alert|1|emerg|0)$/.test(lvl) ? /error|fail|fatal|denied|cannot|bad |invalid/i : /^(warning|4)$/.test(lvl) ? /warn|error|fail|fatal|denied|cannot|bad |invalid/i : /./;
    const lines = r.out.filter((l) => re.test(l));
    return R(lines.length ? lines : ['-- No entries --']);
  };

  // ---------- 커널 부팅 항목 ----------
  const kernels = () => Object.keys(getNode(['boot'])?.children || {}).filter((n) => n.startsWith('vmlinuz-') && !n.includes('rescue')).map((n) => n.replace('vmlinuz-', '')).sort().reverse();
  C.grubby = (a) => {
    const ks = kernels(); const def = S.grubDefault && ks.includes(S.grubDefault) ? S.grubDefault : ks[0] || KERNEL;
    if (a.includes('--default-kernel')) return R([`/boot/vmlinuz-${def}`]);
    if (a.includes('--default-index')) return R([String(Math.max(0, ks.indexOf(def)))]);
    const info = a.find((x) => x.startsWith('--info'));
    if (info) {
      const want = info.split('=')[1] || a[a.indexOf(info) + 1];
      const list = want === 'ALL' ? ks : ks.filter((k) => `/boot/vmlinuz-${k}` === want || want === 'DEFAULT' && k === def);
      if (!list.length) return E(`The param ${want} is incorrect`);
      return R(list.flatMap((k, i) => [`index=${ks.indexOf(k)}`, `kernel="/boot/vmlinuz-${k}"`, `args="${S.grubArgs}"`, 'root="/dev/mapper/rl-root"', `initrd="/boot/initramfs-${k}.img"`, `title="Rocky Linux (${k}) 9.6 (Blue Onyx)"`, `id="${'a1b2c3d4e5f60718293a4b5c6d7e8f90'}-${k}"`].concat(i < list.length - 1 ? [] : [])));
    }
    if (!isRoot()) return E('grubby: error: Permission denied');
    const sd = a.find((x) => x.startsWith('--set-default'));
    if (sd) {
      const v = sd.includes('=') ? sd.split('=')[1] : a[a.indexOf(sd) + 1];
      const k = (v || '').replace('/boot/vmlinuz-', '');
      if (!ks.includes(k)) return E(`The param ${v} is incorrect`);
      S.grubDefault = k; return R([`The default is /boot/loader/entries/a1b2c3d4e5f60718293a4b5c6d7e8f90-${k}.conf with index ${ks.indexOf(k)} and kernel /boot/vmlinuz-${k}`]);
    }
    const upd = a.find((x) => x.startsWith('--update-kernel'));
    if (upd) {
      const argOf = (k) => { const x = a.find((y) => y.startsWith(k)); if (!x) return null; return (x.includes('=') ? x.slice(x.indexOf('=') + 1) : a[a.indexOf(x) + 1] || '').replace(/^["']|["']$/g, ''); };
      const add = argOf('--args'); const rm = argOf('--remove-args');
      let args = S.grubArgs.split(' ');
      if (rm) rm.split(' ').forEach((r) => { args = args.filter((x) => x !== r && x.split('=')[0] !== r); });
      if (add) add.split(' ').forEach((x) => { args = args.filter((y) => y.split('=')[0] !== x.split('=')[0]); args.push(x); });
      S.grubArgs = args.join(' '); return R();
    }
    return E('Usage: grubby [OPTION...]  (--default-kernel, --info=ALL, --set-default=/boot/vmlinuz-..., --update-kernel=ALL --args="...")');
  };
}
