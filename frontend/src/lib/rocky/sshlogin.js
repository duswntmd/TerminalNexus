// 체험 셸의 같은 서버 ssh 로그인과 키 인증: ssh [-i 키] [-p 포트] [-o BatchMode=yes] 사용자@localhost [명령], ssh-keygen.
// sshd 의 StrictModes 처럼 홈·~/.ssh·authorized_keys 의 소유자와 쓰기 권한(group·other)을 보고, 문제가 있으면 키를 거절하고
// /var/log/secure 에 실제와 같은 문구를 남긴다. 개인키 파일은 keyPub(공개키 한 줄) 속성으로 짝을 안다.

const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
const rand = (n) => Array.from({ length: n }, () => B64[Math.floor(Math.random() * 64)]).join('');
export const makeKeyPair = (comment = 'user@rocky', type = 'ed25519') => {
  const blob = type === 'rsa' ? `AAAAB3NzaC1yc2EAAAADAQABAAABgQ${rand(340)}` : `AAAAC3NzaC1lZDI1NTE5AAAAI${rand(43)}`;
  const pub = `${type === 'rsa' ? 'ssh-rsa' : 'ssh-ed25519'} ${blob} ${comment}`;
  const priv = ['-----BEGIN OPENSSH PRIVATE KEY-----', ...Array.from({ length: type === 'rsa' ? 27 : 5 }, () => rand(70)), '-----END OPENSSH PRIVATE KEY-----'].join('\n');
  return { pub, priv };
};
const fp = (pub) => { let h = 0; for (const c of pub.split(' ')[1] || '') h = (Math.imul(h, 31) + c.charCodeAt(0)) >>> 0; let s = ''; let x = h; for (let i = 0; i < 43; i++) { x = (Math.imul(x, 1103515245) + 12345) >>> 0; s += B64[x % 64]; } return `SHA256:${s}`; };

