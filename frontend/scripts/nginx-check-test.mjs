// nginx 설정 점검(도구 페이지) 판정을 확인한다.
// 실행: node scripts/nginx-check-test.mjs
import { NGINX_SAMPLE, checkNginx, parseNginx } from '../src/pages/tools/nginxCheckLogic.js';

let pass = 0; let fail = 0;
const check = (ok, label) => { if (ok) pass++; else { fail++; console.log('실패:', label); } };
const has = (r, key, status) => r.items.some((x) => x.key === key && (!status || x.status === status));

const s = checkNginx(NGINX_SAMPLE);
check(s.errors.length === 0 && s.servers === 1, '예시는 문법 정상, server 1개');
check(has(s, 'ssl_protocols', 'bad'), 'TLSv1 은 취약');
check(has(s, 'alias', 'bad'), 'location /static + alias .../ 는 off-by-slash 취약');
check(has(s, 'autoindex', 'warn'), 'autoindex on 은 확인');
check(has(s, 'WebSocket', 'warn'), '/ws/ 에 Upgrade 헤더 없음');
check(has(s, 'proxy_set_header Host', 'warn'), 'Host 헤더 없음');
check(has(s, 'X-Forwarded-Proto', 'warn'), 'HTTPS 인데 X-Forwarded-Proto 없음');
check(has(s, 'server_tokens', 'warn'), 'server_tokens 없음');
check(has(s, 'proxy_pass 끝의 /', 'info'), 'proxy_pass 끝 / 안내');

// 문법 오류
const e1 = parseNginx('server {\n    listen 80;\n    location / {\n        proxy_pass http://127.0.0.1:8080\n    }\n}');
check(e1.errors.length === 1 && e1.errors[0].line === 4 && /proxy_pass/.test(e1.errors[0].msg), '세미콜론 빠진 줄 번호');
check(/닫히지 않았/.test(parseNginx('server {\n listen 80;\n').errors[0]?.msg || ''), '닫히지 않은 블록');
check(/짝이 없는/.test(parseNginx('server { listen 80; }\n}').errors[0]?.msg || ''), '짝 없는 }');
check(parseNginx('server { add_header X "a;b}"; listen 80; } # } 주석').errors.length === 0, '따옴표·주석 안의 ; } 는 무시');
check(checkNginx('server {').items.length === 0, '문법 오류면 점검 항목 없이 오류만');

// 잘 만든 설정은 취약·확인 없음
const good = `http {
    server_tokens off;
    server {
        listen 443 ssl;
        server_name shop.example.com;
        ssl_certificate /etc/pki/tls/certs/a.crt;
        ssl_certificate_key /etc/pki/tls/private/a.key;
        ssl_protocols TLSv1.2 TLSv1.3;
        client_max_body_size 20m;
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        location / { proxy_pass http://app.internal:8080; }
        location /static/ { alias /var/www/static/; }
    }
}`;
const g = checkNginx(good);
check(!g.items.some((x) => x.status === 'bad' || x.status === 'warn'), `좋은 설정은 취약·확인 없음 (${g.items.filter((x) => x.status !== 'info').map((x) => x.key).join(',')})`);
check(!has(g, 'SELinux'), '외부 백엔드면 SELinux 안내 없음');

// 그 밖의 판정
check(has(checkNginx('server { listen 443 ssl; server_name a; }'), 'ssl_certificate', 'bad'), '443 ssl 인데 인증서 없음');
check(has(checkNginx('server { listen 80 default_server; } server { listen 80 default_server; }'), 'listen default_server', 'bad'), 'default_server 중복');
check(has(checkNginx('server { listen 80; location /img/ { alias /srv/img; } }'), 'alias', 'warn'), 'location / 있고 alias / 없음');
check(has(checkNginx('server { listen 80; location /api/ { proxy_pass http://b:8080/v1; } }'), 'proxy_pass 경로', 'warn'), 'location /api/ + /v1 끝 / 불일치');
check(has(checkNginx('server { listen 80; location / { proxy_pass http://127.0.0.1:3000; } }'), 'SELinux', 'info'), '127.0.0.1 백엔드면 SELinux 안내');
check(has(checkNginx('listen 80;'), 'server', 'info'), 'server 블록 없음 안내');

console.log(`nginx 점검: ${pass} 통과, ${fail} 실패`);
if (fail) process.exit(1);
