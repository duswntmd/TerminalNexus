// SELinux AVC 로그 풀이(src/lib/avc.js) 시험
// 실행: node scripts/avc-test.mjs
import process from 'node:process';
import { AVC_SAMPLE, parseAvc, parseAvcLine, groupAvc, explainAvc, analyzeAvc } from '../src/lib/avc.js';

let pass = 0;
let fail = 0;
const check = (ok, label, extra = '') => {
  if (ok) pass++;
  else { fail++; console.log('실패:', label, extra); }
};
const cmds = (ex) => ex.fixes.map((f) => f.cmd).join('\n');

// 읽기: 원문, ausearch -i, journalctl
{
  const r = parseAvcLine('type=AVC msg=audit(1798374536.645:600): avc:  denied  { read open } for  pid=4707 comm="httpd" path="/data/www/index.html" dev="dm-0" ino=33 scontext=system_u:system_r:httpd_t:s0 tcontext=unconfined_u:object_r:default_t:s0 tclass=file permissive=0');
  check(r && r.perms.join(',') === 'read,open', '권한 여러 개');
  check(r.comm === 'httpd' && r.path === '/data/www/index.html' && r.ino === '33', 'comm·path·ino');
  check(r.source === 'httpd_t' && r.target === 'default_t' && r.tclass === 'file', '표시 타입만 뽑기');
  check(!r.permissive && r.time instanceof Date, 'permissive·시각');
  const i = parseAvcLine('type=AVC msg=audit(12/27/2026 21:30:00.123:800) : avc:  denied  { read } for  pid=1 comm=sshd name=authorized_keys dev="dm-0" ino=7 scontext=system_u:system_r:sshd_t:s0-s0:c0.c1023 tcontext=unconfined_u:object_r:user_tmp_t:s0 tclass=file permissive=0');
  check(i && i.comm === 'sshd' && i.name === 'authorized_keys' && i.source === 'sshd_t', 'ausearch -i 형식(따옴표 없음)');
  check(i.timeText === '12/27/2026 21:30:00.123', 'ausearch -i 시각 글자 그대로');
  const j = parseAvcLine('Dec 27 21:30:00 web01 kernel: audit: type=1400 audit(1798374800.000:700): avc:  denied  { name_bind } for  pid=900 comm="nginx" src=8081 scontext=system_u:system_r:httpd_t:s0 tcontext=system_u:object_r:unreserved_port_t:s0 tclass=tcp_socket permissive=1');
  check(j && j.port === '8081' && j.portDir === 'src' && j.permissive, 'journalctl kernel audit 줄');
  check(parseAvcLine('type=SYSCALL msg=audit(1.0:1): arch=c000003e syscall=257 success=no') === null, 'AVC 아닌 줄은 무시');
  check(parseAvcLine('avc:  granted  { setenforce } for pid=1') === null, 'granted 는 무시');
  check(parseAvc('').length === 0 && parseAvc(null).length === 0, '빈 입력');
}

// 묶기
{
  const recs = parseAvc(AVC_SAMPLE);
  check(recs.length === 4, '예시 4줄');
  const g = groupAvc(recs);
  check(g.length === 3 && g[0].count === 2, '같은 거부 2줄은 하나로 묶음');
  const a = analyzeAvc(AVC_SAMPLE);
  check(a.total === 4 && a.groups.length === 3 && a.groups.every((x) => x.ex.fixes.length), 'analyzeAvc 전체');
}

const one = (line) => explainAvc(parseAvcLine(line));
const L = (perm, extra, s, t, cls, p = 0) => `type=AVC msg=audit(1.0:1): avc:  denied  { ${perm} } for  pid=1 ${extra} scontext=system_u:system_r:${s}:s0 tcontext=unconfined_u:object_r:${t}:s0 tclass=${cls} permissive=${p}`;