export function installSshLogin({ S, C, R, E, getNode: getParts, mkdirp, isRoot, userInfo, curUser, runAs, resolve, log, now }) {
  const getNode = (p) => getParts(p.split('/').filter(Boolean));
  const secure = (msg) => {
    const line = `${now().replace(/^(\w+) +/, '$1 ')} ${S.hostname || 'rocky'} ${msg}`;
    const f = getNode('/var/log/secure'); if (f) f.content = `${(f.content || '').replace(/\n*$/, '')}\n${line}`;
    const m = msg.match(/^(\S+?): (.*)$/); if (m) log(m[1], m[2]);
  };
  const mode = (n) => (n.mode || '644').padStart(3, '0').slice(-3);
  const groupOtherWrite = (n) => (+mode(n)[1] & 2) || (+mode(n)[2] & 2);
  const LOCAL = () => ['localhost', '127.0.0.1', '::1', S.hostname || 'rocky', 'rocky'];

  const origSsh = C.ssh;
  C.ssh = (a, stdin) => {
    let key = null; let port = null; let user = curUser(); let host = null; const opts = []; const rest = [];
    for (let i = 0; i < a.length; i++) {
      const x = a[i];
      if (host == null) {
        if (x === '-i') { key = a[++i]; continue; }
        if (x === '-p') { port = +a[++i]; continue; }
        if (x === '-o') { opts.push(a[++i] || ''); continue; }
        if (x === '-l') { user = a[++i]; continue; }
        if (/^-[vqtTNC46]+$/.test(x)) continue;
        const m = x.match(/^(?:([^@]+)@)?(.+)$/); host = m[2]; if (m[1]) user = m[1]; continue;
      }
      rest.push(x);
    }
    if (!host || !LOCAL().includes(host)) return origSsh ? origSsh(a, stdin) : E(`ssh: Could not resolve hostname ${host || ''}: Name or service not known`, 255);
    const sshd = S.services.sshd;
    const want = sshd?.port || 22;
    const p = port || 22;
    if (!sshd?.active || p !== want) return E(`ssh: connect to host ${host} port ${p}: Connection refused`, 255);
    const batch = opts.some((o) => /^BatchMode\s*=?\s*yes$/i.test(o));
    const pid = 4000 + Math.floor(Math.random() * 900); const cport = 40000 + Math.floor(Math.random() * 20000);
    const err = [];
    const deny = () => {
      if (batch) return { out: [], err: [...err, `${user}@${host}: Permission denied (publickey,gssapi-keyex,gssapi-with-mic,password).`], code: 255 };
      return { out: [], err: [...err, `${user}@${host}'s password: `, '(체험판: 비밀번호를 묻는다면 키 인증이 실패한 것입니다. 서버 쪽 이유는 /var/log/secure 에 남습니다. 스크립트에서는 -o BatchMode=yes 를 붙이면 묻지 않고 실패합니다)'], code: 255 };
    };
    // 클라이언트: 쓸 개인키 (-i 또는 ~/.ssh/id_ed25519, id_rsa)
    const me = userInfo(curUser()); const myHome = me?.home || (curUser() === 'root' ? '/root' : `/home/${curUser()}`);
    const keyPaths = key ? ['/' + resolve(key).join('/')] : [`${myHome}/.ssh/id_ed25519`, `${myHome}/.ssh/id_rsa`];
    let offered = null;
    for (const kp of keyPaths) {
      const kn = getNode(kp);
      if (!kn) { if (key) err.push(`Warning: Identity file ${key} not accessible: No such file or directory.`); continue; }
      if (+mode(kn)[1] || +mode(kn)[2]) {
        err.push('@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@', '@         WARNING: UNPROTECTED PRIVATE KEY FILE!          @', '@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@',
          `Permissions 0${mode(kn)} for '${key || kp}' are too open.`, 'It is required that your private key files are NOT accessible by others.', 'This private key will be ignored.', `Load key "${key || kp}": bad permissions`);
        continue;
      }
      if (kn.owner !== curUser() && !isRoot()) { err.push(`Load key "${key || kp}": Permission denied`); continue; }
      offered = kn.keyPub || null; if (offered) break;
    }
    // 서버: 계정과 StrictModes
    const u = userInfo(user);
    if (!u) { secure(`sshd[${pid}]: Invalid user ${user} from 127.0.0.1 port ${cport}`); return deny(); }
    if (!offered) return deny();
    const home = u.home || `/home/${user}`;
    const chain = [[home, 'directory'], [`${home}/.ssh`, 'directory'], [`${home}/.ssh/authorized_keys`, 'file']];
    const cfg = getNode('/etc/ssh/sshd_config')?.content || '';
    const strict = !/^\s*StrictModes\s+no\b/im.test(cfg);
    const ak = getNode(`${home}/.ssh/authorized_keys`);
    if (!ak) { secure(`sshd[${pid}]: Connection closed by authenticating user ${user} 127.0.0.1 port ${cport} [preauth]`); return deny(); }
    if (strict) {
      for (const [path, kind] of chain) {
        const n = getNode(path); if (!n) continue;
        if ((n.owner !== user && n.owner !== 'root') || groupOtherWrite(n)) {
          secure(`sshd[${pid}]: Authentication refused: bad ownership or modes for ${kind} ${path}`);
          return deny();
        }
      }
    }
    const blob = offered.split(/\s+/)[1];
    const lines = (ak.content || '').split('\n').map((l) => l.trim()).filter((l) => l && !l.startsWith('#'));
    if (!lines.some((l) => l.split(/\s+/).includes(blob))) { secure(`sshd[${pid}]: Connection closed by authenticating user ${user} 127.0.0.1 port ${cport} [preauth]`); return deny(); }
    secure(`sshd[${pid}]: Accepted publickey for ${user} from 127.0.0.1 port ${cport} ssh2: ${offered.startsWith('ssh-rsa') ? 'RSA' : 'ED25519'} ${fp(offered)}`);
    secure(`sshd[${pid}]: pam_unix(sshd:session): session opened for user ${user}(uid=${u.uid}) by (uid=0)`);
    if (/nologin|false$/.test(u.shell || '')) return { out: ['This account is currently not available.'], err, code: 1 };
    if (!rest.length) return { out: [`Last login: ${now().replace(/ KST.*$/, '')} from 127.0.0.1`, { t: `(체험판: ${user} 로 키 로그인되는 것까지 확인하고 원래 셸로 돌아옵니다. 명령을 붙이면 그 계정으로 실행합니다: ssh ${a.filter((x) => x !== rest[0]).join(' ')} id)`, c: 'dim' }], err, code: 0 };
    const r = runAs(user, rest.join(' ').replace(/^['"]|['"]$/g, ''));
    const outLines = (r.lines || []).map((l) => l);
    return { out: outLines, err, code: S.last || 0, raw: true };
  };

  // ssh-copy-id: 같은 서버만. 실제로는 대상 계정 비밀번호를 한 번 묻지만 체험판은 그 단계를 건너뛴다
  C['ssh-copy-id'] = (a) => {
    let pubPath = null; let user = curUser(); let host = null;
    for (let i = 0; i < a.length; i++) { const x = a[i]; if (x === '-i') pubPath = a[++i]; else if (x === '-p' || x === '-o') i++; else if (!x.startsWith('-')) { const m = x.match(/^(?:([^@]+)@)?(.+)$/); host = m[2]; if (m[1]) user = m[1]; } }
    if (!host) return E('Usage: /usr/bin/ssh-copy-id [-i [identity_file]] [-p port] [-o ssh_option] [user@]hostname', 1);
    if (!LOCAL().includes(host)) return E(`ssh: Could not resolve hostname ${host}: Name or service not known`, 1);
    const me = userInfo(curUser()); const myHome = me?.home || (curUser() === 'root' ? '/root' : `/home/${curUser()}`);
    const cands = pubPath ? [pubPath.endsWith('.pub') ? pubPath : `${pubPath}.pub`] : [`${myHome}/.ssh/id_ed25519.pub`, `${myHome}/.ssh/id_rsa.pub`];
    const pn = cands.map((p) => getParts(resolve(p))).find(Boolean);
    if (!pn) return E('/usr/bin/ssh-copy-id: ERROR: No identities found', 1);
    const pub = pn.keyPub || (pn.content || '').split('\n').find((l) => /^ssh-/.test(l));
    const u = userInfo(user); if (!u) return E(`${user}@${host}: Permission denied (publickey,gssapi-keyex,gssapi-with-mic,password).`, 1);
    if (user !== curUser() && !isRoot()) return E(`(체험판: 다른 계정(${user})의 비밀번호는 칠 수 없어요. 그 계정으로 전환하거나 root 로 실행하세요)`, 1);
    const home = u.home || `/home/${user}`;
    const hp = home.split('/').filter(Boolean); if (!getParts(hp)) return E(`bash: line 1: cd: ${home}: No such file or directory`, 1);
    const ssh = getParts([...hp, '.ssh']) || Object.assign(mkdirp([...hp, '.ssh']), { mode: '700', owner: user });
    const ak = ssh.children.authorized_keys;
    const blob = pub.split(/\s+/)[1];
    const head = ['/usr/bin/ssh-copy-id: INFO: attempting to log in with the new key(s), to filter out any that are already installed'];
    if (ak && (ak.content || '').includes(blob)) return { out: head, err: ['/usr/bin/ssh-copy-id: WARNING: All keys were skipped because they already exist on the remote system.'], code: 0 };
    if (ak) ak.content = `${(ak.content || '').replace(/\n*$/, '')}${ak.content ? '\n' : ''}${pub}\n`;
    else ssh.children.authorized_keys = { type: 'file', content: `${pub}\n`, mode: '600', owner: user, mtime: now() };
    return R([...head, '/usr/bin/ssh-copy-id: INFO: 1 key(s) remain to be installed -- if you are prompted now it is to install the new keys', { t: `(체험판: ${user}@${host} 비밀번호 입력 단계는 건너뜁니다)`, c: 'dim' }, '', 'Number of key(s) added: 1', '', `Now try logging into the machine, with:   "ssh '${user}@${host}'"`, 'and check to make sure that only the key(s) you wanted were added.']);
  };

  C['ssh-keygen'] = (a) => {
    const val = (k) => { const i = a.indexOf(k); return i >= 0 ? a[i + 1] : null; };
    const me = userInfo(curUser()); const home = me?.home || (curUser() === 'root' ? '/root' : `/home/${curUser()}`);
    if (a.includes('-l')) {
      const f = val('-f'); if (!f) return E('ssh-keygen: -l 에는 -f 파일 이 필요합니다', 1);
      const n = getParts(resolve(f)); if (!n) return E(`ssh-keygen: ${f}: No such file or directory`, 1);
      const pub = n.keyPub || (n.content || '').split('\n').find((l) => /^ssh-/.test(l));
      if (!pub) return E(`${f} is not a public key file.`, 255);
      const [t, , c] = pub.split(/\s+/);
      return R([`${t === 'ssh-rsa' ? 3072 : 256} ${fp(pub)} ${c || 'no comment'} (${t === 'ssh-rsa' ? 'RSA' : 'ED25519'})`]);
    }
    const type = val('-t') || 'rsa';
    if (!['rsa', 'ed25519'].includes(type)) return E(`unknown key type ${type}`, 1);
    const parts = resolve(val('-f') || `${home}/.ssh/id_${type}`);
    const file = '/' + parts.join('/');
    if (getParts(parts)) return E(`${file} already exists.`, 1, ['Overwrite (y/n)? n']);
    if (val('-N') == null) return E('(체험판에는 암호 입력 화면이 없어요. -N "" 로 빈 암호를 주거나 -N 암호 를 붙이세요)', 1);
    const pdir = parts.slice(0, -1); let made = null;
    // 기본 위치(~/.ssh)가 없으면 ssh-keygen 이 700 으로 만든다. 다른 없는 폴더는 실패
    if (!getParts(pdir)) { if (pdir.join('/') !== `${home.replace(/^\//, '')}/.ssh`) return E(`Saving key "${file}" failed: No such file or directory`, 1); const d = mkdirp(pdir); d.owner = curUser(); d.mode = '700'; made = `Created directory '/${pdir.join('/')}'.`; }
    const dir = getParts(pdir);
    const { pub, priv } = makeKeyPair(val('-C') || `${curUser()}@${S.hostname || 'rocky'}`, type);
    const name = parts[parts.length - 1];
    dir.children[name] = { type: 'file', content: priv, mode: '600', owner: curUser(), mtime: now(), keyPub: pub };
    dir.children[`${name}.pub`] = { type: 'file', content: `${pub}\n`, mode: '644', owner: curUser(), mtime: now(), keyPub: pub };
    return R([`Generating public/private ${type} key pair.`, ...(made ? [made] : []), `Your identification has been saved in ${file}`, `Your public key has been saved in ${file}.pub`, 'The key fingerprint is:', `${fp(pub)} ${pub.split(' ')[2]}`]);
  };
}
