// systemd 서비스 파일 생성. 값 안의 % 는 지정자로 해석되므로 %% 로 바꾼다.
export const unitName = (name) => (name || '').trim().replace(/\.service$/, '').replace(/[^A-Za-z0-9:_.@-]/g, '-') || 'app';

const pct = (s) => s.replace(/%/g, '%%');

const parseEnv = (text) => (text || '').split('\n').map((l) => l.trim()).filter((l) => l && !l.startsWith('#'));

/** 입력값 → { text, warnings[] } */
export const buildSystemd = ({
  name, desc, user, workdir, exec, envFile, env, restart = 'on-failure', hardening = true, memoryMax = '',
}) => {
  const warnings = [];
  const unit = unitName(name);
  const cmd = (exec || '').trim();
  const dir = (workdir || '').trim();
  const usr = (user || '').trim();
  if (!cmd) warnings.push('exec_empty');
  else if (!cmd.startsWith('/')) warnings.push('exec_relative');
  if (usr === 'root') warnings.push('root');
  const underHome = [dir, cmd].some((p) => p.startsWith('/home/') || p.startsWith('/root/'));
  if (hardening && underHome) warnings.push('home');

  const L = ['[Unit]', `Description=${(desc || '').trim() || unit}`, 'After=network-online.target', 'Wants=network-online.target', '', '[Service]', 'Type=simple'];
  if (usr) L.push(`User=${usr}`, `Group=${usr}`);
  if (dir) L.push(`WorkingDirectory=${dir}`);
  if ((envFile || '').trim()) L.push(`EnvironmentFile=-${envFile.trim()}`);
  for (const e of parseEnv(env)) {
    if (!/^[A-Za-z_][A-Za-z0-9_]*=/.test(e)) { warnings.push('env_bad'); continue; }
    L.push(`Environment="${pct(e).replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`);
  }
  L.push(`ExecStart=${pct(cmd) || '/usr/bin/true'}`);
  // 자바는 SIGTERM 으로 끝나면 143 으로 종료한다. 정상 종료로 보게 한다.
  if (/(^|\/)java(\s|$)/.test(cmd.split(/\s+/)[0] || '') || /\sjava\s|-jar\s/.test(` ${cmd} `)) L.push('SuccessExitStatus=143');
  if (restart !== 'no') L.push(`Restart=${restart}`, 'RestartSec=5');
  const mem = String(memoryMax || '').trim();
  if (mem) {
    if (/^\d+(\.\d+)?[KMGT]?$/i.test(mem)) L.push(`MemoryMax=${mem.toUpperCase()}`);
    else warnings.push('mem_bad');
  }
  if (hardening) {
    L.push('NoNewPrivileges=true', 'PrivateTmp=true', 'ProtectSystem=full');
    if (!underHome) L.push('ProtectHome=true');
  }
  L.push('', '[Install]', 'WantedBy=multi-user.target', '');
  return { unit, text: L.join('\n'), warnings: [...new Set(warnings)] };
};

export const systemdCommands = (unit) => [
  `sudo nano /etc/systemd/system/${unit}.service`,
  'sudo systemctl daemon-reload',
  `sudo systemctl enable --now ${unit}`,
  `systemctl status ${unit} --no-pager`,
  `journalctl -u ${unit} -f`,
].join('\n');

/* ── 가지고 있는 유닛 파일 점검 ── */
export const UNIT_SAMPLE = `[Unit]
Description=My App
After=network.target

[Service]
ExecStart=java -jar /opt/myapp/app.jar > /var/log/myapp.log 2>&1 &
Environment=DB_PASSWORD=secret123
WorkingDirectory=opt/myapp

[Install]
WantedBy=multi-user.target`;

