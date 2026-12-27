// SELinux 거부(AVC) 로그 풀이: ausearch 원문, ausearch -i 해석 형식, journalctl 의 kernel audit 줄을 읽어
// 누가(scontext) 무엇을(tcontext·tclass) 어떻게(권한) 하려다 막혔는지 쉬운 말로 바꾸고, 고치는 명령을 제안한다.
// 같은 거부는 묶어서 개수를 센다. 모든 처리는 브라우저 안에서만 한다.

export const AVC_SAMPLE = [
  'type=AVC msg=audit(1798374536.645:600): avc:  denied  { search } for  pid=4707 comm="httpd" name="www" dev="dm-0" ino=33554500 scontext=system_u:system_r:httpd_t:s0 tcontext=unconfined_u:object_r:default_t:s0 tclass=dir permissive=0',
  'type=AVC msg=audit(1798374536.645:601): avc:  denied  { search } for  pid=4707 comm="httpd" name="www" dev="dm-0" ino=33554500 scontext=system_u:system_r:httpd_t:s0 tcontext=unconfined_u:object_r:default_t:s0 tclass=dir permissive=0',
  'type=AVC msg=audit(1798374602.118:612): avc:  denied  { name_connect } for  pid=4711 comm="php-fpm" dest=3306 scontext=system_u:system_r:httpd_t:s0 tcontext=system_u:object_r:mysqld_port_t:s0 tclass=tcp_socket permissive=0',
  'type=AVC msg=audit(1798374700.002:630): avc:  denied  { name_bind } for  pid=1888 comm="sshd" src=2222 scontext=system_u:system_r:sshd_t:s0 tcontext=system_u:object_r:unreserved_port_t:s0 tclass=tcp_socket permissive=0',
].join('\n');

const PERM_KO = {
  read: '읽기', write: '쓰기', open: '열기', getattr: '속성 보기', search: '폴더 안으로 들어가기', name_bind: '포트 열기(듣기)', name_connect: '다른 서버로 연결',
  execute: '실행', execute_no_trans: '실행', create: '만들기', add_name: '폴더에 새 이름 추가', remove_name: '폴더에서 이름 빼기', unlink: '지우기', append: '덧붙이기',
  rename: '이름 바꾸기', setattr: '속성 바꾸기', lock: '잠그기', ioctl: '장치 제어', map: '메모리에 올리기', connectto: '소켓으로 연결', read_file: '읽기', write_file: '쓰기',
  relabelfrom: '표시 바꾸기', relabelto: '표시 바꾸기', listen: '연결 기다리기', bind: '주소 붙이기', sendto: '보내기', mounton: '마운트', watch: '변경 감시',
};
const WRITE_PERMS = ['write', 'append', 'create', 'add_name', 'remove_name', 'unlink', 'rename', 'setattr', 'link'];
const CLASS_KO = { file: '파일', dir: '폴더', lnk_file: '링크', sock_file: '소켓 파일', tcp_socket: 'TCP 포트', udp_socket: 'UDP 포트', unix_stream_socket: '유닉스 소켓', chr_file: '장치 파일', blk_file: '블록 장치', fifo_file: '파이프', process: '프로세스', capability: '관리자 권한' };

