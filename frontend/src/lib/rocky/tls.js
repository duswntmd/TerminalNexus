// 인증서·키와 openssl 흉내, httpd 의 SSL(443), curl https.
// 진짜 암호화는 하지 않는다. PEM 본문에 인증서 정보(JSON)를 base64 로 넣어 두고 읽는다.
// 실무에서 자주 겪는 것만: 만료 날짜 보기, 인증서와 키 짝 맞추기(modulus), CSR 만들기, s_client, curl 오류 (60).

const b64e = (s) => globalThis.btoa(s);
const b64d = (s) => globalThis.atob(s);

// 짧은 해시 (md5 처럼 보이는 32자리). 진짜 md5 는 아니고 비교용이다.
export const hash32 = (s) => {
  let h = [0x811c9dc5, 0x01000193, 0x9e3779b9, 0x85ebca6b];
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    h = h.map((x, k) => Math.imul(x ^ (c + k * 31), 0x01000193 + k * 2) >>> 0);
  }
  h = h.map((x, k) => Math.imul(x ^ (x >>> 15) ^ h[(k + 1) % 4], 0x2c1b3c6d) >>> 0);
  return h.map((x) => x.toString(16).padStart(8, '0')).join('');
};
const modulus = (key) => Array.from({ length: 16 }, (_, i) => hash32(`${key}:${i}`)).join('').toUpperCase();

const pem = (label, obj) => {
  let filler = ''; let seed = hash32(JSON.stringify(obj));
  while (filler.length < 900) { seed = hash32(seed); filler += seed; }
  const body = b64e(`${JSON.stringify(obj)}\n${filler}`);
  return [`-----BEGIN ${label}-----`, ...body.match(/.{1,64}/g), `-----END ${label}-----`].join('\n');
};
export const makeCert = ({ cn, san = [cn], issuer = 'C = KR, O = Example CA, CN = Example CA R1', nb, na, key, serial }) => pem('CERTIFICATE', { t: 'crt', cn, san, issuer, nb, na, key, serial: serial || hash32(`${cn}${na}`).slice(0, 16).toUpperCase() });
export const makeKey = (key) => pem('PRIVATE KEY', { t: 'key', key });
export const makeCsr = ({ cn, san = [cn], key }) => pem('CERTIFICATE REQUEST', { t: 'csr', cn, san, key });

/** 글에서 PEM 덩어리를 모두 꺼낸다 */
export const parsePem = (text) => {
  const out = [];
  const re = /-----BEGIN ([A-Z ]+)-----\n([\s\S]*?)\n-----END \1-----/g;
  let m;
  while ((m = re.exec(String(text || '').replace(/\r/g, '')))) {
    try { const raw = b64d(m[2].replace(/\s+/g, '')); out.push({ label: m[1], ...JSON.parse(raw.split('\n')[0]) }); } catch { out.push({ label: m[1], broken: true }); }
  }
  return out;
};

const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
/** openssl 날짜: "Jan  1 23:59:59 2027 GMT" */
export const sslDate = (ms) => { const d = new Date(ms); return `${MON[d.getUTCMonth()]} ${String(d.getUTCDate()).padStart(2)} ${d.toISOString().slice(11, 19)} ${d.getUTCFullYear()} GMT`; };
const nameMatch = (host, san) => san.some((n) => n === host || (n.startsWith('*.') && host.endsWith(n.slice(1)) && host.split('.').length === n.split('.').length));

