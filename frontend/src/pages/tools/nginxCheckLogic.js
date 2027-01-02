// nginx 설정 점검. 붙여 넣은 설정(또는 `nginx -T` 출력)을 블록 구조로 읽어 문법 오류와 자주 사고 나는 설정을 짚는다.
// 실제 nginx 처럼 모든 지시어를 아는 것은 아니고, 리버스 프록시·SSL·보안 점검에서 자주 보는 것만 본다.

export const NGINX_SAMPLE = `# 점검할 nginx 설정을 붙여 넣으세요 (nginx -T 출력도 됩니다. 아래는 예시)
server {
    listen 443 ssl;
    server_name shop.example.com;
    ssl_certificate     /etc/pki/tls/certs/shop.crt;
    ssl_certificate_key /etc/pki/tls/private/shop.key;
    ssl_protocols TLSv1 TLSv1.2;

    location /api/ {
        proxy_pass http://127.0.0.1:8080/;
    }

    location /ws/ {
        proxy_pass http://127.0.0.1:8080;
        proxy_set_header Host $host;
    }

    location /static {
        alias /var/www/static/;
        autoindex on;
    }
}`;

/** 블록 트리로 읽기. { tree, errors } — 노드: { name, args, line, children|null } */
export const parseNginx = (text) => {
  const src = String(text || '');
  const errors = [];
  const root = { name: 'main', args: [], line: 0, children: [] };
  const stack = [root];
  let tok = ''; let words = []; let wordLine = 0; let line = 1; let quote = null;
  const pushWord = () => { if (tok) { if (!words.length) wordLine = line; words.push(tok); tok = ''; } };
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (ch === '\n') line++;
    if (quote) { if (ch === quote && src[i - 1] !== '\\') { quote = null; } else tok += ch; continue; }
    if (ch === '"' || ch === "'") { quote = ch; if (!tok && !words.length) wordLine = line; continue; }
    if (ch === '#') { pushWord(); while (i < src.length && src[i] !== '\n') i++; line++; continue; }
    if (/\s/.test(ch)) { pushWord(); continue; }
    if (ch === ';') {
      pushWord();
      if (!words.length) continue;
      stack[stack.length - 1].children.push({ name: words[0], args: words.slice(1), line: wordLine, children: null });
      words = []; continue;
    }
    if (ch === '{') {
      pushWord();
      const node = { name: words[0] || '', args: words.slice(1), line: words.length ? wordLine : line, children: [] };
      stack[stack.length - 1].children.push(node); stack.push(node); words = []; continue;
    }
    if (ch === '}') {
      pushWord();
      if (words.length) { errors.push({ line: wordLine, msg: `"${words[0]}" 뒤에 ; 가 없습니다 (nginx: directive "${words[0]}" is not terminated by ";")` }); words = []; }
      if (stack.length === 1) { errors.push({ line, msg: '짝이 없는 } 입니다 (nginx: unexpected "}")' }); continue; }
      stack.pop(); continue;
    }
    tok += ch;
  }
  pushWord();
  if (words.length) errors.push({ line: wordLine, msg: `"${words[0]}" 뒤에 ; 가 없습니다` });
  if (stack.length > 1) errors.push({ line: stack[stack.length - 1].line, msg: `${stack[stack.length - 1].name} 블록이 닫히지 않았습니다 (nginx: unexpected end of file, expecting "}")` });
  return { tree: root, errors };
};

const all = (node, name) => {
  const out = [];
  const walk = (n) => (n.children || []).forEach((c) => { if (c.name === name) out.push(c); if (c.children) walk(c); });
  walk(node); return out;
};
const direct = (node, name) => (node.children || []).filter((c) => c.name === name);
// location → server → http 순으로 상속되는 지시어 찾기
const inherited = (chain, name) => { for (let i = chain.length - 1; i >= 0; i--) { const d = direct(chain[i], name); if (d.length) return d; } return []; };

