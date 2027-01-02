// 체험 셸의 nginx 명령(-t, -T, -v, -s reload)과 리버스 프록시: conf.d 의 proxy_pass 를 읽어 curl 요청을 백엔드로 넘긴다.
// 백엔드가 안 떠 있으면 502 (111: Connection refused), SELinux 가 Enforcing 이고 httpd_can_network_connect 가 꺼져 있으며
// 백엔드 포트가 http_port_t 가 아니면 502 (13: Permission denied) 와 AVC name_connect 거부를 남긴다.

const BAD_GW = ['<html>', '<head><title>502 Bad Gateway</title></head>', '<body>', '<center><h1>502 Bad Gateway</h1></center>', '<hr><center>nginx/1.20.1</center>', '</body>', '</html>'];

export function installProxy({ S, C, R, E, getNode: getParts, mkdirp, isRoot, installed, log, now, userInfo = () => null }) {
  const getNode = (p) => getParts(p.split('/').filter(Boolean));
  const confFiles = () => {
    const main = getNode('/etc/nginx/nginx.conf');
    const d = getNode('/etc/nginx/conf.d');
    const inc = /^\s*include\s+\/etc\/nginx\/conf\.d\/\*\.conf\s*;/m.test(main?.content || '');
    const extra = inc && d ? Object.keys(d.children).filter((k) => k.endsWith('.conf') && d.children[k].type === 'file').sort().map((k) => [`/etc/nginx/conf.d/${k}`, d.children[k].content || '']) : [];
    return main ? [['/etc/nginx/nginx.conf', main.content || ''], ...extra] : extra;
  };
  // 아주 간단한 문법 검사: 중괄호 짝, 블록이 아닌 줄의 세미콜론
  const syntax = () => {
    for (const [path, text] of confFiles()) {
      let depth = 0;
      const lines = text.split('\n');
      for (let i = 0; i < lines.length; i++) {
        const l = lines[i].replace(/#.*$/, '').trim(); if (!l) continue;
        for (const ch of l) { if (ch === '{') depth++; else if (ch === '}') { depth--; if (depth < 0) return `nginx: [emerg] unexpected "}" in ${path}:${i + 1}`; } }
        if (!/[{};]$/.test(l)) {
          const next = (lines.slice(i + 1).find((x) => x.replace(/#.*$/, '').trim()) || '').trim();
          if (!next.startsWith('{')) return `nginx: [emerg] directive "${l.split(/\s+/)[0]}" is not terminated by ";" in ${path}:${i + 1}`;
        }
      }
      if (depth > 0) return `nginx: [emerg] unexpected end of file, expecting "}" in ${path}:${lines.length}`;
    }
    return null;
  };
  const upstreamFor = (port) => {
    for (const [path, text] of confFiles()) {
      if (path.endsWith('nginx.conf')) continue;
      const servers = text.split(/\bserver\s*\{/).slice(1);
      for (const s of servers) {
        const listen = +((s.match(/^\s*listen\s+(?:[\d.]+:)?(\d+)/m) || [])[1] || 80);
        const pp = s.match(/^\s*proxy_pass\s+http:\/\/([\w.-]+):(\d+)/m);
        if (listen === port && pp) return { host: pp[1], port: +pp[2], server: (s.match(/^\s*server_name\s+([^;]+);/m) || [])[1]?.trim() || '_', path };
      }
    }
    return null;
  };
  // conf.d 의 정적 파일 server: root 와 index
  const staticFor = (port) => {
    for (const [path, text] of confFiles()) {
      if (path.endsWith('nginx.conf')) continue;
      for (const s of text.split(/\bserver\s*\{/).slice(1)) {
        const listen = +((s.match(/^\s*listen\s+(?:[\d.]+:)?(\d+)/m) || [])[1] || 80);
        const root = (s.match(/^\s*root\s+([^;\s]+)\s*;/m) || [])[1];
        if (listen === port && root && !/^\s*proxy_pass\s/m.test(s)) return { root: root.replace(/\/$/, ''), index: ((s.match(/^\s*index\s+([^;]+);/m) || [])[1] || 'index.html').trim().split(/\s+/)[0], server: (s.match(/^\s*server_name\s+([^;]+);/m) || [])[1]?.trim() || '_' };
      }
    }
    return null;
  };
  // nginx 작업 프로세스(nginx 계정) 기준 권한: 소유자 → 그룹 → 기타
  const nginxBits = (n) => {
    const m = String(n.mode).padStart(3, '0').slice(-3);
    if (n.owner === 'nginx') return +m[0];
    if ((userInfo('nginx')?.groups || ['nginx']).includes(n.group || n.owner)) return +m[1];
    return +m[2];
  };
  const errLog = (line) => {
    const d = mkdirp(['var', 'log', 'nginx']);
    const f = d.children['error.log'] || (d.children['error.log'] = { type: 'file', content: '', mode: '644', owner: 'root', mtime: now() });
    const t = new Date(Date.now() + 9 * 3600000).toISOString().slice(0, 19).replace('T', ' ').replace(/-/g, '/');
    f.content = `${(f.content || '').replace(/\n*$/, '')}${f.content ? '\n' : ''}${t} ${line}`;
  };
  const portType = (p) => Object.entries(S.sel?.ports || {}).find(([, ps]) => ps.some((x) => x === String(p) || (x.includes('-') && p >= +x.split('-')[0] && p <= +x.split('-')[1])))?.[0] || 'unreserved_port_t';

  C.nginx = (a) => {
    if (!installed('nginx')) return E('-bash: nginx: command not found', 127);
    if (a.includes('-v')) return E('nginx version: nginx/1.20.1', 0);
    if (a.includes('-V')) return E(['nginx version: nginx/1.20.1', 'built with OpenSSL 3.2.2 4 Jun 2024', 'TLS SNI support enabled', 'configure arguments: --prefix=/usr/share/nginx --sbin-path=/usr/sbin/nginx --conf-path=/etc/nginx/nginx.conf ...'], 0);
    if (!isRoot()) return E(['nginx: [alert] could not open error log file: open() "/var/log/nginx/error.log" failed (13: Permission denied)', 'nginx: [emerg] open() "/run/nginx.pid" failed (13: Permission denied)'], 1);
    const bad = syntax();
    if (a.includes('-t') || a.includes('-T')) {
      if (bad) return E([bad, 'nginx: configuration file /etc/nginx/nginx.conf test failed'], 1);
      const ok = ['nginx: the configuration file /etc/nginx/nginx.conf syntax is ok', 'nginx: configuration file /etc/nginx/nginx.conf test is successful'];
      // 실제 nginx 는 이 두 줄을 stderr 로 내지만, 연습 화면에서 실패처럼 보이지 않게 stdout 으로 낸다
      if (a.includes('-T')) return R([...ok, ...confFiles().flatMap(([p, t]) => [`# configuration file ${p}:`, ...t.replace(/\n$/, '').split('\n'), ''])]);
      return R(ok);
    }
    const si = a.indexOf('-s');
    if (si >= 0) {
      if (!S.services.nginx?.active) return E(['nginx: [error] invalid PID number "" in "/run/nginx.pid"'], 1);
      if (bad) return E([bad], 1);
      return R();
    }
    return E('(체험판: nginx 는 systemctl start nginx 로 띄우세요. 검사는 nginx -t)', 1);
  };

  // 문법이 틀리면 nginx 가 뜨지 않는다 (실제로는 ExecStartPre=/usr/sbin/nginx -t 에서 실패)
  const origSys = C.systemctl;
  C.systemctl = (a, stdin) => {
    const verb = a.find((x) => !x.startsWith('-'));
    if (['start', 'restart', 'reload'].includes(verb) && a.some((x) => /^nginx(\.service)?$/.test(x)) && installed('nginx') && isRoot()) {
      const bad = syntax();
      if (bad) {
        const s = S.services.nginx;
        if (verb !== 'reload' && s) { s.active = false; s.failCode = '1/FAILURE'; s.failResult = 'exit-code'; s.failed = true; }
        log('nginx[3091]', bad); log('nginx[3091]', 'nginx: configuration file /etc/nginx/nginx.conf test failed');
        log('systemd[1]', `nginx.service: Control process exited, code=exited, status=1/FAILURE`);
        return E([`Job for nginx.service failed because the control process exited with error code.`, 'See "systemctl status nginx.service" and "journalctl -xeu nginx.service" for details.'], 1);
      }
    }
    return origSys(a, stdin);
  };

  const origCurl = C.curl;
  C.curl = (a, stdin) => {
    const url = a.filter((x) => !x.startsWith('-')).pop() || '';
    const m = url.match(/^(?:http:\/\/)?(localhost|127\.0\.0\.1)(?::(\d+))?(\/\S*)?$/);
    const port = m ? +(m[2] || 80) : 0;
    const ng = S.services.nginx;
    if (!m || !ng?.active || (ng.port || 80) !== port) return origCurl(a, stdin);
    const up = upstreamFor(port);
    const head = a.some((x) => /^-[a-zA-Z]*I[a-zA-Z]*$/.test(x)) || a.includes('--head');
    const path = m[3] || '/';
    if (!up) {
      const st = staticFor(port);
      if (!st) return origCurl(a, stdin);
      const rel = path.split('?')[0];
      const file = `${st.root}${rel}${rel.endsWith('/') ? st.index : ''}`;
      const parts = file.split('/').filter(Boolean);
      const page = (code, text) => [`<html>`, `<head><title>${code} ${text}</title></head>`, '<body>', `<center><h1>${code} ${text}</h1></center>`, '<hr><center>nginx/1.20.1</center>', '</body>', '</html>'];
      const fail = (code, text, errno, msg) => { errLog(`[error] 3092#3092: *${10 + (S.proxyReq = (S.proxyReq || 0) + 1)} open() "${file}" failed (${errno}: ${msg}), client: 127.0.0.1, server: ${st.server}, request: "${head ? 'HEAD' : 'GET'} ${rel} HTTP/1.1", host: "${m[1]}"`); return head ? R([`HTTP/1.1 ${code} ${text}`, 'Server: nginx/1.20.1', `Date: ${new Date().toUTCString()}`, 'Content-Type: text/html']) : R(page(code, text)); };
      // 거쳐 가는 폴더마다 x, 파일은 r
      for (let i = 0; i < parts.length; i++) {
        const n = getParts(parts.slice(0, i + 1));
        if (!n) return fail(404, 'Not Found', 2, 'No such file or directory');
        if (i < parts.length - 1 && !(nginxBits(n) & 1)) return fail(403, 'Forbidden', 13, 'Permission denied');
      }
      const n = getParts(parts);
      if (n.type === 'dir') return fail(403, 'Forbidden', 13, 'Permission denied');
      if (!(nginxBits(n) & 4)) return fail(403, 'Forbidden', 13, 'Permission denied');
      const ct = /\.png$/.test(file) ? 'image/png' : /\.css$/.test(file) ? 'text/css' : /\.js$/.test(file) ? 'application/javascript' : 'text/html';
      return head ? R(['HTTP/1.1 200 OK', 'Server: nginx/1.20.1', `Date: ${new Date().toUTCString()}`, `Content-Type: ${ct}`, `Content-Length: ${(n.content || '').length}`]) : R((n.content || '').split('\n'));
    }
    const req = `client: 127.0.0.1, server: ${up.server}, request: "${head ? 'HEAD' : 'GET'} ${path} HTTP/1.1", upstream: "http://${up.host}:${up.port}${path}", host: "${m[1]}"`;
    const reply = (code, text, body, extra = []) => (head ? R([`HTTP/1.1 ${code} ${text}`, 'Server: nginx/1.20.1', `Date: ${new Date().toUTCString()}`, 'Content-Type: text/html', ...extra]) : R(body));
    const backend = Object.entries(S.services).find(([, s]) => s.active && s.port === up.port);
    const local = ['127.0.0.1', 'localhost'].includes(up.host);
    if (!local || !backend) {
      errLog(`[error] 3092#3092: *${10 + (S.proxyReq = (S.proxyReq || 0) + 1)} connect() failed (111: Connection refused) while connecting to upstream, ${req}`);
      return reply(502, 'Bad Gateway', BAD_GW);
    }
    const type = portType(up.port);
    if (S.selinux !== 'Disabled' && !S.sel?.bools?.httpd_can_network_connect && type !== 'http_port_t') {
      const enforcing = S.selinux === 'Enforcing';
      S.sel.avc.push({ at: Date.now(), line: `type=AVC msg=audit(${(Date.now() / 1000).toFixed(3)}:${700 + S.sel.avc.length}): avc:  denied  { name_connect } for  pid=3092 comm="nginx" dest=${up.port} scontext=system_u:system_r:httpd_t:s0 tcontext=system_u:object_r:${type}:s0 tclass=tcp_socket permissive=${enforcing ? 0 : 1}` });
      if (S.sel.avc.length > 50) S.sel.avc.shift();
      if (enforcing) {
        errLog(`[crit] 3092#3092: *${10 + (S.proxyReq = (S.proxyReq || 0) + 1)} connect() to ${up.host}:${up.port} failed (13: Permission denied) while connecting to upstream, ${req}`);
        return reply(502, 'Bad Gateway', BAD_GW);
      }
    }
    const body = backend[1].body || '{"status":"UP"}';
    return head ? R(['HTTP/1.1 200 OK', 'Server: nginx/1.20.1', `Date: ${new Date().toUTCString()}`, 'Content-Type: application/json']) : R(body.split('\n'));
  };
}
