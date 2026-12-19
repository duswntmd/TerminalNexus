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