const SECTION_KEYS = {
  Unit: ['Description', 'Documentation', 'After', 'Before', 'Wants', 'Requires', 'BindsTo', 'PartOf', 'Conflicts', 'ConditionPathExists', 'AssertPathExists', 'StartLimitIntervalSec', 'StartLimitBurst', 'OnFailure', 'RequiresMountsFor', 'DefaultDependencies'],
  Service: ['Type', 'ExecStart', 'ExecStartPre', 'ExecStartPost', 'ExecStop', 'ExecStopPost', 'ExecReload', 'Restart', 'RestartSec', 'TimeoutStartSec', 'TimeoutStopSec', 'TimeoutSec', 'User', 'Group', 'WorkingDirectory', 'Environment', 'EnvironmentFile', 'PIDFile', 'RemainAfterExit', 'SuccessExitStatus', 'KillMode', 'KillSignal', 'LimitNOFILE', 'LimitNPROC', 'MemoryMax', 'MemoryHigh', 'CPUQuota', 'Nice', 'StandardOutput', 'StandardError', 'SyslogIdentifier', 'NoNewPrivileges', 'PrivateTmp', 'ProtectSystem', 'ProtectHome', 'ReadWritePaths', 'ReadOnlyPaths', 'UMask', 'DynamicUser', 'RuntimeDirectory', 'StateDirectory', 'LogsDirectory', 'AmbientCapabilities', 'CapabilityBoundingSet', 'WatchdogSec', 'NotifyAccess', 'Slice', 'OOMScoreAdjust', 'IOSchedulingClass', 'TasksMax', 'PermissionsStartOnly', 'StartLimitBurst', 'StartLimitIntervalSec'],
  Install: ['WantedBy', 'RequiredBy', 'Alias', 'Also', 'DefaultInstance'],
};
const ALL_KEYS = Object.fromEntries(Object.entries(SECTION_KEYS).flatMap(([sec, ks]) => ks.map((k) => [k.toLowerCase(), [k, sec]])));