export const checkNginx = (text) => {
  const { tree, errors } = parseNginx(text);
  const items = [];
  const add = (status, key, line, why) => items.push({ id: `${key}-${line}-${items.length}`, status, key, line, why });
  if (errors.length) return { items, errors, servers: 0 };

  const http = all(tree, 'http')[0] || tree;
  const servers = all(tree, 'server').filter((s) => s.children);

  const tokens = inherited([tree, http], 'server_tokens');
  if (!tokens.length || tokens[0].args[0] !== 'off') add('warn', 'server_tokens', tokens[0]?.line || 0, '응답 헤더와 오류 페이지에 nginx 버전이 나옵니다. 보안 점검의 "웹 서버 정보 노출" 항목입니다. http 블록에 server_tokens off; 를 넣으세요.');

  const defaults = {};
  servers.forEach((srv) => {
    const listens = direct(srv, 'listen');
    const ssl = listens.some((l) => l.args.includes('ssl') || /(^|:)443$/.test(l.args[0] || ''));
    const name = direct(srv, 'server_name')[0];
    const label = name ? name.args.join(' ') : '(server_name 없음)';
    listens.filter((l) => l.args.includes('default_server')).forEach((l) => {
      const port = (l.args[0] || '80').replace(/^.*:/, '');
      if (defaults[port]) add('bad', 'listen default_server', l.line, `${port} 번 포트에 default_server 가 두 번 있습니다(${defaults[port]}행). nginx -t 가 "a duplicate default server" 로 실패합니다.`);
      else defaults[port] = l.line;
    });
    if (!name) add('info', 'server_name', srv.line, '이 server 에 server_name 이 없습니다. 이름이 안 맞는 요청은 그 포트의 기본 server 로 가니, 어느 블록이 받는지 확인하세요.');
    if (ssl) {
      if (!inherited([tree, http, srv], 'ssl_certificate').length) add('bad', 'ssl_certificate', srv.line, `${label}: 443(ssl) 을 듣는데 인증서가 없습니다. nginx 가 "no ssl_certificate is defined" 로 연결을 끊습니다.`);
      const proto = inherited([tree, http, srv], 'ssl_protocols')[0];
      if (proto && proto.args.some((p) => /^(SSLv2|SSLv3|TLSv1|TLSv1\.1)$/.test(p))) add('bad', 'ssl_protocols', proto.line, `${proto.args.join(' ')} 에 오래된 프로토콜이 있습니다. TLSv1·TLSv1.1 은 취약점 점검에서 바로 지적됩니다. ssl_protocols TLSv1.2 TLSv1.3; 으로 두세요.`);
    }
    const body = inherited([tree, http, srv], 'client_max_body_size')[0];
    const locs = all(srv, 'location');
    locs.forEach((loc) => {
      const chain = [tree, http, srv, loc];
      const path = loc.args[loc.args.length - 1] || '';
      const isRegex = loc.args[0] === '~' || loc.args[0] === '~*';
      const pp = direct(loc, 'proxy_pass')[0];
      if (pp) {
        const target = pp.args[0] || '';
        const m = target.match(/^https?:\/\/[^/]+(\/.*)?$/);
        const uri = m ? m[1] || '' : '';
        const headers = inherited(chain, 'proxy_set_header').map((h) => (h.args[0] || '').toLowerCase());
        if (!headers.includes('host')) add('warn', 'proxy_set_header Host', pp.line, `location ${path}: Host 를 넘기지 않아 백엔드는 Host 를 "${target.replace(/^https?:\/\//, '').split('/')[0]}" 로 봅니다. 앱이 만드는 리다이렉트·링크 주소가 틀어지니 proxy_set_header Host $host; 를 넣으세요.`);
        if (ssl && !headers.includes('x-forwarded-proto')) add('warn', 'X-Forwarded-Proto', pp.line, `location ${path}: HTTPS 로 받는데 X-Forwarded-Proto 를 안 넘깁니다. 백엔드는 http 로 들어온 줄 알고 http:// 로 리다이렉트해 무한 반복이나 혼합 콘텐츠가 납니다.`);
        if (!headers.includes('x-forwarded-for') && !headers.includes('x-real-ip')) add('info', 'X-Forwarded-For', pp.line, `location ${path}: 손님 IP 를 넘기지 않아 앱 로그에는 모두 127.0.0.1 로 찍힙니다. proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;`);
        if (!isRegex && uri) {
          if (uri === '/' && path !== '/') add('info', 'proxy_pass 끝의 /', pp.line, `location ${path} + proxy_pass ${target}: 주소 뒤에 / 가 있으면 ${path} 부분을 떼고 넘깁니다. ${path}users → 백엔드에는 /users 로 갑니다. 앱이 ${path} 를 포함한 경로를 기대하면 404 가 납니다.`);
          else if (path.endsWith('/') !== uri.endsWith('/')) add('warn', 'proxy_pass 경로', pp.line, `location ${path} 와 proxy_pass 의 경로(${uri}) 끝 / 가 서로 다릅니다. 이어 붙을 때 // 가 되거나 / 가 빠집니다.`);
        }
        if (/ws|socket/i.test(path) && !headers.includes('upgrade')) add('warn', 'WebSocket', pp.line, `location ${path}: 웹소켓처럼 보이는데 Upgrade 헤더를 안 넘깁니다. proxy_http_version 1.1; proxy_set_header Upgrade $http_upgrade; proxy_set_header Connection "upgrade"; 가 없으면 연결이 바로 끊기거나 400 이 납니다.`);
        if (/^https?:\/\/(127\.0\.0\.1|localhost)(:|\/|$)/.test(target)) add('info', 'SELinux', pp.line, `RHEL·Rocky 에서 nginx 가 ${target} 로 붙으려면 SELinux boolean 이 필요할 수 있습니다. 502 와 error.log 의 (13: Permission denied) 가 보이면 setsebool -P httpd_can_network_connect on.`);
      }
      const alias = direct(loc, 'alias')[0];
      if (alias && !isRegex) {
        const a = alias.args[0] || '';
        if (!path.endsWith('/') && a.endsWith('/')) add('bad', 'alias', alias.line, `location ${path} (끝 / 없음) + alias ${a} (끝 / 있음): ${path}../ 로 alias 폴더 바깥을 읽을 수 있는 경로 탐색 취약점(off-by-slash)입니다. location ${path}/ 로 / 를 맞추세요.`);
        else if (path.endsWith('/') && !a.endsWith('/')) add('warn', 'alias', alias.line, `location ${path} 는 / 로 끝나는데 alias ${a} 는 아닙니다. 파일 경로가 붙어 버려(${a}file) 404 가 납니다.`);
      }
      direct(loc, 'autoindex').filter((x) => x.args[0] === 'on').forEach((x) => add('warn', 'autoindex', x.line, `location ${path}: 디렉터리 목록이 그대로 보입니다. 보안 점검의 "디렉터리 리스팅" 항목입니다. 필요 없으면 지우세요.`));
    });
    if (!body && locs.some((l) => direct(l, 'proxy_pass').length)) add('info', 'client_max_body_size', srv.line, `${label}: 정하지 않으면 1m 입니다. 그보다 큰 파일을 올리면 nginx 가 413 Request Entity Too Large 로 막습니다.`);
  });
  if (!servers.length) add('info', 'server', 0, 'server 블록을 찾지 못했습니다. conf.d 의 파일 하나만 붙여 넣었다면 그대로 괜찮고, 전체를 보려면 nginx -T 출력을 붙여 넣으세요.');
  return { items, errors, servers: servers.length };
};