export function installTls({ S, C, R, E, getNode, resolve, mkdirp, isRoot, canRead, curUser, log, now, installed = () => true }) {
  const clock = () => Date.now() + (S.clockSkew || 0) * 1000;
  const str = (l) => (typeof l === 'string' ? l : Array.isArray(l) ? l.map((s) => s.t).join('') : (l && l.t) || '');
  const pki = mkdirp(['etc', 'pki', 'tls']);
  if (!pki.children.certs) mkdirp(['etc', 'pki', 'tls', 'certs']);
  if (!pki.children.private) { mkdirp(['etc', 'pki', 'tls', 'private']).mode = '700'; }

  const read = (p, cmd) => {
    const n = getNode(resolve(p));
    if (!n || n.type !== 'file') return { e: `Could not open file or uri for loading ${cmd} from ${p}\n${p}: No such file or directory` };
    if (!canRead(n)) return { e: `Could not open file or uri for loading ${cmd} from ${p}\n${p}: Permission denied` };
    return { text: n.content || '' };
  };
  const write = (p, content, mode = '644') => {
    const parts = resolve(p); const dir = getNode(parts.slice(0, -1));
    if (!dir || dir.type !== 'dir') return `${p}: No such file or directory`;
    dir.children[parts[parts.length - 1]] = { type: 'file', content, mode, owner: curUser(), mtime: now() };
    return null;
  };
  const opt = (a, name) => { const i = a.indexOf(name); return i >= 0 ? a[i + 1] : undefined; };
  const input = (a, stdin, cmd) => { const f = opt(a, '-in'); return f ? read(f, cmd) : { text: (stdin || []).map(str).join('\n') }; };
  const subj = (c) => `CN = ${c.cn}`;

  const certText = (c) => [
    'Certificate:', '    Data:', '        Version: 3 (0x2)', `        Serial Number: ${c.serial.match(/.{2}/g).join(':').toLowerCase()}`,
    '        Signature Algorithm: sha256WithRSAEncryption', `        Issuer: ${c.issuer}`, '        Validity',
    `            Not Before: ${sslDate(c.nb)}`, `            Not After : ${sslDate(c.na)}`, `        Subject: ${subj(c)}`,
    '        Subject Public Key Info:', '            Public Key Algorithm: rsaEncryption', '                Public-Key: (2048 bit)',
    '        X509v3 extensions:', '            X509v3 Subject Alternative Name: ', `                ${c.san.map((n) => `DNS:${n}`).join(', ')}`,
  ];

  const x509 = (a, stdin) => {
    if (a.includes('-req')) return E('(체험판은 CA 서명(-req)을 흉내 내지 않습니다. 자체 서명은 openssl req -x509 로 만드세요)');
    const r = input(a, stdin, 'certificate'); if (r.e) return E(r.e, 1);
    const c = parsePem(r.text).find((x) => x.t === 'crt');
    if (!c) return E(`Could not read certificate from ${opt(a, '-in') || '<stdin>'}\nUnable to load certificate`, 1);
    const out = [];
    // 옵션을 준 순서대로 찍는다 (실제 openssl 과 같음)
    a.forEach((x) => {
      if (x === '-subject') out.push(`subject=${subj(c)}`);
      else if (x === '-issuer') out.push(`issuer=${c.issuer}`);
      else if (x === '-serial') out.push(`serial=${c.serial}`);
      else if (x === '-dates') out.push(`notBefore=${sslDate(c.nb)}`, `notAfter=${sslDate(c.na)}`);
      else if (x === '-startdate') out.push(`notBefore=${sslDate(c.nb)}`);
      else if (x === '-enddate') out.push(`notAfter=${sslDate(c.na)}`);
      else if (x === '-modulus') out.push(`Modulus=${modulus(c.key)}`);
    });
    if (a.includes('-fingerprint')) out.push(`${a.includes('-sha256') ? 'sha256' : 'SHA1'} Fingerprint=${(hash32(c.serial) + hash32(c.cn)).slice(0, a.includes('-sha256') ? 64 : 40).toUpperCase().match(/.{2}/g).join(':')}`);
    const ext = opt(a, '-ext'); if (ext && /subjectAltName/.test(ext)) out.push('X509v3 Subject Alternative Name: ', `    ${c.san.map((n) => `DNS:${n}`).join(', ')}`);
    if (a.includes('-text')) out.push(...certText(c));
    const ce = opt(a, '-checkend');
    if (ce !== undefined) {
      const will = c.na < clock() + (+ce || 0) * 1000;
      return { out: [...out, will ? 'Certificate will expire' : 'Certificate will not expire'], err: [], code: will ? 1 : 0 };
    }
    if (!a.includes('-noout')) {
      const src = parsePem(r.text); const blk = String(r.text).replace(/\r/g, '').match(/-----BEGIN CERTIFICATE-----[\s\S]*?-----END CERTIFICATE-----/);
      if (src.length && blk) out.push(...blk[0].split('\n'));
    }
    return R(out);
  };

  const keyCmd = (name) => (a, stdin) => {
    const r = input(a, stdin, 'private key'); if (r.e) return E(r.e, 1);
    const k = parsePem(r.text).find((x) => x.t === 'key');
    if (!k) return E(`Could not read private key from ${opt(a, '-in') || '<stdin>'}`, 1);
    const out = [];
    if (a.includes('-modulus') && name === 'rsa') out.push(`Modulus=${modulus(k.key)}`);
    if (a.includes('-check')) out.push('RSA key ok');
    if (a.includes('-pubout')) out.push(...pem('PUBLIC KEY', { t: 'pub', key: k.key }).split('\n'));
    if (!a.includes('-noout') && !a.includes('-pubout') && !out.length) out.push(...String(r.text).split('\n'));
    return R(out);
  };

  const subjCn = (s) => (s && (s.match(/\/CN=([^/]+)/) || [])[1]) || null;
  const req = (a, stdin) => {
    if (a.includes('-in')) {
      const r = input(a, stdin, 'certificate request'); if (r.e) return E(r.e, 1);
      const q = parsePem(r.text).find((x) => x.t === 'csr');
      if (!q) return E(`Could not read certificate request from ${opt(a, '-in')}`, 1);
      const out = [];
      if (a.includes('-subject')) out.push(`subject=CN = ${q.cn}`);
      if (a.includes('-text')) out.push('Certificate Request:', '    Data:', '        Version: 1 (0x0)', `        Subject: CN = ${q.cn}`, '        Subject Public Key Info:', '            Public Key Algorithm: rsaEncryption', '                Public-Key: (2048 bit)', '        Requested Extensions:', '            X509v3 Subject Alternative Name: ', `                ${q.san.map((n) => `DNS:${n}`).join(', ')}`);
      if (a.includes('-verify')) out.unshift('Certificate request self-signature verify OK');
      if (!a.includes('-noout') && !out.length) out.push(...String(r.text).split('\n'));
      return R(out);
    }
    const cn = subjCn(opt(a, '-subj'));
    if (!cn) return E(['(체험판에는 질문에 답하는 화면이 없습니다. -subj 로 주세요)', 'openssl req -new -newkey rsa:2048 -nodes -keyout www.key -out www.csr -subj "/CN=www.example.com"'], 1);
    const sanOpt = opt(a, '-addext'); const san = sanOpt && /subjectAltName/.test(sanOpt) ? sanOpt.replace(/^subjectAltName\s*=\s*/, '').split(',').map((x) => x.trim().replace(/^DNS:/, '')) : [cn];
    let key;
    const kin = opt(a, '-key');
    if (kin) { const r = read(kin, 'private key'); if (r.e) return E(r.e, 1); const k = parsePem(r.text).find((x) => x.t === 'key'); if (!k) return E(`Could not read private key from ${kin}`, 1); key = k.key; } else {
      if (!a.includes('-newkey')) return E('(새 키를 만들려면 -newkey rsa:2048, 있는 키를 쓰려면 -key 파일)', 1);
      key = `k-${hash32(`${cn}${clock()}${Math.random()}`).slice(0, 12)}`;
      const ko = opt(a, '-keyout') || 'privkey.pem';
      const e = write(ko, makeKey(key), '600'); if (e) return E(e, 1);
    }
    const out = opt(a, '-out');
    const body = a.includes('-x509')
      ? makeCert({ cn, san, issuer: `CN = ${cn}`, nb: clock(), na: clock() + (+opt(a, '-days') || 30) * 86400000, key })
      : makeCsr({ cn, san, key });
    if (out) { const e = write(out, body); if (e) return E(e, 1); return R(a.includes('-newkey') ? ['.....+.....+++++++', '...+.....+++++++', '-----'] : []); }
    return R(body.split('\n'));
  };

  const genrsa = (a) => {
    const out = opt(a, '-out'); const key = makeKey(`k-${hash32(`${clock()}${Math.random()}`).slice(0, 12)}`);
    if (!out) return R(key.split('\n'));
    const e = write(out, key, '600'); return e ? E(e, 1) : R();
  };

  const digest = (name, label) => (a, stdin) => {
    const files = a.filter((x) => !x.startsWith('-'));
    if (!files.length) return R([`${label}(stdin)= ${name === 'md5' ? hash32((stdin || []).map(str).join('\n')) : hash32((stdin || []).map(str).join('\n')) + hash32(`s${(stdin || []).map(str).join('\n')}`)}`]);
    return R(files.map((f) => { const r = read(f, 'file'); const h = hash32(r.text || ''); return r.e ? r.e : `${label}(${f})= ${name === 'md5' ? h : h + hash32(`s${r.text}`)}`; }));
  };

  // ---------- httpd SSL ----------
  const sslConf = () => {
    const dir = getNode(['etc', 'httpd', 'conf.d']);
    for (const [name, f] of Object.entries(dir?.children || {})) {
      if (!name.endsWith('.conf') || f.type !== 'file') continue;
      const lines = (f.content || '').split('\n');
      const val = (k) => { const i = lines.findIndex((l) => new RegExp(`^\\s*${k}\\s+`, 'i').test(l)); return i >= 0 ? { v: lines[i].trim().split(/\s+/)[1].replace(/"/g, ''), line: i + 1 } : null; };
      const eng = val('SSLEngine');
      if (eng && /^on$/i.test(eng.v)) return { engLine: eng.line, file: `/etc/httpd/conf.d/${name}`, cert: val('SSLCertificateFile'), key: val('SSLCertificateKeyFile'), name: (val('ServerName') || {}).v || 'localhost' };
    }
    return null;
  };
  const sslCheck = () => {
    const c = sslConf(); if (!c) return { ok: true, conf: null };
    if (!installed('mod_ssl')) return { ok: false, syntax: true, errs: [`AH00526: Syntax error on line ${c.engLine} of ${c.file}:`, "Invalid command 'SSLEngine', perhaps misspelled or defined by a module not included in the server configuration"] };
    for (const [k, d] of [['SSLCertificateFile', c.cert], ['SSLCertificateKeyFile', c.key]]) {
      if (!d) return { ok: false, syntax: true, errs: [`AH02572: Failed to configure at least one certificate and key for ${c.name}:443`] };
      const n = getNode(resolve(d.v));
      if (!n || !n.content) return { ok: false, syntax: true, errs: [`AH00526: Syntax error on line ${d.line} of ${c.file}:`, `${k}: file '${d.v}' does not exist or is empty`] };
    }
    const crt = parsePem(getNode(resolve(c.cert.v)).content).find((x) => x.t === 'crt');
    const key = parsePem(getNode(resolve(c.key.v)).content).find((x) => x.t === 'key');
    if (!crt) return { ok: false, errs: [`AH02238: Unable to configure RSA server private key`, `SSL Library Error: error:0480006C:PEM routines::no start line (Expecting: TRUSTED CERTIFICATE)`] };
    if (!key) return { ok: false, errs: [`AH02238: Unable to configure RSA server private key`, `SSL Library Error: error:1E08010C:DECODER routines::unsupported (No supported data to decode.)`] };
    if (crt.key !== key.key) return { ok: false, errs: [`AH02565: Certificate and private key ${c.name}:443:0 from ${c.cert.v} and ${c.key.v} do not match`, 'AH00016: Configuration Failed'] };
    return { ok: true, conf: c, crt };
  };

  // httpd -t / apachectl configtest: 파일이 없으면 잡지만, 인증서·키 짝은 못 잡는다 (실제와 같음)
  ['httpd', 'apachectl'].forEach((name) => {
    const orig = C[name]; if (!orig) return;
    C[name] = (a, ...rest) => {
      const r = orig(a, ...rest);
      if (!(a.includes('-t') || a.includes('configtest')) || r.code) return r;
      const s = sslCheck();
      return !s.ok && s.syntax ? E(s.errs, 1) : r;
    };
  });

  const origSys = C.systemctl;
  C.systemctl = (a, ...rest) => {
    const sub = a.find((x) => !x.startsWith('-'));
    const isHttpd = a.some((x) => /^httpd(\.service)?$/.test(x));
    const r = origSys(a, ...rest);
    if (!isHttpd) return r;
    if (sub === 'stop') { S.tlsLive = null; return r; }
    const starts = ['start', 'restart', 'reload', 'try-restart', 'reload-or-restart'].includes(sub) || (sub === 'enable' && a.includes('--now'));
    if (!starts || r.code || !S.services.httpd?.active) return r;
    const s = sslCheck();
    if (!s.ok) {
      s.errs.forEach((e) => log('httpd[2291]', e));
      log('systemd[1]', 'httpd.service: Main process exited, code=exited, status=1/FAILURE');
      log('systemd[1]', "httpd.service: Failed with result 'exit-code'.");
      Object.assign(S.services.httpd, { active: false, failCode: 1, failed: true });
      S.tlsLive = null;
      return E([`Job for httpd.service failed because the control process exited with error code.`, 'See "systemctl status httpd.service" and "journalctl -xeu httpd.service" for details.'], 1);
    }
    S.tlsLive = s.conf ? { ...s.crt } : null;
    return r;
  };

  // 이 서버로 오는 이름인지 (/etc/hosts 또는 --resolve)
  const localName = (host, a) => {
    if (['localhost', '127.0.0.1', '::1'].includes(host)) return true;
    const rv = opt(a, '--resolve'); if (rv && rv.split(':')[0] === host && /^(127\.|::1)/.test(rv.split(':').slice(2).join(':'))) return true;
    const hosts = (getNode(['etc', 'hosts'])?.content || '').split('\n').filter((l) => !l.trim().startsWith('#'));
    return hosts.some((l) => { const [ip, ...names] = l.trim().split(/\s+/); return /^(127\.|::1$)/.test(ip || '') && names.includes(host); });
  };
  const TAIL = ['More details here: https://curl.se/docs/sslcerts.html', '', 'curl failed to verify the legitimacy of the server and therefore could not', 'establish a secure connection to it. To learn more about this situation and', 'how to fix it, please visit the web page mentioned above.'];

  const origCurl = C.curl;
  C.curl = (a, stdin, ...rest) => {
    const url = a.filter((x, i) => !x.startsWith('-') && !['--resolve', '-o', '-H', '-X', '-d', '-u', '-w', '--connect-timeout', '-m'].includes(a[i - 1])).pop() || '';
    const m = url.match(/^https:\/\/([^/:]+)(?::(\d+))?(\/.*)?$/);
    if (!m || !localName(m[1], a)) return origCurl(a, stdin, ...rest);
    const [, host, port = '443', path = '/'] = m;
    if (port !== '443') { const on = Object.values(S.services).some((s) => s.active && String(s.port) === port); return on ? E('curl: (35) OpenSSL/3.0.7: error:0A00010B:SSL routines::wrong version number', 35) : E(`curl: (7) Failed to connect to ${host} port ${port} after 0 ms: Couldn't connect to server`, 7); }
    const live = S.services.httpd?.active && S.tlsLive;
    if (!live) return E(`curl: (7) Failed to connect to ${host} port ${port} after 0 ms: Couldn't connect to server`, 7);
    const c = S.tlsLive; const insecure = a.includes('-k') || a.includes('--insecure');
    const verbose = a.includes('-v') ? ['* SSL connection using TLSv1.3 / TLS_AES_256_GCM_SHA384', '* Server certificate:', `*  subject: CN=${c.cn}`, `*  start date: ${sslDate(c.nb)}`, `*  expire date: ${sslDate(c.na)}`, `*  subjectAltName: ${c.san.join(', ')}`, `*  issuer: ${c.issuer.replace(/ = /g, '=').replace(/, /g, '; ')}`].map((t) => ({ t, c: 'dim' })) : [];
    if (!insecure) {
      if (c.na < clock()) return { out: [], err: [...verbose, 'curl: (60) SSL certificate problem: certificate has expired', ...TAIL], code: 60 };
      if (c.nb > clock()) return { out: [], err: [...verbose, 'curl: (60) SSL certificate problem: certificate is not yet valid', ...TAIL], code: 60 };
      if (c.issuer === `CN = ${c.cn}`) return { out: [], err: [...verbose, 'curl: (60) SSL certificate problem: self-signed certificate', ...TAIL], code: 60 };
      if (!nameMatch(host, c.san)) return { out: [], err: [...verbose, `curl: (60) SSL: no alternative certificate subject name matches target host name '${host}'`, ...TAIL], code: 60 };
    }
    const inner = a.map((x) => (x === url ? `http://localhost${path}` : x)).filter((x, i, arr) => x !== '-k' && x !== '--insecure' && x !== '-v' && x !== '--resolve' && arr[i - 1] !== '--resolve');
    const r = origCurl(inner, stdin, ...rest);
    return verbose.length ? { ...r, err: [...verbose, ...(r.err || [])] } : r;
  };

  const sClient = (a) => {
    const to = opt(a, '-connect') || '';
    const [host, port = '443'] = to.split(':');
    if (!host) return E('s_client: -connect host:port 를 주세요 (예: openssl s_client -connect www.example.com:443 -servername www.example.com)', 1);
    if (!localName(host, a) || !S.services.httpd?.active || !S.tlsLive || port !== '443') return E([`${localName(host, a) ? 'connect:errno=111' : `BIO_lookup_ex: system lib`}`, `40D7B2F4:error:8000006F:system library:BIO_connect:Connection refused`], 1);
    const c = S.tlsLive; const exp = c.na < clock(); const self = c.issuer === `CN = ${c.cn}`;
    const vcode = exp ? '10 (certificate has expired)' : self ? '18 (self-signed certificate)' : '0 (ok)';
    const blk = makeCert(c);
    return R(['CONNECTED(00000003)', ...(self ? [] : [`depth=1 ${c.issuer}`, 'verify return:1']), `depth=0 CN = ${c.cn}`, ...(exp ? ['verify error:num=10:certificate has expired', `notAfter=${sslDate(c.na)}`] : []), 'verify return:1', '---', 'Certificate chain', ` 0 s:CN = ${c.cn}`, `   i:${c.issuer}`, '   a:PKEY: rsaEncryption, 2048 (bit); sigalg: RSA-SHA256', `   v:NotBefore: ${sslDate(c.nb)}; NotAfter: ${sslDate(c.na)}`, '---', 'Server certificate', ...blk.split('\n'), `subject=CN = ${c.cn}`, `issuer=${c.issuer}`, '---', 'New, TLSv1.3, Cipher is TLS_AES_256_GCM_SHA384', `Verify return code: ${vcode}`, '---', 'DONE']);
  };

  const verify = (a) => {
    const files = a.filter((x, i) => !x.startsWith('-') && a[i - 1] !== '-CAfile');
    return files.length ? (() => {
      const out = []; let code = 0;
      files.forEach((f) => {
        const r = read(f, 'certificate'); const c = r.e ? null : parsePem(r.text).find((x) => x.t === 'crt');
        if (!c) { out.push(`Could not read certificate from ${f}`); code = 2; return; }
        if (c.na < clock()) { out.push(`CN = ${c.cn}`, `error 10 at 0 depth lookup: certificate has expired`, `error ${f}: verification failed`); code = 2; return; }
        if (c.issuer === `CN = ${c.cn}`) { out.push(`CN = ${c.cn}`, 'error 18 at 0 depth lookup: self-signed certificate', `error ${f}: verification failed`); code = 2; return; }
        out.push(`${f}: OK`);
      });
      return { out: code ? [] : out, err: code ? out : [], code };
    })() : E('verify: 확인할 인증서 파일을 주세요', 1);
  };

  const SUB = { x509, rsa: keyCmd('rsa'), pkey: keyCmd('pkey'), req, genrsa, s_client: sClient, verify, md5: digest('md5', 'MD5'), sha256: digest('sha256', 'SHA2-256') };
  C.openssl = (a, stdin) => {
    const [sub, ...rest] = a;
    if (!sub || sub === 'help') return R(['Standard commands', 'genrsa  pkey  req  rsa  s_client  verify  version  x509', '', 'Message Digest commands', 'md5  sha256']);
    if (sub === 'version') return R([a.includes('-a') ? 'OpenSSL 3.0.7 1 Nov 2022 (Library: OpenSSL 3.0.7 1 Nov 2022)\nbuilt on: reproducible build, date unspecified' : 'OpenSSL 3.0.7 1 Nov 2022 (Library: OpenSSL 3.0.7 1 Nov 2022)']);
    if (sub === 'dgst') return (rest.includes('-sha256') ? SUB.sha256 : SUB.md5)(rest.filter((x) => !/^-(sha256|md5)$/.test(x)), stdin);
    const f = SUB[sub];
    if (!f) return E([`Invalid command '${sub}'; type "help" for a list.`], 1);
    return f(rest, stdin);
  };

  return { sslCheck, parsePem, isRoot };
}