export function checkUnit(text) {
  const items = []; const kv = {}; const lines = (text || '').replace(/\r\n/g, '\n').split('\n');
  const add = (status, id, key, value, line, why) => items.push({ status, id, key, value, line, why });
  let sec = '';
  lines.forEach((raw, i) => {
    const l = raw.trim(); const n = i + 1;
    if (!l || l.startsWith('#') || l.startsWith(';')) return;
    const m = l.match(/^\[(.+)\]$/);
    if (m) { sec = m[1]; if (!SECTION_KEYS[sec] && !['Socket', 'Timer', 'Path', 'Mount'].includes(sec)) add('bad', `sec-${n}`, `[${sec}]`, '', n, `알 수 없는 구역 이름입니다. 대소문자까지 [Unit] [Service] [Install] 로 씁니다.`); return; }
    const e = l.match(/^([A-Za-z]+)\s*=\s*(.*)$/);
    if (!e) { add('bad', `syn-${n}`, l.slice(0, 30), '', n, '키=값 형식이 아닙니다. systemd 는 이 줄을 무시합니다.'); return; }
    const [, key, val] = e;
    if (!sec) { add('bad', `nosec-${n}`, key, val, n, '구역([Service] 등) 밖에 있는 줄입니다. 맨 위에 구역 이름을 먼저 씁니다.'); return; }
    const known = ALL_KEYS[key.toLowerCase()];
    if (!known) add('warn', `unk-${n}`, key, val, n, 'systemd 가 모르는 키입니다(오타?). 모르는 키는 경고만 남기고 무시되어 설정이 안 먹습니다. systemd-analyze verify 로 확인하세요.');
    else if (known[0] !== key) add('bad', `case-${n}`, key, val, n, `키 이름은 대소문자를 가립니다. ${known[0]} 로 써야 합니다.`);
    else if (SECTION_KEYS[sec] && !SECTION_KEYS[sec].includes(key)) add('bad', `wsec-${n}`, key, val, n, `${key} 는 [${known[1]}] 구역의 키입니다. [${sec}] 에 있으면 무시됩니다.`);
    (kv[`${sec}.${known ? known[0] : key}`] ||= []).push({ val, n });
  });
  const get = (k) => (kv[k] || []).at(-1);
  const all = (k) => kv[k] || [];

  const type = get('Service.Type')?.val || 'simple';
  const starts = all('Service.ExecStart').filter((x) => x.val !== '');
  if (!Object.keys(kv).some((k) => k.startsWith('Service.'))) add('bad', 'nosvc', '[Service]', '', 0, '[Service] 구역이 없습니다. 서비스 유닛에는 꼭 있어야 합니다.');
  if (!starts.length && type !== 'oneshot') add('bad', 'noexec', 'ExecStart', '', 0, 'ExecStart 가 없습니다. 실행할 명령이 없으면 서비스가 올라가지 않습니다.');
  if (starts.length > 1 && type !== 'oneshot') add('bad', 'multiexec', 'ExecStart', `${starts.length}개`, starts[1].n, 'Type=oneshot 이 아니면 ExecStart 는 하나만 됩니다. 앞 작업은 ExecStartPre 로 옮깁니다.');
  starts.forEach(({ val, n }) => {
    const cmd = val.replace(/^[-@+!:]+/, '');
    const exe = cmd.split(/\s+/)[0];
    if (!exe.startsWith('/') && !/^\$/.test(exe)) add('warn', `rel-${n}`, 'ExecStart', val, n, `실행 파일을 절대 경로로 씁니다(/usr/bin/${exe}). 최신 systemd 는 PATH 에서 찾아 주지만, RHEL 7 같은 오래된 버전은 "Executable path is not absolute" 로 거부합니다. which ${exe} 로 경로를 확인하세요.`);
    const bashC = /^\/(usr\/)?bin\/(ba)?sh\s+-c\b/.test(cmd);
    if (!bashC && /(\s[|<>]\s?|\s>>|&&|\|\||\$\(|`|2>&1)/.test(cmd)) add('bad', `shell-${n}`, 'ExecStart', val, n, 'ExecStart 는 셸을 거치지 않아서 > 리디렉션, |, && 가 그대로 인자로 넘어갑니다. 로그는 journald 가 모으니 리디렉션을 빼고(journalctl -u 로 보기), 꼭 필요하면 /bin/bash -c \'...\' 로 감쌉니다.');
    if (/\s&\s*$/.test(cmd) || /^nohup\b|\/nohup\s/.test(cmd)) add('bad', `bg-${n}`, 'ExecStart', val, n, '끝의 & 나 nohup 으로 백그라운드로 보내면 systemd 는 프로세스가 끝난 줄 알고 서비스를 정리합니다. 프로그램을 앞에서(포그라운드) 돌리면 systemd 가 알아서 백그라운드로 관리합니다.');
    if (/\bjava\b/.test(cmd) && !get('Service.SuccessExitStatus')) add('info', `java-${n}`, 'SuccessExitStatus', '', n, '자바는 정상 종료 신호(SIGTERM)를 받으면 143 으로 끝나서 stop 때 failed 로 보일 수 있습니다. SuccessExitStatus=143 을 넣어 둡니다.');
  });
  if (type === 'forking' && !get('Service.PIDFile')) add('warn', 'pidfile', 'PIDFile', '', 0, 'Type=forking 은 PIDFile= 이 있어야 systemd 가 진짜 메인 프로세스를 압니다. 프로그램을 포그라운드로 돌릴 수 있으면 Type=simple 이 낫습니다.');
  const user = get('Service.User');
  if (!user && !get('Service.DynamicUser')) add('warn', 'user', 'User', '(root)', 0, 'User= 가 없으면 root 로 돕니다. 프로그램에 구멍이 나면 서버 전체가 넘어가니 전용 계정(useradd -r -s /sbin/nologin)으로 돌립니다.');
  else if (user?.val === 'root') add('warn', 'user', 'User', 'root', user.n, 'root 로 돌리고 있습니다. 1024 아래 포트가 필요해서라면 AmbientCapabilities=CAP_NET_BIND_SERVICE 로 일반 계정에 권한만 줍니다.');
  else if (user) add('ok', 'user', 'User', user.val, user.n, '전용 계정으로 돕니다.');
  const wd = get('Service.WorkingDirectory');
  if (wd && !/^[-~/]/.test(wd.val)) add('bad', 'wd', 'WorkingDirectory', wd.val, wd.n, '절대 경로여야 합니다(/opt/...). 상대 경로면 서비스가 시작되지 않습니다(200/CHDIR).');
  const rs = get('Service.Restart');
  if (!rs || rs.val === 'no') add('warn', 'restart', 'Restart', rs ? 'no' : '(없음)', rs?.n || 0, '프로세스가 죽어도 다시 띄우지 않습니다. 대부분 Restart=on-failure 와 RestartSec=5 가 알맞습니다.');
  else { add('ok', 'restart', 'Restart', rs.val, rs.n, '죽으면 다시 띄웁니다.'); if (!get('Service.RestartSec')) add('info', 'restartsec', 'RestartSec', '(100ms)', rs.n, 'RestartSec 기본값은 0.1초라 계속 죽는 프로그램은 금방 시작 제한(start-limit-hit)에 걸립니다. RestartSec=5 정도를 줍니다.'); }
  all('Service.Environment').forEach(({ val, n }) => {
    if (/(pass(word)?|secret|token|api_?key)\s*=/i.test(val)) add('warn', `envsec-${n}`, 'Environment', val.replace(/=([^\s"]+)/g, '=***'), n, '유닛 파일의 Environment= 는 일반 사용자도 systemctl show 로 볼 수 있습니다. 비밀번호는 EnvironmentFile=/etc/myapp.env (chmod 600) 로 옮깁니다.');
  });
  const after = all('Unit.After').map((x) => x.val).join(' ');
  const wants = all('Unit.Wants').map((x) => x.val).join(' ');
  if (/network-online\.target/.test(after) && !/network-online\.target/.test(wants)) add('warn', 'online', 'Wants', '', 0, 'After=network-online.target 만 쓰면 순서만 정하고 그 대상을 켜지는 않습니다. Wants=network-online.target 도 함께 씁니다.');
  else if (/\bnetwork\.target/.test(after)) add('info', 'net', 'After', 'network.target', 0, 'network.target 은 "네트워크 설정을 시작했다" 일 뿐 IP 가 붙었다는 뜻이 아닙니다. 부팅 직후 DB·NFS 에 붙어야 하면 After=network-online.target 과 Wants=network-online.target 을 씁니다.');
  if (!get('Install.WantedBy') && !get('Install.RequiredBy')) add('warn', 'install', 'WantedBy', '(없음)', 0, '[Install] 의 WantedBy 가 없으면 systemctl enable 이 안 돼서 재부팅 뒤 자동으로 뜨지 않습니다. 보통 WantedBy=multi-user.target.');
  else add('ok', 'install', 'WantedBy', get('Install.WantedBy')?.val || get('Install.RequiredBy').val, 0, 'enable 하면 부팅 때 뜹니다.');
  if (!get('Service.NoNewPrivileges') && !get('Service.ProtectSystem')) add('info', 'harden', 'NoNewPrivileges', '', 0, '보안 옵션을 하나도 안 썼습니다. NoNewPrivileges=yes, PrivateTmp=yes, ProtectSystem=full 정도는 대부분 프로그램에서 문제없이 됩니다. systemd-analyze security 이름 으로 점수를 볼 수 있습니다.');
  return { items, type };
}

export const UNIT_VERIFY = `sudo systemd-analyze verify /etc/systemd/system/이름.service   # 문법·경로 검사
sudo systemctl daemon-reload
sudo systemctl restart 이름
systemctl status 이름 --no-pager       # failed 면 status= 숫자를 봅니다 (203 실행 불가, 217 계정 없음, 200 폴더 없음)
journalctl -u 이름 -n 30 --no-pager    # 실패 이유`;
