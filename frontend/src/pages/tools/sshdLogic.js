// sshd_config 보안 점검. 붙여 넣은 설정(또는 `sshd -T` 출력)을 읽어 항목마다 양호·취약·확인을 매긴다.
// sshd 는 같은 키가 여러 번 나오면 "먼저 나온 값" 을 쓴다. 그래서 RHEL 9 처럼 맨 위에 Include 가 있으면
// /etc/ssh/sshd_config.d/*.conf 의 값이 본문보다 우선한다. 권고 조각을 00- 로 시작하는 파일에 넣으라고 안내하는 이유.
// 기본값은 Rocky·RHEL 9 (OpenSSH 8.7) 기준.

export const SSHD_SAMPLE = `# 점검할 /etc/ssh/sshd_config 를 붙여 넣으세요 (아래는 예시)
Include /etc/ssh/sshd_config.d/*.conf
Port 22
PermitRootLogin yes
MaxAuthTries 6
PasswordAuthentication yes
PermitEmptyPasswords no
X11Forwarding yes
ClientAliveInterval 0
Ciphers aes128-ctr,aes256-ctr,aes128-cbc
Subsystem sftp /usr/libexec/openssh/sftp-server`;

const DEFAULTS = {
  permitrootlogin: 'prohibit-password', passwordauthentication: 'yes', permitemptypasswords: 'no', maxauthtries: '6',
  logingracetime: '120', clientaliveinterval: '0', clientalivecountmax: '3', x11forwarding: 'yes', banner: 'none',
  permituserenvironment: 'no', hostbasedauthentication: 'no', ignorerhosts: 'yes', usepam: 'yes', loglevel: 'INFO', port: '22',
};

