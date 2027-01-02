// 설정 검사 명령: visudo -c, firewall-cmd --check-config, systemd-analyze verify
// 고친 설정을 적용하기 전에 문법만 읽어 보는 명령들. 실제와 같은 출력과 종료 코드를 낸다.
export function installCfgCheck({ C, R, E, getNode, resolve, isRoot }) {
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
}