// 새 폴더(default_t) 읽기 → httpd_sys_content_t 규칙 + restorecon
{
  const ex = one(L('getattr', 'comm="httpd" path="/data/www/index.html" ino=5', 'httpd_t', 'default_t', 'file'));
  check(/semanage fcontext -a -t httpd_sys_content_t "\/data\/www\(\/\.\*\)\?"/.test(cmds(ex)), 'default_t 파일 → 부모 폴더 규칙', cmds(ex));
  check(/restorecon -Rv \/data\/www$/m.test(cmds(ex)), 'restorecon 부모 폴더');
  check(/규칙이 없는 새 경로/.test(ex.cause), '원인 설명');
  check(!/find \/ -xdev -inum/.test(cmds(ex)), '경로가 있으면 inode 찾기 안 함');
}
// 이름만 있으면 inode 로 경로 찾기
{
  const ex = one(L('search', 'comm="httpd" name="www" ino=33554500', 'httpd_t', 'default_t', 'dir'));
  check(/find \/ -xdev -inum 33554500/.test(cmds(ex)), '이름만 있으면 inode 로 찾기');
  check(ex.what.includes('이름이 www 인 폴더'), '무엇을: 이름');
}
// 쓰기 → rw 표시, 경고
{
  const ex = one(L('write', 'comm="php-fpm" path="/var/www/html/uploads/a.png"', 'httpd_t', 'httpd_sys_content_t', 'file'));
  check(/httpd_sys_rw_content_t "\/var\/www\/html\/uploads\(\/\.\*\)\?"/.test(cmds(ex)), '쓰기면 rw 표시');
  check(ex.notes.some((n) => /꼭 필요한 곳에만/.test(n)), '쓰기 표시 범위 경고');
}
// mv 로 옮겨 온 파일 → restorecon 먼저
{
  const ex = one(L('read', 'comm="httpd" path="/var/www/html/a.html"', 'httpd_t', 'user_home_t', 'file'));
  check(ex.fixes[0].cmd === 'restorecon -Rv /var/www/html/a.html', 'user_home_t → restorecon 먼저');
  check(/matchpathcon -V/.test(cmds(ex)), 'matchpathcon 확인');
}
// 포트 열기
{
  const ex = one(L('name_bind', 'comm="sshd" src=2222', 'sshd_t', 'unreserved_port_t', 'tcp_socket'));
  check(/semanage port -a -t ssh_port_t -p tcp 2222/.test(cmds(ex)), 'sshd name_bind → ssh_port_t');
  check(ex.what === '2222 번 TCP 포트 (표시 unreserved_port_t)', '무엇을: 포트', ex.what);
  const u = one(L('name_bind', 'comm="named" src=5353', 'named_t', 'unreserved_port_t', 'udp_socket'));
  check(/-t dns_port_t -p udp 5353/.test(cmds(u)), 'UDP 포트');
  const x = one(L('name_bind', 'comm="myapp" src=9999', 'myapp_t', 'unreserved_port_t', 'tcp_socket'));
  check(/<서비스>_port_t/.test(cmds(x)), '모르는 서비스는 자리표시');
}
// 다른 서버로 연결
{
  const db = one(L('name_connect', 'comm="php-fpm" dest=3306', 'httpd_t', 'mysqld_port_t', 'tcp_socket'));
  check(/setsebool -P httpd_can_network_connect_db on/.test(cmds(db)), 'DB 연결 → _db boolean');
  const api = one(L('name_connect', 'comm="nginx" dest=8080', 'httpd_t', 'http_cache_port_t', 'tcp_socket'));
  check(/setsebool -P httpd_can_network_connect on/.test(cmds(api)) && !/_db/.test(cmds(api)), '프록시 연결 → httpd_can_network_connect');
  const other = one(L('name_connect', 'comm="zabbix_agentd" dest=10051', 'zabbix_agent_t', 'zabbix_port_t', 'tcp_socket'));
  check(/getsebool -a \| grep zabbix/.test(cmds(other)), '다른 서비스는 boolean 찾기');
}
// NFS·CIFS·홈·ssh
{
  const n = one(L('read', 'comm="httpd" path="/mnt/share/a"', 'httpd_t', 'nfs_t', 'file'));
  check(/setsebool -P httpd_use_nfs on/.test(cmds(n)), 'httpd + nfs_t');
  const c = one(L('read', 'comm="smbd" path="/mnt/win/a"', 'smbd_t', 'cifs_t', 'file'));
  check(/setsebool -P samba_share_cifs on/.test(cmds(c)), 'samba + cifs_t');
  const h = one(L('getattr', 'comm="httpd" path="/home/kim/public_html"', 'httpd_t', 'user_home_dir_t', 'dir'));
  check(/httpd_enable_homedirs/.test(cmds(h)), '홈 폴더 웹');
  const s = one(L('read', 'comm="sshd" name="authorized_keys"', 'sshd_t', 'user_tmp_t', 'file'));
  check(/restorecon -Rv ~\/\.ssh/.test(cmds(s)), 'authorized_keys 표시');
}
// permissive, 모르는 도메인
{
  const p = one(L('read', 'comm="httpd" path="/data/a"', 'httpd_t', 'default_t', 'file', 1));
  check(/permissive=1/.test(p.notes[0]), 'permissive 안내가 맨 앞');
  const u = one(L('read', 'comm="custom" path="/opt/app/x"', 'custom_t', 'usr_t', 'file'));
  check(/audit2why/.test(cmds(u)) && u.who.includes('custom_t'), '모르는 서비스는 audit2why');
}

console.log(`\nAVC 풀이: ${pass} 통과, ${fail} 실패`);
process.exit(fail ? 1 : 0);