/** 전역 설정만 읽는다(첫 Match 전까지). 같은 키는 처음 값만. */
export const parseSshd = (text) => {
  const values = {};
  const dupes = [];
  const includes = [];
  let matchLine = 0;
  const lines = String(text || '').split(/\r?\n/);
  lines.forEach((raw, i) => {
    if (matchLine) return;
    const line = raw.replace(/\s+#.*$/, '').trim();
    if (!line || line.startsWith('#')) return;
    const m = line.match(/^(\S+)\s*(?:=\s*|\s+)(.*)$/);
    if (!m) return;
    const key = m[1].toLowerCase();
    const value = m[2].trim().replace(/^"(.*)"$/, '$1');
    if (key === 'match') { matchLine = i + 1; return; }
    if (key === 'include') { includes.push({ value, line: i + 1, beforeSettings: Object.keys(values).length === 0 }); return; }
    if (values[key]) dupes.push({ key, kept: values[key].line, ignored: i + 1 });
    else values[key] = { value, line: i + 1 };
  });
  // sshd -T 출력은 소문자 키에 모든 값이 다 나온다 → 실제 적용값으로 본다
  const effective = !includes.length && Object.keys(values).length >= 40 && lines.filter((l) => l.trim()).every((l) => /^[a-z0-9]+\s/.test(l.trim()));
  return { values, dupes, includes, matchLine, effective };
};

const num = (v) => (/^\d+$/.test(v) ? Number(v) : NaN);
const sec = (v) => { const m = String(v).match(/^(\d+)([smh]?)$/i); if (!m) return NaN; return Number(m[1]) * ({ '': 1, s: 1, m: 60, h: 3600 }[m[2].toLowerCase()]); };

const WEAK_CIPHER = /(-cbc|arcfour|3des|blowfish|cast128)/i;
const WEAK_MAC = /(md5|-96|umac-64|hmac-sha1)/i;
const WEAK_KEX = /(diffie-hellman-group1-sha1|diffie-hellman-group14-sha1|diffie-hellman-group-exchange-sha1)/i;

/**
 * 점검 결과: [{ id, key, status: 'ok'|'bad'|'warn'|'info', value, isDefault, line, why, fix }]
 * fix 는 권고 조각에 넣을 한 줄 (없으면 null)
 */
export const checkSshd = (text) => {
  const p = parseSshd(text);
  const get = (k) => (p.values[k] ? { value: p.values[k].value, line: p.values[k].line, isDefault: false } : { value: DEFAULTS[k] ?? '', line: 0, isDefault: true });
  const out = [];
  const add = (id, key, status, why, fix = null, v = get(id)) => out.push({ id, key, status, value: v.value, isDefault: v.isDefault, line: v.line, why, fix });

  const root = get('permitrootlogin').value.toLowerCase();
  if (root === 'no') add('permitrootlogin', 'PermitRootLogin', 'ok', 'root 로 바로 접속할 수 없습니다. 일반 계정으로 들어와 sudo 를 씁니다.');
  else if (root === 'yes') add('permitrootlogin', 'PermitRootLogin', 'bad', 'root 비밀번호 접속이 열려 있습니다. 무차별 대입의 첫 표적이고, 누가 작업했는지 기록도 남지 않습니다. (주요정보통신기반시설 점검 U-01)', 'PermitRootLogin no');
  else add('permitrootlogin', 'PermitRootLogin', 'warn', `${root} 는 키로는 root 접속을 허용합니다. 점검 기준은 보통 no 입니다. Rocky 설치 때 "root 비밀번호로 SSH 허용" 을 고르면 sshd_config.d/01-permitrootlogin.conf 에 yes 가 들어가니 그 파일도 보세요.`, 'PermitRootLogin no');

  const empty = get('permitemptypasswords').value.toLowerCase();
  add('permitemptypasswords', 'PermitEmptyPasswords', empty === 'yes' ? 'bad' : 'ok', empty === 'yes' ? '비밀번호가 빈 계정으로 접속할 수 있습니다.' : '빈 비밀번호 접속을 막고 있습니다.', empty === 'yes' ? 'PermitEmptyPasswords no' : null);

  const pw = get('passwordauthentication').value.toLowerCase();
  add('passwordauthentication', 'PasswordAuthentication', pw === 'no' ? 'ok' : 'warn', pw === 'no' ? '키 인증만 받습니다. 비밀번호 대입 공격이 통하지 않습니다.' : '비밀번호 로그인이 열려 있습니다. 모든 관리자에게 키를 등록한 뒤 no 로 바꾸면 대입 공격이 통하지 않습니다. 키 등록 전에 바꾸면 아무도 못 들어오니 순서에 주의하세요.', null);

  const tries = num(get('maxauthtries').value);
  add('maxauthtries', 'MaxAuthTries', tries <= 5 ? 'ok' : 'warn', tries <= 5 ? `한 연결에서 ${tries}번까지만 시도할 수 있습니다.` : `한 연결에서 ${Number.isNaN(tries) ? '?' : tries}번 시도할 수 있습니다. 3~5 로 줄이면 대입 속도가 느려집니다. 계정 잠금은 PAM(faillock)이 따로 맡습니다.`, tries <= 5 ? null : 'MaxAuthTries 4');

  const grace = sec(get('logingracetime').value);
  add('logingracetime', 'LoginGraceTime', grace > 0 && grace <= 60 ? 'ok' : 'warn', grace > 0 && grace <= 60 ? `로그인을 ${grace}초 안에 끝내지 않으면 끊습니다.` : `로그인 대기 시간이 ${grace === 0 ? '무제한' : `${grace}초`} 입니다. 60초 이하로 줄이면 접속만 붙잡아 두는 공격을 줄입니다.`, grace > 0 && grace <= 60 ? null : 'LoginGraceTime 60');

  const ci = sec(get('clientaliveinterval').value);
  const cc = num(get('clientalivecountmax').value);
  const idle = ci > 0 ? ci * (Number.isNaN(cc) ? 3 : Math.max(cc, 1)) : 0;
  add('clientaliveinterval', 'ClientAliveInterval', idle > 0 && idle <= 600 ? 'ok' : 'warn', idle > 0 && idle <= 600 ? `응답 없는 세션을 약 ${idle}초 뒤에 끊습니다.` : idle > 600 ? `응답 없는 세션을 ${idle}초 동안 유지합니다. 점검 기준(세션 타임아웃 600초 이하)에 맞추려면 줄입니다.` : '응답 없는 세션을 끊지 않습니다(0). 자리 비운 터미널이 계속 열려 있게 됩니다. 셸의 TMOUT 과 함께 쓰는 경우가 많습니다.', idle > 0 && idle <= 600 ? null : 'ClientAliveInterval 300\nClientAliveCountMax 2');

  const x11 = get('x11forwarding').value.toLowerCase();
  add('x11forwarding', 'X11Forwarding', x11 === 'no' ? 'ok' : 'warn', x11 === 'no' ? 'X11 전달을 막고 있습니다.' : 'X11 전달이 켜져 있습니다(RHEL 기본 yes). 서버에서 GUI 프로그램을 띄우지 않는다면 no 로 둡니다.', x11 === 'no' ? null : 'X11Forwarding no');

  const banner = get('banner');
  add('banner', 'Banner', banner.value.toLowerCase() !== 'none' && banner.value ? 'ok' : 'warn', banner.value.toLowerCase() !== 'none' && banner.value ? `로그인 전에 ${banner.value} 의 경고문을 보여 줍니다.` : '로그인 전 경고 문구가 없습니다. 점검 항목(로그온 경고 메시지)에 걸리는 경우가 많습니다. /etc/issue.net 에 "인가된 사용자만…" 문구를 쓰고 지정합니다.', banner.value.toLowerCase() !== 'none' && banner.value ? null : 'Banner /etc/issue.net', banner);

  const allow = ['allowusers', 'allowgroups', 'denyusers', 'denygroups'].filter((k) => p.values[k]);
  out.push({ id: 'allowusers', key: 'AllowUsers / AllowGroups', status: allow.length ? 'ok' : 'warn', value: allow.length ? allow.map((k) => `${p.values[k].value}`).join(' · ') : '(없음)', isDefault: !allow.length, line: allow.length ? p.values[allow[0]].line : 0, why: allow.length ? '접속할 수 있는 계정·그룹을 정해 두었습니다.' : '모든 계정이 SSH 로 들어올 수 있습니다. 관리자 그룹만 허용하면(AllowGroups wheel) 서비스 계정이 뚫려도 SSH 는 막힙니다. 넣기 전에 내 계정이 그 그룹인지 꼭 확인하세요.', fix: null });

  const penv = get('permituserenvironment').value.toLowerCase();
  if (penv !== 'no') add('permituserenvironment', 'PermitUserEnvironment', 'bad', '사용자가 ~/.ssh/environment 로 환경 변수를 넣을 수 있어 LD_PRELOAD 같은 우회가 가능합니다.', 'PermitUserEnvironment no');
  if (get('hostbasedauthentication').value.toLowerCase() === 'yes') add('hostbasedauthentication', 'HostbasedAuthentication', 'bad', '호스트 기반 신뢰 인증이 켜져 있습니다(.rhosts 류). 다른 서버 하나가 뚫리면 여기까지 열립니다.', 'HostbasedAuthentication no');
  if (get('ignorerhosts').value.toLowerCase() === 'no') add('ignorerhosts', 'IgnoreRhosts', 'bad', '.rhosts·hosts.equiv 를 믿습니다. (점검 항목 r 계열 서비스)', 'IgnoreRhosts yes');
  if (get('usepam').value.toLowerCase() === 'no') add('usepam', 'UsePAM', 'warn', 'PAM 을 끄면 faillock 계정 잠금·비밀번호 만료 같은 정책이 SSH 에 적용되지 않습니다. RHEL 은 yes 가 기본입니다.', 'UsePAM yes');
  if (p.values.protocol && /1/.test(p.values.protocol.value)) add('protocol', 'Protocol', 'bad', 'SSH 1 은 깨진 프로토콜입니다. 요즘 OpenSSH 는 이 줄을 무시하지만, 남아 있다면 아주 오래된 설정이라는 뜻이니 전체를 다시 보세요.', null, { value: p.values.protocol.value, line: p.values.protocol.line, isDefault: false });

  const algo = [['ciphers', 'Ciphers', WEAK_CIPHER, 'Ciphers aes256-gcm@openssh.com,aes128-gcm@openssh.com,aes256-ctr,aes192-ctr,aes128-ctr', 'CBC·RC4(arcfour)·3DES 같은 약한 암호가 들어 있습니다. 취약점 스캐너가 바로 잡아내는 항목입니다.'],
    ['macs', 'MACs', WEAK_MAC, 'MACs hmac-sha2-512-etm@openssh.com,hmac-sha2-256-etm@openssh.com,hmac-sha2-512,hmac-sha2-256', 'MD5·96비트·SHA1 MAC 이 들어 있습니다.'],
    ['kexalgorithms', 'KexAlgorithms', WEAK_KEX, 'KexAlgorithms curve25519-sha256,curve25519-sha256@libssh.org,ecdh-sha2-nistp256,diffie-hellman-group16-sha512', 'SHA1 기반 키 교환이 들어 있습니다.']];
  for (const [k, key, re, fix, why] of algo) {
    if (!p.values[k]) continue;
    const weak = re.test(p.values[k].value);
    add(k, key, weak ? 'bad' : 'ok', weak ? `${why} RHEL 은 update-crypto-policies 로 시스템 전체 정책을 정하는 편이 낫습니다.` : '약한 알고리즘이 없습니다.', weak ? fix : null);
  }

  const port = get('port');
  out.push({ id: 'port', key: 'Port', status: 'info', value: port.value, isDefault: port.isDefault, line: port.line, why: port.value === '22' ? '기본 포트입니다. 바꾸면 자동 스캔 로그가 줄지만 보안 대책은 아닙니다. 바꿀 때는 semanage port 와 firewall-cmd 도 함께 바꿔야 합니다.' : `포트 ${port.value}. SELinux(semanage port -a -t ssh_port_t -p tcp ${port.value})와 방화벽에 열려 있어야 접속됩니다.`, fix: null });

  return { items: out, ...p };
};

export const summarize = (items) => items.reduce((m, x) => ({ ...m, [x.status]: (m[x.status] || 0) + 1 }), { ok: 0, bad: 0, warn: 0, info: 0 });

/** 고칠 항목만 모은 설정 조각 */
export const hardeningSnippet = (items) => {
  const lines = items.filter((x) => x.fix && x.status !== 'ok').map((x) => x.fix);
  if (!lines.length) return '';
  return ['# /etc/ssh/sshd_config.d/00-hardening.conf', '# 00 으로 시작해야 다른 drop-in 보다 먼저 읽혀 이 값이 적용됩니다 (sshd 는 처음 나온 값을 씀)', ...lines].join('\n');
};

export const APPLY_CMDS = `sudo vi /etc/ssh/sshd_config.d/00-hardening.conf   # 위 내용 저장
sudo sshd -t && echo "문법 OK"                       # 문법 검사 (출력 없으면 정상)
sudo sshd -T | grep -Ei 'permitrootlogin|maxauthtries|clientalive|x11|banner'   # 실제 적용값
sudo systemctl reload sshd
# 지금 접속은 끊지 말고, 새 터미널로 접속이 되는지 확인한 뒤 나갑니다`;