// 서비스 도메인 → 쉬운 이름, 읽기용 표시, 쓰기용 표시, 포트 표시, boolean 앞말
const DOMAINS = {
  httpd_t: { name: '웹 서버(httpd·nginx·php-fpm)', read: 'httpd_sys_content_t', write: 'httpd_sys_rw_content_t', port: 'http_port_t', prefix: 'httpd' },
  sshd_t: { name: 'SSH 서버(sshd)', read: 'ssh_home_t', write: 'ssh_home_t', port: 'ssh_port_t', prefix: 'ssh' },
  mysqld_t: { name: 'MySQL·MariaDB', read: 'mysqld_db_t', write: 'mysqld_db_t', port: 'mysqld_port_t', prefix: 'mysql' },
  postgresql_t: { name: 'PostgreSQL', read: 'postgresql_db_t', write: 'postgresql_db_t', port: 'postgresql_port_t', prefix: 'postgresql' },
  named_t: { name: 'DNS 서버(named)', read: 'named_zone_t', write: 'named_cache_t', port: 'dns_port_t', prefix: 'named' },
  smbd_t: { name: 'Samba', read: 'samba_share_t', write: 'samba_share_t', port: 'smbd_port_t', prefix: 'samba' },
  ftpd_t: { name: 'FTP 서버(vsftpd)', read: 'public_content_t', write: 'public_content_rw_t', port: 'ftp_port_t', prefix: 'ftpd' },
  container_t: { name: '컨테이너(podman·docker)', read: 'container_file_t', write: 'container_file_t', port: null, prefix: 'container' },
  squid_t: { name: '프록시(squid)', read: 'squid_cache_t', write: 'squid_cache_t', port: 'squid_port_t', prefix: 'squid' },
  zabbix_agent_t: { name: 'Zabbix 에이전트', read: null, write: null, port: 'zabbix_agent_port_t', prefix: 'zabbix' },
  redis_t: { name: 'Redis', read: 'redis_var_lib_t', write: 'redis_var_lib_t', port: 'redis_port_t', prefix: 'redis' },
  logrotate_t: { name: 'logrotate', read: 'var_log_t', write: 'var_log_t', port: null, prefix: 'logrotate' },
  crond_t: { name: 'cron', read: null, write: null, port: null, prefix: 'cron' },
  nfsd_t: { name: 'NFS 서버', read: null, write: null, port: null, prefix: 'nfs' },
  init_t: { name: 'systemd(init)', read: null, write: null, port: null, prefix: '' },
  unconfined_service_t: { name: '제한 없는 서비스', read: null, write: null, port: null, prefix: '' },
};
// 흔한 대상 표시가 뜻하는 것
const TARGET_HINT = {
  default_t: '규칙이 없는 새 경로(/data 같은 직접 만든 폴더)에 붙는 기본 표시입니다.',
  user_home_t: '사용자 홈 폴더의 표시입니다. 홈에서 만든 파일을 mv 로 옮기면 이 표시를 그대로 들고 갑니다.',
  user_home_dir_t: '사용자 홈 폴더 자체의 표시입니다.',
  admin_home_t: 'root 홈(/root)의 표시입니다. /root 에서 만든 파일을 mv 로 옮기면 이 표시를 그대로 들고 갑니다.',
  user_tmp_t: '/tmp 에서 만든 파일의 표시입니다. mv 로 옮기면 이 표시를 그대로 들고 갑니다.',
  tmp_t: '/tmp 폴더의 표시입니다.',
  nfs_t: 'NFS 로 마운트한 경로의 표시입니다. 파일마다 표시를 바꿀 수 없어 boolean 으로 허용합니다.',
  cifs_t: 'CIFS(윈도우 공유)로 마운트한 경로의 표시입니다. 파일마다 표시를 바꿀 수 없어 boolean 으로 허용합니다.',
  unreserved_port_t: '어떤 서비스용으로도 등록되지 않은 포트입니다.',
  unlabeled_t: '표시가 아예 없는 파일입니다. SELinux 를 꺼 두었다 켰거나 다른 시스템에서 가져온 디스크일 때 생깁니다.',
  var_t: '/var 아래 규칙 없는 경로의 표시입니다.',
  etc_t: '/etc 아래 일반 설정 파일의 표시입니다.',
};
const DB_PORTS = ['3306', '5432', '1521', '1433', '27017', '6379'];

const field = (line, key) => {
  const m = line.match(new RegExp(`\\b${key}=("([^"]*)"|(\\S+))`));
  return m ? (m[2] ?? m[3]) : null;
};
const typeOf = (ctx) => (ctx ? ctx.split(':')[2] || ctx : null);

