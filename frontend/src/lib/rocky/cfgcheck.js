// 설정 검사 명령: visudo -c, firewall-cmd --check-config, systemd-analyze verify
// 고친 설정을 적용하기 전에 문법만 읽어 보는 명령들. 실제와 같은 출력과 종료 코드를 낸다.
export function installCfgCheck({ S, C, R, E, getNode, resolve, isRoot, userInfo, curUser, now = () => new Date().toString() }) {
  const split = (p) => p.split('/').filter(Boolean);
  const fileAt = (p) => { const n = getNode(split(p)); return n && n.type === 'file' ? n : null; };

  // ---------- sudoers ----------
  const ALIAS = /^(User|Runas|Host|Cmnd)_Alias\s+[A-Z][A-Z0-9_]*\s*=\s*\S/;
  const SPEC = /^(%?[A-Za-z0-9_.+-]+|ALL|[A-Z][A-Z0-9_]*)\s+[A-Za-z0-9_.,!-]+\s*=\s*(\([^)]*\)\s*)?((NOPASSWD|PASSWD|SETENV|NOEXEC):\s*)*(ALL|\/\S.*|[A-Z][A-Z0-9_]*|!\/\S.*)$/;
  const badLine = (text) => {
    const lines = text.split('\n');
    for (let i = 0; i < lines.length; i++) {
      const l = lines[i].replace(/\s+$/, '');
      if (!l.trim() || /^\s*#(?!include)/.test(l) || /^[#@]include(dir)?\s+\S/.test(l)) continue;
      if (/^Defaults([:@!>][^\s]+)?\s+\S/.test(l) || ALIAS.test(l) || SPEC.test(l.trim())) continue;
      return i + 1;
    }
    return 0;
  };
  const checkSudoers = (path, out, err) => {
    const n = fileAt(path);
    if (!n) { err.push(`visudo: unable to open ${path}: No such file or directory`); return 1; }
    const line = badLine(n.content || '');
    if (line) { err.push(`${path}:${line}:1: syntax error`, `>>> ${path}: syntax error near line ${line} <<<`); return 1; }
    if ((n.mode || '440') !== '440') { err.push(`${path}: bad permissions, should be mode 0440`); return 1; }
    out.push(`${path}: parsed OK`);
    return 0;
  };
  C.visudo = (a) => {
    if (!isRoot()) return E('visudo: /etc/sudoers: Permission denied');
    const check = a.some((x) => /^-\w*c/.test(x) || x === '--check');
    if (!check) return E('체험판에서는 visudo -c (검사) 와 visudo -cf 파일 만 할 수 있어요. 편집은 vi 로 하되 고친 뒤 꼭 visudo -c 로 검사하세요.');
    const fi = a.findIndex((x) => /^-\w*f$/.test(x) || x === '--file');
    const one = fi >= 0 ? a[fi + 1] : a.find((x) => !x.startsWith('-'));
    const out = []; const err = []; let bad = 0;
    if (one) bad += checkSudoers('/' + resolve(one).join('/'), out, err);
    else {
      bad += checkSudoers('/etc/sudoers', out, err);
      const dir = getNode(['etc', 'sudoers.d']);
      Object.keys(dir?.children || {}).filter((k) => !k.includes('.') && !k.endsWith('~')).sort().forEach((k) => { bad += checkSudoers(`/etc/sudoers.d/${k}`, out, err); });
    }
    return { out, err, code: bad ? 1 : 0 };
  };

  // ---------- sudo 가 sudoers 규칙을 읽어 판정 ----------
  // 규칙: { who, runas, nopasswd, cmds: ['ALL' | '/usr/bin/systemctl restart orderapi' ...], text }
  const sources = () => {
    const list = ['/etc/sudoers'];
    const main = fileAt('/etc/sudoers')?.content || '';
    if (/^[#@]includedir\s+\/etc\/sudoers\.d\s*$/m.test(main)) Object.keys(getNode(['etc', 'sudoers.d'])?.children || {}).filter((k) => !k.includes('.') && !k.endsWith('~')).sort().forEach((k) => list.push(`/etc/sudoers.d/${k}`));
    return list;
  };
  const rules = () => {
    const out = [];
    for (const p of sources()) {
      const text = fileAt(p)?.content || '';
      const line = badLine(text);
      if (line) return { error: [`>>> ${p}: syntax error near line ${line} <<<`, `sudo: parse error in ${p} near line ${line}`, 'sudo: no valid sudoers sources found, quitting', '(체험판: sudoers 가 틀리면 wheel 사용자도 sudo 를 못 씁니다. 그래서 visudo 로 고치거나 고친 뒤 visudo -c 로 검사합니다. 이미 열어 둔 root 창이 없으면 tn-reset 으로 처음 상태로 되돌리세요)'] };
      text.split('\n').forEach((raw) => {
        const l = raw.trim(); if (!l || l.startsWith('#') || l.startsWith('@') || l.startsWith('Defaults') || /_Alias\s/.test(l)) return;
        const m = l.match(/^(\S+)\s+\S+\s*=\s*(?:\(([^)]*)\)\s*)?((?:(?:NOPASSWD|PASSWD|SETENV|NOEXEC):\s*)*)(.+)$/); if (!m) return;
        out.push({ who: m[1], runas: m[2] || 'root', nopasswd: /NOPASSWD:/.test(m[3]), cmds: m[4].split(',').map((x) => x.trim()).filter(Boolean), tags: m[3].trim() });
      });
    }
    return { list: out };
  };
  const mine = (user, list) => list.filter((r) => r.who === 'ALL' || r.who === user || (r.who.startsWith('%') && (userInfo(user)?.groups || []).includes(r.who.slice(1))));
  const DIRS = ['/usr/bin', '/usr/sbin', '/bin', '/sbin', '/usr/local/bin'];
  const allows = (r, argv) => r.cmds.some((c) => {
    if (c === 'ALL') return true;
    if (c.startsWith('!')) return false;
    const [path, ...want] = c.split(/\s+/);
    const name = argv[0] || '';
    const same = name.includes('/') ? name === path : DIRS.includes(path.slice(0, path.lastIndexOf('/'))) && path.split('/').pop() === name;
    if (!same) return false;
    if (!want.length) return true;
    if (want.length === 1 && want[0] === '""') return argv.length === 1;
    return want.join(' ') === argv.slice(1).join(' ');
  });
  const host = () => S.hostname || 'rocky';
  const listFor = (user) => {
    const rs = rules(); if (rs.error) return E(rs.error);
    const mineR = mine(user, rs.list);
    if (!mineR.length) return R([`User ${user} is not allowed to run sudo on ${host()}.`]);
    return R([`User ${user} may run the following commands on ${host()}:`, ...mineR.map((r) => `    (${r.runas}) ${r.tags ? r.tags + ' ' : ''}${r.cmds.join(', ')}`)]);
  };
  /** sudo 를 쓸 수 있으면 null, 아니면 오류 결과 */
  const sudoCheck = (a) => {
    const user = curUser();
    const rs = rules(); if (rs.error) return E(rs.error);
    const mineR = mine(user, rs.list);
    if (!mineR.length) return E(`${user} is not in the sudoers file.  This incident will be reported.`);
    const shellLike = a[0] === '-i' || a[0] === '-s' || (a[0] === 'su');
    const argv = shellLike ? ['ALL'] : a.filter((x, i) => x !== '-E' && x !== '-u' && a[i - 1] !== '-u');
    if (mineR.some((r) => (shellLike ? r.cmds.includes('ALL') : allows(r, argv)))) return null;
    const shown = shellLike ? '/bin/bash' : [argv[0].includes('/') ? argv[0] : `/usr/bin/${argv[0]}`, ...argv.slice(1)].join(' ');
    return E(`Sorry, user ${user} is not allowed to execute '${shown}' as root on ${host()}.`);
  };
  const origSudo = C.sudo;
  C.sudo = (a, stdin) => {
    if (a[0] === '-l' || a[0] === '--list') {
      const ui = a.indexOf('-U');
      if (ui >= 0) { if (!isRoot()) return E('sudo: you are not permitted to use the -U option'); if (!userInfo(a[ui + 1])) return E(`sudo: unknown user ${a[ui + 1]}`); return listFor(a[ui + 1]); }
      return isRoot() ? listFor('root') : listFor(curUser());
    }
    return origSudo(a, stdin);
  };

  // ---------- firewalld ----------
  const origFw = C['firewall-cmd'];
  C['firewall-cmd'] = (a, ...rest) => {
    if (!a.includes('--check-config')) return origFw(a, ...rest);
    if (!isRoot()) return E('Authorization failed.', 11);
    return R(['success']);
  };

  // ---------- systemd-analyze verify ----------
  const SECTIONS = ['Unit', 'Service', 'Install', 'Socket', 'Timer', 'Mount', 'Path', 'Target'];
  const KEYS = ['Description', 'Documentation', 'After', 'Before', 'Requires', 'Wants', 'BindsTo', 'PartOf', 'Conflicts', 'ConditionPathExists', 'StartLimitIntervalSec', 'StartLimitBurst',
    'Type', 'ExecStart', 'ExecStartPre', 'ExecStartPost', 'ExecStop', 'ExecReload', 'Restart', 'RestartSec', 'User', 'Group', 'WorkingDirectory', 'Environment', 'EnvironmentFile', 'PIDFile', 'TimeoutStartSec', 'TimeoutStopSec', 'LimitNOFILE', 'KillMode', 'SuccessExitStatus', 'StandardOutput', 'StandardError', 'SyslogIdentifier', 'PrivateTmp', 'NoNewPrivileges', 'ProtectSystem', 'ProtectHome', 'ReadWritePaths', 'RemainAfterExit',
    'WantedBy', 'RequiredBy', 'Alias', 'Also', 'OnCalendar', 'OnBootSec', 'OnUnitActiveSec', 'Persistent', 'Unit', 'ListenStream', 'What', 'Where', 'Options'];
  C['systemd-analyze'] = (a) => {
    if (a[0] !== 'verify') return E(a[0] ? `체험판의 systemd-analyze 는 verify 만 있어요` : 'Too few arguments.');
    const files = a.slice(1).filter((x) => !x.startsWith('-'));
    if (!files.length) return E('Too few arguments.');
    const err = []; let fatal = 0; // 모르는 키·섹션은 경고만(종료 코드 0), 실행 파일 문제는 오류
    const PATHS = ['/usr/local/sbin', '/usr/local/bin', '/usr/sbin', '/usr/bin'];
    // 체험판 파일 시스템에는 /usr/bin 실행 파일이 없으므로, 셸이 아는 명령이면 있는 것으로 본다
    const exe = (p) => !!fileAt(p) || (/^\/(usr\/)?s?bin\/[^/]+$/.test(p) && typeof C[p.split('/').pop()] === 'function');
    for (const f of files) {
      const path = '/' + resolve(f).join('/'); const n = fileAt(path);
      if (!n) { err.push(`Failed to prepare filename ${f}: No such file or directory`); fatal++; continue; }
      let sec = null; let hasExec = false; let svc = false;
      (n.content || '').split('\n').forEach((raw, i) => {
        const l = raw.trim(); if (!l || l.startsWith('#') || l.startsWith(';')) return;
        let m;
        if ((m = l.match(/^\[(.+)\]$/))) { sec = m[1]; if (sec === 'Service') svc = true; if (!SECTIONS.includes(sec)) err.push(`${path}:${i + 1}: Unknown section '${sec}'. Ignoring.`); return; }
        if (!(m = l.match(/^([A-Za-z]+)\s*=\s*(.*)$/))) { err.push(`${path}:${i + 1}: Missing '=', ignoring line.`); return; }
        if (!sec) { err.push(`${path}:${i + 1}: Assignment outside of section. Ignoring.`); return; }
        if (!KEYS.includes(m[1])) err.push(`${path}:${i + 1}: Unknown key name '${m[1]}' in section '${sec}', ignoring.`);
        if (m[1] === 'ExecStart') {
          hasExec = true;
          const cmd = m[2].replace(/^[-@:+!]+/, '').split(/\s+/)[0];
          if (cmd && !cmd.startsWith('/')) { if (!PATHS.some((d) => exe(`${d}/${cmd}`))) { err.push(`${path}:${i + 1}: Executable "${cmd}" not found in path "${PATHS.join(':')}"`); fatal++; } }
          else if (cmd && !exe(cmd)) { err.push(`${f.split('/').pop()}: Command ${cmd} is not executable: No such file or directory`); fatal++; }
        }
      });
      if (svc && !hasExec) { err.push(`${f.split('/').pop()}: Service has no ExecStart=, ExecStop=, or SuccessAction=. Refusing.`); fatal++; }
    }
    return { out: [], err, code: fatal ? 1 : 0 };
  };
  // ---------- dos2unix / unix2dos: 줄 끝 CRLF <-> LF ----------
  const conv = (name, toUnix) => (a) => {
    const files = a.filter((x) => !x.startsWith('-'));
    if (!files.length) return E(`${name}: 파일 이름을 주세요 (예: ${name} backup.sh)`);
    const out = []; const err = [];
    files.forEach((p) => {
      const n = getNode(resolve(p));
      if (!n) { err.push(`${name}: ${p}: No such file or directory`, `${name}: Skipping ${p}, not a regular file.`); return; }
      if (n.type !== 'file') { err.push(`${name}: Skipping ${p}, not a regular file.`); return; }
      if (!isRoot() && n.owner !== curUser()) { err.push(`${name}: Failed to open temporary output file: Permission denied`); return; }
      const lf = (n.content || '').replace(/\r(\n|$)/g, '$1');
      n.content = toUnix ? lf : lf.replace(/\n/g, '\r\n');
      n.mtime = now();
      err.push(`${name}: converting file ${p} to ${toUnix ? 'Unix' : 'DOS'} format...`);
    });
    return { out, err, code: err.some((l) => /No such|Skipping|Failed/.test(l)) ? 2 : 0 };
  };
  C.dos2unix = conv('dos2unix', true);
  C.unix2dos = conv('unix2dos', false);

  return { sudoCheck };
}