/** 한 줄을 읽어 AVC 기록으로. AVC 가 아니면 null */
export function parseAvcLine(line) {
  if (!/avc:\s+denied/.test(line)) return null;
  const perms = (line.match(/denied\s+\{([^}]*)\}/)?.[1] || '').trim().split(/\s+/).filter(Boolean);
  const scontext = field(line, 'scontext'); const tcontext = field(line, 'tcontext');
  if (!scontext || !tcontext) return null;
  const tm = line.match(/audit\(([\d.]+):(\d+)\)/);
  const tmI = line.match(/audit\(([^)]+?):(\d+)\)\s*:/);
  return {
    perms,
    comm: field(line, 'comm'),
    exe: field(line, 'exe'),
    pid: field(line, 'pid'),
    name: field(line, 'name'),
    path: field(line, 'path'),
    ino: field(line, 'ino'),
    port: field(line, 'src') || field(line, 'dest'),
    portDir: field(line, 'src') ? 'src' : field(line, 'dest') ? 'dest' : null,
    scontext, tcontext, source: typeOf(scontext), target: typeOf(tcontext),
    tclass: field(line, 'tclass'),
    permissive: field(line, 'permissive') === '1',
    time: tm ? new Date(+tm[1] * 1000) : null,
    timeText: tm ? null : tmI ? tmI[1] : null,
    raw: line.trim(),
  };
}

export function parseAvc(text) {
  return String(text || '').split(/\r?\n/).map(parseAvcLine).filter(Boolean);
}

const keyOf = (r) => [r.source, r.target, r.tclass, r.perms.join(' '), r.path || r.name || '', r.port || '', r.comm || ''].join('|');

/** 같은 거부를 묶는다: [{ rec, count }] (처음 나온 순서) */
export function groupAvc(recs) {
  const map = new Map();
  recs.forEach((r) => {
    const k = keyOf(r);
    if (map.has(k)) map.get(k).count++;
    else map.set(k, { rec: r, count: 1 });
  });
  return [...map.values()];
}

const parentGlob = (path, isDir) => {
  if (!path || !path.startsWith('/')) return '"/경로(/.*)?"';
  const dir = isDir ? path.replace(/\/$/, '') : path.replace(/\/[^/]*$/, '') || '/';
  return `"${dir}(/.*)?"`;
};

/** 기록 하나를 풀이: { who, what, act, cause, fixes: [{cmd, why}], notes: [] } */
export function explainAvc(r) {
  const d = DOMAINS[r.source] || null;
  const who = d ? `${d.name}` : `${r.comm || '프로그램'} (${r.source})`;
  const permText = r.perms.map((p) => PERM_KO[p] ? `${p}(${PERM_KO[p]})` : p).join(', ');
  const cls = CLASS_KO[r.tclass] || r.tclass;
  const objName = r.path || r.name || '';
  const isWrite = r.perms.some((p) => WRITE_PERMS.includes(p));
  const fixes = []; const notes = [];
  let cause = TARGET_HINT[r.target] || '';
  const where = r.path ? `${cls} ${r.path}` : r.name ? `이름이 ${r.name} 인 ${cls}` : cls;

  if (r.tclass === 'tcp_socket' || r.tclass === 'udp_socket') {
    const proto = r.tclass === 'udp_socket' ? 'udp' : 'tcp';
    if (r.perms.includes('name_bind')) {
      const pt = d?.port || '<서비스>_port_t';
      cause = `${r.port || '이'} 번 포트가 ${d ? d.name : '이 서비스'}용으로 등록되어 있지 않습니다. ${TARGET_HINT[r.target] || `지금은 ${r.target} 로 등록되어 있습니다.`}`;
      fixes.push({ cmd: `semanage port -l | grep -w ${r.port || '포트'}`, why: '이 포트가 이미 다른 용도로 등록되어 있는지 먼저 봅니다.' });
      fixes.push({ cmd: `semanage port -a -t ${pt} -p ${proto} ${r.port || '포트'}`, why: '서비스용 포트로 등록합니다. 다른 용도로 이미 등록되어 있으면 -a 대신 -m 으로 바꿉니다.' });
    } else if (r.perms.includes('name_connect')) {
      if (r.source === 'httpd_t') {
        const db = DB_PORTS.includes(String(r.port)) || /mysqld|postgresql|oracle|mssql|mongod|redis/.test(r.target);
        const b = db ? 'httpd_can_network_connect_db' : 'httpd_can_network_connect';
        cause = `웹 서버는 기본으로 다른 서버에 연결하지 못합니다. ${db ? 'DB 포트로 나가는 연결이 막혔습니다.' : `${r.port || ''} 번 포트(${r.target})로 나가는 연결이 막혔습니다. 리버스 프록시·외부 API 호출에서 흔합니다.`}`;
        fixes.push({ cmd: `getsebool ${b}`, why: '지금 꺼져 있는지 확인합니다.' });
        fixes.push({ cmd: `setsebool -P ${b} on`, why: `-P 를 붙여야 재부팅 뒤에도 유지됩니다.${db ? ' DB 만 필요하면 httpd_can_network_connect 보다 범위가 좁은 이쪽을 씁니다.' : ''}` });
      } else {
        cause = `${who} 가 ${r.port || ''} 번 포트(${r.target})로 나가는 연결을 허용받지 못했습니다.`;
        fixes.push({ cmd: `getsebool -a | grep ${d?.prefix || r.source.replace(/_t$/, '')}`, why: '이 서비스용 boolean 중에 연결을 허용하는 스위치가 있는지 찾습니다.' });
        fixes.push({ cmd: `semanage port -l | grep -w ${r.port || '포트'}`, why: '대상 포트가 어떤 용도로 등록되어 있는지 봅니다. 비표준 포트로 붙는다면 그 포트를 대상 서비스 포트로 등록하는 방법도 있습니다.' });
      }
    }
  } else if (r.target === 'nfs_t' || r.target === 'cifs_t') {
    const kind = r.target === 'nfs_t' ? 'nfs' : 'cifs';
    const b = r.source === 'httpd_t' ? `httpd_use_${kind}` : r.source === 'smbd_t' ? `samba_share_${kind}` : r.source === 'ftpd_t' ? `ftpd_use_${kind}` : r.source === 'container_t' ? `virt_use_${kind}` : null;
    fixes.push({ cmd: `getsebool -a | grep ${kind}`, why: `${kind.toUpperCase()} 관련 스위치 목록을 봅니다.` });
    if (b) fixes.push({ cmd: `setsebool -P ${b} on`, why: `${who} 가 ${kind.toUpperCase()} 경로를 쓰게 허용합니다.` });
    notes.push(`마운트할 때 -o context="system_u:object_r:${d?.read || 'httpd_sys_content_t'}:s0" 를 주는 방법도 있습니다. 그 마운트 전체가 한 표시로 보입니다.`);
  } else if ((r.target === 'user_home_dir_t' || r.target === 'user_home_t') && r.source === 'httpd_t' && /home/.test(r.path || '')) {
    fixes.push({ cmd: 'setsebool -P httpd_enable_homedirs on', why: '~/public_html 처럼 홈 폴더를 웹으로 보여 주는 경우에만 켭니다.' });
    notes.push('홈 폴더를 웹 문서 폴더로 쓰는 것보다 /var/www 나 별도 폴더로 옮기는 편이 안전합니다.');
  } else if (r.source === 'sshd_t' && /ssh|authorized_keys/.test(`${r.path || ''}${r.name || ''}`)) {
    cause = 'authorized_keys 나 .ssh 폴더의 표시가 틀렸습니다. 다른 곳에서 만든 파일을 옮겨 왔을 때 흔합니다.';
    fixes.push({ cmd: 'restorecon -Rv ~/.ssh', why: '홈의 .ssh 를 규칙대로(ssh_home_t) 다시 표시합니다. 다른 사용자라면 /home/계정/.ssh 로 바꿉니다.' });
  } else if (['file', 'dir', 'lnk_file', 'sock_file'].includes(r.tclass)) {
    const want = d ? (isWrite ? d.write : d.read) : null;
    const moved = ['user_home_t', 'admin_home_t', 'user_tmp_t'].includes(r.target);
    if (r.ino && !r.path) fixes.push({ cmd: `find / -xdev -inum ${r.ino} 2>/dev/null`, why: `AVC 에는 이름(${r.name || '?'})만 있어서 전체 경로를 inode 번호로 찾습니다. ausearch -i 로 보면 PATH 기록에 경로가 나오기도 합니다.` });
    if (moved) {
      fixes.push({ cmd: `restorecon -Rv ${r.path || '<경로>'}`, why: '옮겨 온 파일은 대개 그 자리의 규칙이 이미 맞습니다. 규칙대로 다시 표시만 하면 됩니다.' });
      fixes.push({ cmd: `matchpathcon -V ${r.path || '<경로>'}`, why: '규칙과 지금 표시를 비교합니다. verified 가 나와야 합니다. 여전히 다르면 아래처럼 규칙부터 등록합니다.' });
    }
    if (want) {
      fixes.push({ cmd: `semanage fcontext -a -t ${want} ${parentGlob(r.path, r.tclass === 'dir')}`, why: `${isWrite ? '쓰기까지 필요하므로 쓰기용 표시' : '읽기용 표시'}(${want}) 규칙을 경로에 등록합니다. (/.*)? 는 폴더와 그 아래 전부라는 뜻입니다.` });
      fixes.push({ cmd: `restorecon -Rv ${r.path ? (r.tclass === 'dir' ? r.path : r.path.replace(/\/[^/]*$/, '') || '/') : '<경로>'}`, why: '등록한 규칙대로 실제 파일 표시를 바꿉니다. semanage 만 하고 끝내면 그대로입니다.' });
      if (isWrite && d?.write !== d?.read) notes.push(`쓰기 표시(${d.write})는 업로드·캐시 폴더처럼 꼭 필요한 곳에만 붙입니다. 문서 폴더 전체에 붙이면 웹 셸 같은 공격에 쓰기를 열어 주게 됩니다.`);
    } else if (!moved) {
      fixes.push({ cmd: `ls -Z ${r.path || '<경로>'}`, why: '지금 붙은 표시를 확인합니다.' });
      fixes.push({ cmd: `ausearch -m avc -ts recent | audit2why`, why: '정책이 무엇을 기대하는지 설명을 봅니다. 서비스 문서에서 그 서비스용 표시(…_t)를 찾아 semanage fcontext 로 등록합니다.' });
    }
  } else {
    fixes.push({ cmd: 'ausearch -m avc -ts recent | audit2why', why: '정책 쪽 설명을 봅니다. boolean 으로 풀리는 경우면 어떤 스위치인지 알려 줍니다.' });
  }

  if (r.permissive) notes.unshift('permissive=1: 실제로는 막지 않고 기록만 했습니다. 시스템이 Permissive 이거나 이 서비스만 permissive 로 두었을 때입니다. 다시 Enforcing 으로 돌리면 이 동작이 막힙니다.');
  if (!fixes.some((f) => /audit2why/.test(f.cmd)) && !d) fixes.push({ cmd: 'ausearch -m avc -ts recent | audit2why', why: '정책 쪽 설명도 함께 봅니다.' });

  const what = `${r.port ? `${r.port} 번 ${cls}` : objName ? where : cls} (표시 ${r.target})`;
  return { who, what, act: permText, cause, fixes, notes };
}

/** 전체 풀이: { groups: [{ rec, count, ex }], total, enforcing } */
export function analyzeAvc(text) {
  const recs = parseAvc(text);
  const groups = groupAvc(recs).map((g) => ({ ...g, ex: explainAvc(g.rec) }));
  return { groups, total: recs.length };
}

export const AVC_NEVER = [
  'setenforce 0 이나 /etc/selinux/config 에서 끄기: 서버 전체 보호가 사라지고, 다시 켤 때 전체 다시 표시가 필요할 수 있습니다.',
  'audit2allow -M 으로 만든 모듈을 읽지 않고 설치하기: 표시만 고치면 될 일을 정책 구멍으로 막게 됩니다. 마지막 수단으로만, 내용을 확인하고 씁니다.',
  'chcon 으로만 고치고 끝내기: restorecon 이나 전체 다시 표시 때 되돌아갑니다. 원인을 확인했으면 semanage fcontext 로 규칙을 남깁니다.',
];
