import { makeCert, makeKey, makeCsr, parsePem } from './tls.js';
// 장애 대응 실전 모드: incident start 로 연습 상황 하나를 안내 없이 받는다.
// - 고객 말투의 접수 내용만 보여 주고, incident hint 로 힌트를 하나씩 연다.
// - incident check 는 실제 상태(df, 원격 curl, chrony, 부하)를 보고 해결됐는지 판단한다.
// - 상황은 기존 연습 상황 명령(disk-demo, net-demo, ntp-demo, slow-demo, dns-demo)을 쓰거나, 셸 명령으로 직접 꾸민다(web, lock, fstab).

const SCENARIOS = {
  dns: {
    demo: 'dns-demo',
    title: '내부 서버 이름이 안 풀림',
    level: 3,
    ticket: [
      '[장애 접수] 인프라팀',
      '"폐쇄망에 새로 설치한 서버에서 사내 저장소 repo.corp.example 에 접속이 안 돼요. IP(192.0.2.20)로는 된대요."',
      '참고: 사내 DNS 서버 192.0.2.53, 영역 corp.example',
    ],
    hints: [
      'IP 로는 되고 이름으로 안 되면 이름 풀이 문제입니다: getent hosts repo.corp.example, cat /etc/resolv.conf (dig·host 는 bind-utils 패키지)',
      '지금 DNS 서버가 닿는지, 사내 DNS 에 직접 물으면 되는지 비교합니다: dig @192.0.2.53 repo.corp.example (없으면 nslookup repo.corp.example 192.0.2.53)',
      'resolv.conf 는 NetworkManager 가 다시 씁니다. 연결 설정을 바꿉니다: nmcli con mod ens18 ipv4.dns 192.0.2.53 ipv4.dns-search corp.example 그리고 nmcli con up ens18',
    ],
    drill: 'closed-network-dns',
    report: { cause: "서버 DNS 가 설치 때 넣은 외부 DNS(8.8.8.8)로 되어 있어 폐쇄망에서 이름 풀이가 되지 않음", prevent: "연결 설정(ipv4.dns)에 사내 DNS 를 넣고, 새 서버 설치 점검표에 DNS·검색 도메인 확인을 추가" },
  },
  disk: {
    demo: 'disk-demo',
    title: '주문 저장 실패',
    level: 2,
    ticket: [
      '[장애 접수] 주문 관리팀',
      '"주문 등록을 누르면 저장 실패가 떠요. 어제 누가 큰 로그 파일을 지웠다는데 그 뒤로도 그래요."',
      '대상 서버: 지금 접속한 서버 (order-api 서비스)',
    ],
    hints: [
      '저장이 안 되면 먼저 디스크 공간을 봅니다: df -h',
      'du 로 합친 크기와 df 사용량이 크게 다르면, 지웠지만 아직 프로그램이 열고 있는 파일을 의심합니다: lsof +L1 (없으면 dnf install -y lsof)',
      '그 파일을 연 서비스를 재시작하면 공간이 돌아옵니다: systemctl restart orderapi 그리고 df -h / 로 확인',
    ],
    drill: 'disk-full-deleted-file',
    report: { cause: "지운 로그 파일을 orderapi 가 계속 열고 있어 공간이 반환되지 않아 / 가 가득 참", prevent: "logrotate 설정으로 로그 크기 관리, 큰 로그는 지우지 말고 truncate 로 비우기, 디스크 사용률 경보(80%) 설정" },
  },
  net: {
    demo: 'net-demo',
    title: '다른 PC 에서 접속 불가',
    level: 1,
    ticket: [
      '[장애 접수] 영업팀 (client01 사용)',
      '"새로 올린 주문 웹(8080)이 제 PC 에서 안 열려요. 서버 담당자는 서버에서는 잘 된대요."',
      "고객 PC 에서 시험: ssh client01 'curl -m 3 http://192.0.2.50:8080'",
    ],
    hints: [
      '오류 문구를 봅니다. No route to host 는 방화벽, Connection refused 는 듣는 프로그램이 없다는 뜻인 경우가 많습니다',
      '서버에서 어느 주소로 듣는지 봅니다: ss -tlnp | grep 8080 (127.0.0.1 이면 서버 자신만 접속 가능)',
      '방화벽은 firewall-cmd --permanent --add-port=8080/tcp 뒤 --reload, 듣는 주소는 /etc/webapp/app.conf 를 고치고 systemctl restart webapp',
    ],
    drill: 'port-not-reachable',
    report: { cause: "방화벽에 8080 이 열려 있지 않았고, 앱이 127.0.0.1 에서만 듣도록 설정되어 있음", prevent: "서비스 오픈 점검에 방화벽(영구 설정)과 듣는 주소 확인을 넣고, 고객 위치에서 접속 시험 후 완료 처리" },
  },
  ntp: {
    demo: 'ntp-demo',
    title: '로그 시각이 맞지 않음',
    level: 2,
    ticket: [
      '[장애 접수] 보안 관제',
      '"이 서버 로그 시각이 다른 서버보다 몇 분 늦어서 사건 분석을 못 하겠어요. 폐쇄망이라 인터넷은 안 됩니다."',
      '참고: 내부 NTP 서버는 192.0.2.10',
    ],
    hints: [
      '시간 동기화 상태부터 봅니다: timedatectl, chronyc sources',
      '지금 설정이 어떤 서버를 보는지 확인합니다: grep -E "^(pool|server)" /etc/chrony.conf (폐쇄망에서는 외부 pool 에 닿지 않습니다)',
      '외부 pool 줄을 주석 처리하고 server 192.0.2.10 iburst 를 넣은 뒤 systemctl restart chronyd, chronyc tracking 으로 확인',
    ],
    drill: 'closed-network-chrony',
    report: { cause: "chrony 가 닿지 않는 외부 pool 만 보고 있어 시간 동기화가 되지 않음", prevent: "폐쇄망 서버는 설치 때 내부 NTP 로 설정, 정기 점검에 chronyc tracking 확인 추가" },
  },
  slow: {
    demo: 'slow-demo',
    title: '서버가 느림',
    level: 1,
    ticket: [
      '[장애 접수] 운영팀',
      '"20분쯤 전부터 이 서버에 붙은 화면이 전부 느려요. 배포한 것도 없는데요."',
      '대상 서버: 지금 접속한 서버',
    ],
    hints: [
      '부하의 종류부터 가립니다: nproc 와 uptime, 그리고 vmstat 1 5 에서 us·sy(CPU) 와 wa(디스크 대기)를 봅니다',
      'wa 가 높으면 디스크를 많이 쓰는 프로세스를 찾습니다: iostat -xz 1 3, pidstat -d 1 3, ps -ef',
      '범인을 찾았으면 누가 왜 돌렸는지 확인하고 멈춥니다: kill PID 그리고 vmstat 1 3 으로 확인',
    ],
    drill: 'slow-server-triage',
    report: { cause: "업무 시간에 큰 파일 압축 작업이 돌며 CPU·디스크를 점유", prevent: "무거운 작업은 한가한 시간에 nice·ionice 로 돌리도록 안내, 부하 경보 설정" },
  },
  web: {
    title: '웹 폴더 이동 뒤 403',
    level: 2,
    ticket: [
      '[장애 접수] 홈페이지 담당',
      '"디스크를 늘리면서 웹 문서를 /data/www 로 옮겼는데, 그 뒤로 사이트가 403 Forbidden 이에요. 권한은 755 로 맞췄어요."',
      '확인: curl -I localhost',
    ],
    hints: [
      '아파치 오류 로그의 마지막 줄을 봅니다: tail -n 3 /var/log/httpd/error_log (AH00035 는 파일 시스템 쪽 거부)',
      '일반 권한이 맞는데 거부되면 SELinux 표시를 봅니다: ls -ldZ /var/www/html /data/www, ausearch -m avc -ts recent',
      '규칙을 남기고 다시 표시합니다: semanage fcontext -a -t httpd_sys_content_t "/data/www(/.*)?" 그리고 restorecon -Rv /data/www',
    ],
    drill: 'selinux-web-403',
    report: { cause: "웹 문서를 /data/www 로 옮기면서 SELinux 표시(httpd_sys_content_t)를 맞추지 않음", prevent: "기본 경로가 아닌 곳을 쓸 때는 semanage fcontext 규칙을 남기고 restorecon, 작업 절차서에 SELinux 확인 추가" },
  },
  lock: {
    title: '계정으로 로그인 불가',
    level: 1,
    ticket: [
      '[장애 접수] 배포 담당',
      '"배포 계정 deploy 로 SSH 가 안 돼요. 비밀번호는 분명히 맞아요. 어제 누가 여러 번 틀렸고, 보안팀이 뭔가 잠갔다는 얘기도 들었어요."',
      '확인: journalctl -u sshd -n 5',
    ],
    hints: [
      '로그에 나온 잠금 원인을 봅니다. 실패 횟수 잠금은 faillock --user deploy 로 기록을 봅니다',
      '관리자가 계정 자체를 잠갔는지도 봅니다: passwd -S deploy (LK 면 잠김)',
      '누가 어디서 틀렸는지(RHOST) 기록해 두고 풉니다: faillock --user deploy --reset 그리고 passwd -u deploy (또는 usermod -U deploy)',
    ],
    drill: 'account-lock-policy',
    report: { cause: "로그인 연속 실패로 faillock 잠금이 걸렸고, 관리자 잠금(passwd -l)도 함께 걸려 있었음", prevent: "실패한 곳(192.0.2.77) 확인과 보안팀 공유, 배포 계정은 키 인증으로 전환 검토" },
  },
  fstab: {
    title: '재부팅 전 fstab 점검',
    level: 2,
    ticket: [
      '[작업 요청] 인프라팀',
      '"오늘 밤 정기 점검으로 재부팅합니다. 어제 협력사가 /etc/fstab 을 고쳤다는데, 이대로 재부팅해도 되는지 보고 문제가 있으면 고쳐 주세요."',
      '주의: fstab 이 틀리면 재부팅 때 응급 모드로 떨어져 원격 접속이 안 됩니다',
    ],
    hints: [
      '재부팅하지 않고 검사합니다: findmnt --verify (E 는 오류, W 는 경고)',
      '먼저 백업(cp -p /etc/fstab /etc/fstab.bak)하고 줄마다 봅니다. xsf 는 xfs 오타, 없는 UUID·장치는 blkid 로 실제 값을 확인합니다. 지금 없는 디스크라면 그 줄은 지우거나 주석 처리합니다',
      '고친 뒤 다시 findmnt --verify, 그리고 mount -a 가 오류 없이 끝나면 재부팅해도 됩니다',
    ],
    drill: 'fstab-check',
    report: { cause: "협력사 작업으로 fstab 에 파일 시스템 종류 오타(xsf)와 없는 장치 줄이 들어감", prevent: "fstab 수정 후 findmnt --verify 와 mount -a 확인을 작업 절차에 넣고, 수정 전 백업" },
  },
  conf: {
    title: '설정 바꾼 뒤 웹 서비스 안 뜸',
    level: 1,
    ticket: [
      '[장애 접수] 홈페이지 담당',
      '"도메인 이름을 넣으려고 설정 파일 하나만 고치고 httpd 를 재시작했는데, 그 뒤로 사이트가 아예 안 열려요."',
      '확인: curl -I localhost',
    ],
    hints: [
      '서비스가 왜 멈췄는지 봅니다: systemctl status httpd, journalctl -xeu httpd (몇 번째 줄인지 나옵니다)',
      '재시작 전에 설정 문법을 검사하는 명령이 있습니다: httpd -t (apachectl configtest). 파일과 줄 번호, 틀린 지시어 이름이 나옵니다',
      '그 줄의 오타만 고치고(vi 또는 sed) httpd -t 가 Syntax OK 인지 본 뒤 systemctl restart httpd',
    ],
    drill: 'httpd-config-typo',
    report: { cause: "site.conf 의 DocumentRoot 철자 오타로 httpd 가 시작되지 못함", prevent: "설정 변경 뒤 httpd -t 로 검사한 뒤 적용(httpd -t && systemctl reload httpd)" },
  },
  ssh: {
    title: 'SSH 포트 바꾼 뒤 접속 불가',
    level: 3,
    ticket: [
      '[장애 접수] 보안 점검 조치 담당',
      '"점검 결과대로 SSH 포트를 2222 로 바꾸고 재시작했는데, 그 뒤로 아무도 SSH 로 못 들어와요. 지금은 서버 콘솔(iLO)로 붙어 있습니다."',
      '요청: 포트는 2222 로 유지하고 접속되게 해 주세요',
    ],
    hints: [
      'sshd 가 떠 있는지, 왜 멈췄는지 봅니다: systemctl status sshd, journalctl -u sshd -n 5 (Cannot bind any address)',
      '설정 문법이 맞는데 포트에 붙지 못하면 SELinux 포트 표시를 봅니다: semanage port -l | grep ssh (22 만 ssh_port_t)',
      'semanage port -a -t ssh_port_t -p tcp 2222 → systemctl restart sshd → firewall-cmd --permanent --add-port=2222/tcp 와 --reload, ss -tlnp 로 확인',
    ],
    drill: 'ssh-port-change',
    report: { cause: "SSH 포트를 2222 로 바꾸면서 SELinux 포트 표시와 방화벽을 맞추지 않아 sshd 가 시작되지 못함", prevent: "포트 변경 절차: semanage port → 방화벽 영구 허용 → sshd -t → 재시작 → 새 창으로 접속 확인 → 22 닫기" },
  },
  cert: {
    title: '홈페이지에 인증서 경고가 뜸',
    level: 2,
    ticket: [
      '[장애 접수] 고객센터',
      '"오늘 아침부터 홈페이지(https://www.example.com)에 들어가면 \'연결이 비공개로 설정되어 있지 않습니다\' 경고가 뜬대요. 인증서 갱신 파일은 지난주에 받아서 서버 /root/renew 에 올려 뒀다고 합니다."',
      '대상 서버: 지금 접속한 서버 (httpd, /etc/hosts 에 www.example.com 이 이 서버로 잡혀 있음)',
    ],
    hints: [
      '오류 문구부터: curl -I https://www.example.com. 지금 쓰는 인증서 파일은 grep SSLCertificate /etc/httpd/conf.d/ssl.conf, 날짜는 openssl x509 -in 그파일 -noout -dates',
      '새 인증서도 확인합니다: openssl x509 -in /root/renew/www.example.com.crt -noout -subject -dates. 인증서와 키가 짝인지는 modulus 로 비교: openssl x509 -noout -modulus -in 인증서 | openssl md5, openssl rsa -noout -modulus -in 키 | openssl md5',
      '기존 파일을 .bak 으로 백업하고 새 인증서와 그 짝인 키를 ssl.conf 에 적힌 경로로 복사, 키는 chmod 600. httpd -t 로 확인한 뒤 systemctl restart httpd, 그리고 curl -I https://www.example.com',
    ],
    drill: 'ssl-cert-renew',
    report: { cause: 'www.example.com 인증서가 만료됨. 갱신 인증서는 받아 두었지만 적용하지 않았고, 새 인증서는 새 키로 만든 CSR 로 발급되어 키도 함께 바꿔야 함', prevent: '인증서 만료일을 모니터링(openssl x509 -checkend 2592000), 갱신 일정을 달력에 등록, 적용 절차에 modulus 짝 확인과 curl 확인 추가' },
  },
  perm: {
    title: 'root 로 한 번 돌린 뒤 서비스가 안 뜸',
    level: 2,
    ticket: [
      '[장애 접수] 개발팀',
      '"어젯밤 배포 담당자가 급해서 서버에서 shopapi 를 root 로 직접 한 번 실행해 보고 갔대요. 오늘 아침 서비스를 재시작했더니 안 올라옵니다. 코드는 안 바꿨어요."',
      '대상 서버: 지금 접속한 서버 (shopapi 서비스, 실행 계정 shop)',
    ],
    hints: [
      '왜 안 뜨는지 봅니다: systemctl status shopapi, journalctl -u shopapi -n 20 (Permission denied 가 어느 파일인지)',
      '그 파일과 폴더의 주인을 봅니다: ls -l /var/log/shopapi, ls -ld /var/lib/shopapi/cache. 서비스 계정은 grep User /etc/systemd/system/shopapi.service. sudo -u shop touch /var/log/shopapi/app.log 로 그 계정이 쓸 수 있는지 재현해 볼 수 있습니다',
      'root 로 실행하면서 root 소유로 생긴 파일을 돌려줍니다: chown -R shop:shop /var/log/shopapi /var/lib/shopapi, 그다음 systemctl restart shopapi',
    ],
    drill: 'systemd-unit-create',
    report: { cause: '배포 담당자가 shopapi 를 root 로 직접 실행하면서 로그 파일과 캐시 폴더가 root 소유로 만들어져, 서비스 계정(shop)이 쓰지 못해 시작 실패', prevent: '수동 시험은 sudo -u shop 으로 실행, 배포 절차에 파일 소유자 확인 추가, 777 같은 권한 완화 금지' },
  },
  cron: {
    title: '새벽 백업이 사흘째 안 생김',
    level: 2,
    ticket: [
      '[장애 접수] 운영팀',
      '"매일 새벽 2시 30분에 도는 백업 파일이 사흘째 안 생겼어요. 협력사가 자기 윈도 PC에서 백업 스크립트를 조금 고쳐서 다시 올렸다고 합니다."',
      '대상 서버: 지금 접속한 서버 (root 의 crontab, /opt/backup/backup.sh)',
    ],
    hints: [
      'cron 이 실행은 했는지부터 봅니다: crontab -l, grep backup /var/log/cron, 그리고 결과를 남기는 로그 cat /var/log/backup.log',
      '직접 실행해 봅니다: /opt/backup/backup.sh. "bad interpreter" 에 ^M 이 붙어 있으면 윈도 줄 끝(CRLF) 입니다. cat -A 나 file 로 확인',
      "sed -i 's/\\r$//' /opt/backup/backup.sh (또는 dnf install -y dos2unix 후 dos2unix 파일) 로 줄 끝을 고치고, 한 번 직접 돌려 /backup 에 파일이 생기는지 확인",
    ],
    drill: 'backup-script-cron',
    report: { cause: '윈도에서 고친 백업 스크립트가 CRLF 줄 끝으로 올라와 첫 줄이 /bin/bash^M 이 되어 cron 실행이 매번 실패함', prevent: '스크립트를 올린 뒤 file·cat -A 로 줄 끝 확인(배포 점검표), 편집기 줄 끝을 LF 로 설정, 백업 파일이 안 생기면 알림이 오도록 모니터링' },
  },
  oom: {
    title: '밤마다 배치가 죽어 있음',
    level: 2,
    ticket: [
      '[장애 접수] 정산팀',
      '"매일 새벽 도는 보고서 배치(reportd)가 아침에 보면 멈춰 있어요. 재시작하면 돌다가 다음 날 또 죽습니다. 지난주에 누가 서버 설정을 정리했다고 들었어요."',
      '대상 서버: 지금 접속한 서버 (reportd 서비스)',
    ],
    hints: [
      '왜 멈췄는지 봅니다: systemctl status reportd (Result 가 oom-kill 이면 메모리 부족으로 커널이 죽인 것)',
      '커널 로그와 메모리를 봅니다: journalctl -k 또는 dmesg | grep -i "out of memory", free -h (Swap 이 0), grep swap /etc/fstab',
      'fstab 의 swap 줄 주석을 풀고 swapon -a, free -h 로 확인한 뒤 systemctl restart reportd',
    ],
    drill: 'swap-file',
    report: { cause: "swap 이 꺼진 상태에서 배치(자바 힙 3G)가 메모리를 다 써서 커널 OOM killer 가 종료함", prevent: "swap 을 fstab 에 유지, 배치 메모리(힙) 크기 재검토, 메모리 사용률 경보 설정" },
  },
};
const FSTAB_BAD = ['UUID=0a1b2c3d-1111 /backup xsf defaults 0 0', '/dev/sdc1 /archive xfs defaults 0 0'];
const WEB_CONF = '/etc/httpd/conf.d/data.conf';
const SITE_CONF = '/etc/httpd/conf.d/site.conf';

export const INCIDENT_TITLES = Object.fromEntries(Object.entries(SCENARIOS).map(([k, v]) => [k, v.title]));
/** 안내 화면용 공개 정보 */
export const INCIDENT_LIST = Object.entries(SCENARIOS).map(([key, v]) => ({ key, title: v.title, level: v.level, ticket: v.ticket, hints: v.hints, drill: v.drill }));

export function installIncident({ S, C, R, E, isRoot, getNode: getParts, log, runLine, hooks = {}, dns, mkdirp, addUser = () => {}, delUser = () => {}, now = () => new Date().toString() }) {
  const getNode = (p) => getParts(p.split('/').filter(Boolean));
  const cur = () => S.incident || null;
  const fmt = (ms) => { const s = Math.max(0, Math.round(ms / 1000)); return `${Math.floor(s / 60)}분 ${s % 60}초`; };
  const plain = (l) => (typeof l === 'string' ? l : Array.isArray(l) ? l.map((x) => x.t).join('') : l?.t ?? '');
  const rootUse = () => {
    const r = C.df(['-h', '/']);
    const line = r.out.map(plain).find((l) => /\s\/$/.test(l));
    const m = line && line.match(/(\d+)%/);
    return m ? +m[1] : 100;
  };
  const sh = (...lines) => lines.forEach((l) => runLine(l));
  const fstabNode = () => getNode('/etc/fstab');
  // 셸 명령으로 꾸미는 상황: 만들기와 치우기
  const SETUP = {
    web: {
      up: () => {
        S.selinux = 'Enforcing';
        S.sel.fcontext = S.sel.fcontext.filter((f) => !f.spec.startsWith('/data/www'));
        sh('dnf install -y httpd', 'rm -rf /data/www', 'mkdir -p /data/www', 'echo "order notice page" > /data/www/index.html',
          `printf 'DocumentRoot "/data/www"\\n<Directory "/data/www">\\n    Require all granted\\n</Directory>\\n' > ${WEB_CONF}`, 'chmod -R 755 /data/www', 'systemctl enable --now httpd', 'systemctl restart httpd', 'curl -I localhost');
      },
      down: () => sh(`rm -f ${WEB_CONF}`, 'rm -rf /data/www', 'systemctl restart httpd'),
    },
    cert: {
      up: () => {
        sh('dnf install -y httpd mod_ssl', 'echo "example shop" > /var/www/html/index.html', `rm -f ${WEB_CONF}`, 'systemctl enable --now httpd');
        const day = 86400000; const t0 = Date.now() + (S.clockSkew || 0) * 1000;
        const f = (content, mode = '644') => ({ type: 'file', content, mode, owner: 'root', mtime: now() });
        const san = ['www.example.com', 'example.com'];
        const oldCrt = makeCert({ cn: 'www.example.com', san, nb: t0 - 366 * day, na: t0 - Math.round(0.4 * day), key: 'www-2026' });
        const newCrt = makeCert({ cn: 'www.example.com', san, nb: t0 - 6 * day, na: t0 + 359 * day, key: 'www-2027' });
        const certs = getParts(['etc', 'pki', 'tls', 'certs']) || mkdirp(['etc', 'pki', 'tls', 'certs']);
        const priv = getParts(['etc', 'pki', 'tls', 'private']) || mkdirp(['etc', 'pki', 'tls', 'private']);
        certs.children['www.example.com.crt'] = f(oldCrt);
        priv.children['www.example.com.key'] = f(makeKey('www-2026'), '600');
        mkdirp(['root', 'renew']).children = {
          'www.example.com.crt': f(newCrt),
          'www.example.com.key': f(makeKey('www-2027'), '600'),
          'www.example.com.csr': f(makeCsr({ cn: 'www.example.com', san, key: 'www-2027' })),
        };
        getParts(['etc', 'httpd', 'conf.d']).children['ssl.conf'] = f(['Listen 443 https', '', '<VirtualHost _default_:443>', '    ServerName www.example.com', '    SSLEngine on', '    SSLCertificateFile /etc/pki/tls/certs/www.example.com.crt', '    SSLCertificateKeyFile /etc/pki/tls/private/www.example.com.key', '</VirtualHost>', ''].join('\n'));
        const hosts = getNode('/etc/hosts'); S.incidentHosts = hosts.content; hosts.content = `${hosts.content.replace(/\n*$/, '')}\n127.0.0.1   www.example.com example.com\n`;
        sh('systemctl restart httpd');
      },
      down: () => {
        const conf = getNode('/etc/httpd/conf.d'); if (conf?.children['ssl.conf']) delete conf.children['ssl.conf'];
        ['/etc/pki/tls/certs', '/etc/pki/tls/private'].forEach((p) => { const d = getNode(p); Object.keys(d?.children || {}).filter((k) => k.startsWith('www.example.com')).forEach((k) => delete d.children[k]); });
        const root = getNode('/root'); if (root?.children.renew) delete root.children.renew;
        if (S.incidentHosts != null) { getNode('/etc/hosts').content = S.incidentHosts; delete S.incidentHosts; }
        sh('systemctl reset-failed', 'systemctl restart httpd');
      },
    },
    perm: {
      up: () => {
        const f = (content, mode, owner) => ({ type: 'file', content, mode, owner, mtime: now() });
        const d = (children, mode, owner) => ({ type: 'dir', children, mode, owner, mtime: now() });
        addUser({ name: 'shop', uid: 985, gid: 985, home: '/opt/shopapi', shell: '/sbin/nologin', groups: ['shop'] });
        mkdirp(['opt']).children.shopapi = d({ bin: d({ shopapi: f('#!/bin/bash\n# 쇼핑 API (연습용)\nexec java -jar /opt/shopapi/shopapi.jar', '755', 'root') }, '755', 'root'), 'shopapi.jar': f('(jar, 연습용)', '644', 'root') }, '755', 'root');
        mkdirp(['var', 'log']).children.shopapi = d({
          'app.log': f('2027-01-01 23:41:07 INFO  Started ShopApi in 4.2 seconds (run by root)', '644', 'root'),
          'app.log.1': f('2026-12-31 09:00:02 INFO  Started ShopApi in 4.0 seconds', '644', 'shop'),
        }, '755', 'shop');
        mkdirp(['var', 'lib']).children.shopapi = d({ cache: d({ 'index.bin': f('(캐시, 연습용)', '644', 'root') }, '755', 'root') }, '755', 'shop');
        const unit = ['[Unit]', 'Description=Shop API', 'After=network.target', '', '[Service]', 'User=shop', 'ExecStart=/opt/shopapi/bin/shopapi', 'Restart=on-failure', '', '[Install]', 'WantedBy=multi-user.target', ''].join('\n');
        mkdirp(['etc', 'systemd', 'system']).children['shopapi.service'] = f(unit, '644', 'root');
        S.services.shopapi = { active: false, enabled: true, custom: true, pkg: 'systemd', src: unit, desc: 'Shop API', exec: '/opt/shopapi/bin/shopapi', user: 'shop', failCode: '1/FAILURE', failed: true, writes: ['/var/log/shopapi/app.log', '/var/lib/shopapi/cache'] };
        log('shopapi[4122]', 'Exception in thread "main" java.io.FileNotFoundException: /var/log/shopapi/app.log (Permission denied)');
        log('systemd[1]', 'shopapi.service: Main process exited, code=exited, status=1/FAILURE');
        log('systemd[1]', "shopapi.service: Failed with result 'exit-code'.");
      },
      down: () => {
        delete S.services.shopapi;
        [['/opt', 'shopapi'], ['/var/log', 'shopapi'], ['/var/lib', 'shopapi'], ['/etc/systemd/system', 'shopapi.service']].forEach(([p, k]) => { const n = getNode(p); if (n?.children?.[k]) delete n.children[k]; });
        delUser('shop');
      },
    },
    cron: {
      up: () => {
        const CRON = '30 2 * * * /opt/backup/backup.sh >> /var/log/backup.log 2>&1';
        const f = (content, mode = '644') => ({ type: 'file', content, mode, owner: 'root', mtime: now() });
        mkdirp(['opt', 'backup']).children['backup.sh'] = f(['#!/bin/bash', '# 매일 백업 (연습용, 협력사 수정본)', 'mkdir -p /backup', 'touch /backup/db-$(date +%F).sql.gz', 'echo "backup done $(date +%F)"', ''].join('\r\n'), '755');
        if (!S.crontabs) S.crontabs = {};
        S.incidentCron = S.crontabs.root ?? null;
        S.crontabs.root = [S.crontabs.root, CRON].filter(Boolean).join('\n');
        const days = [3, 2, 1].map((d) => new Date(Date.now() - d * 86400000 + 9 * 3600000).toISOString().slice(5, 10));
        const mon = (md) => ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][+md.slice(0, 2) - 1] + ' ' + String(+md.slice(3)).padStart(2);
        const logDir = mkdirp(['var', 'log']);
        S.incidentCronLog = logDir.children.cron ? logDir.children.cron.content : null;
        logDir.children.cron = f([...(S.incidentCronLog ? [S.incidentCronLog] : []), ...days.flatMap((md, i) => [`${mon(md)} 02:01:01 rocky CROND[${40100 + i * 311}]: (root) CMD (run-parts /etc/cron.hourly)`, `${mon(md)} 02:30:01 rocky CROND[${40122 + i * 311}]: (root) CMD (/opt/backup/backup.sh >> /var/log/backup.log 2>&1)`])].join('\n'), '600');
        logDir.children['backup.log'] = f([...['2026-12-27', '2026-12-28', '2026-12-29'].map((d) => `backup done ${d}`), ...days.map(() => '/bin/sh: /opt/backup/backup.sh: /bin/bash^M: bad interpreter: No such file or directory')].join('\n'));
        mkdirp(['backup']).children = { 'db-2026-12-29.sql.gz': f('(압축된 백업, 연습용)') };
      },
      down: () => {
        if (S.crontabs) { if (S.incidentCron) S.crontabs.root = S.incidentCron; else delete S.crontabs.root; }
        delete S.incidentCron;
        const opt = getNode('/opt'); if (opt?.children.backup) delete opt.children.backup;
        const logDir = getNode('/var/log');
        if (logDir) { if (S.incidentCronLog) logDir.children.cron.content = S.incidentCronLog; else delete logDir.children.cron; delete logDir.children['backup.log']; }
        delete S.incidentCronLog;
        const root = getNode('/'); if (root?.children.backup) delete root.children.backup;
      },
    },
    oom: {
      up: () => {
        mkdirp(['opt', 'report', 'bin']).children.reportd = { type: 'file', content: '#!/bin/bash\n# 보고서 배치 (연습용)', mode: '755', owner: 'root', mtime: now() };
        S.services.reportd = { active: false, enabled: true, pkg: 'bash', desc: 'Nightly Report Batch', pid: 3821, user: 'root', exec: '/opt/report/bin/reportd --heap 3g', failCode: '9/KILL', failResult: 'oom-kill', failed: true };
        const n = getNode('/etc/fstab'); S.incidentFstab = n.content; n.content = n.content.replace(/^(\/dev\/mapper\/rl-swap\s)/m, '#$1');
        S.noPartSwap = true; S.swaps = [];
        log('kernel', 'java invoked oom-killer: gfp_mask=0x140cca(GFP_HIGHUSER_MOVABLE|__GFP_COMP), order=0, oom_score_adj=0');
        log('kernel', 'Free swap  = 0kB');
        log('kernel', 'Total swap = 0kB');
        log('kernel', 'Out of memory: Killed process 3821 (java) total-vm:6212744kB, anon-rss:3489120kB, file-rss:0kB, shmem-rss:0kB, UID:0 pgtables:7248kB oom_score_adj:0');
        log('systemd[1]', 'reportd.service: A process of this unit has been killed by the OOM killer.');
        log('systemd[1]', 'reportd.service: Main process exited, code=killed, status=9/KILL');
        log('systemd[1]', "reportd.service: Failed with result 'oom-kill'.");
      },
      down: () => {
        delete S.services.reportd;
        const opt = getNode('/opt'); if (opt?.children.report) delete opt.children.report;
        const n = getNode('/etc/fstab'); if (S.incidentFstab != null) n.content = S.incidentFstab; delete S.incidentFstab;
        S.noPartSwap = false;
      },
    },
    ssh: {
      up: () => {
        sh("sed -i 's/^#\\?Port .*/Port 2222/' /etc/ssh/sshd_config", 'semanage port -d -t ssh_port_t -p tcp 2222', 'firewall-cmd --remove-port=2222/tcp', 'firewall-cmd --permanent --remove-port=2222/tcp', 'systemctl restart sshd');
      },
      down: () => sh("sed -i 's/^Port .*/#Port 22/' /etc/ssh/sshd_config", 'semanage port -d -t ssh_port_t -p tcp 2222', 'firewall-cmd --remove-port=2222/tcp', 'firewall-cmd --permanent --remove-port=2222/tcp', 'systemctl reset-failed', 'systemctl restart sshd'),
    },
    conf: {
      up: () => {
        sh('dnf install -y httpd', 'echo "order notice page" > /var/www/html/index.html', `rm -f ${WEB_CONF}`, 'systemctl enable --now httpd',
          `printf '# 도메인 이름 추가 (어제 변경)\\nServerName www.example.com\\nServerAdmin webmaster@example.com\\nDocumentRooot "/var/www/html"\\n' > ${SITE_CONF}`, 'systemctl restart httpd');
      },
      down: () => sh(`rm -f ${SITE_CONF}`, 'systemctl reset-failed', 'systemctl restart httpd'),
    },
    lock: {
      up: () => {
        if (!S.users.some((u) => u.name === 'deploy')) { sh('useradd deploy'); S.incidentMadeUser = true; }
        S.fail.deploy = [0, 1, 2, 3, 4, 5].map((k) => [`2027-01-01 02:1${k}:0${k}`, '192.0.2.77']);
        S.locked.deploy = true;
        log('sshd[2210]', 'pam_faillock(sshd:auth): Consecutive login failures for user deploy account temporarily locked');
        log('sshd[2210]', 'Failed password for deploy from 192.0.2.77 port 51022 ssh2');
        log('sshd[2214]', 'User deploy not allowed because account is locked');
      },
      down: () => { delete S.fail.deploy; delete S.locked.deploy; if (S.incidentMadeUser) { sh('userdel -r deploy'); delete S.incidentMadeUser; } },
    },
    fstab: {
      up: () => { const n = fstabNode(); S.incidentFstab = n.content; n.content = `${n.content.replace(/\n*$/, '\n')}${FSTAB_BAD.join('\n')}\n`; },
      down: () => { const n = fstabNode(); if (S.incidentFstab != null) n.content = S.incidentFstab; delete S.incidentFstab; },
    },
  };
  const ACTIVE = { dns: () => !!S.dnsDemo, disk: () => !!S.diskDemo, net: () => !!S.netDemo, ntp: () => !!S.ntp?.demo, slow: () => !!S.perfDemo };
  // 켜져 있는 연습만 멈춘다 (ntp-demo stop 은 chrony.conf 를 기본값으로 되돌리므로)
  const stopDemo = (name) => {
    if (SETUP[name]) { if (S.incident?.name === name) { try { SETUP[name].down(); } catch { /* 이미 치움 */ } } return; }
    if (!ACTIVE[name]()) return;
    try { C[SCENARIOS[name].demo](['stop']); } catch { /* 이미 멈춤 */ }
  };

  /** 해결 여부와 덧붙일 말 */
  const EXAM_N = 3;
  const stamp = () => { const d = new Date(Date.now() + 9 * 3600 * 1000); return d.toISOString().slice(0, 16).replace('T', ' '); };
  // 확인만 하는 명령 (보고서에서 '확인' 과 '조치' 를 나눈다)
  const LOOK = /^(sudo\s+)?(cat|ls|ll|grep|egrep|df|du|free|ss|netstat|ip|journalctl|dmesg|dig|host|nslookup|getent|ping|curl|tail|head|less|more|wc|top|uptime|ps|pidstat|vmstat|iostat|id|lsof|lsblk|blkid|timedatectl|chronyc|ausearch|sealert|stat|which|type|history|clear|pwd|cd|echo \$|awk|sort|uniq|find|tree)(\s|$)|^(sudo\s+)?(systemctl\s+(status|is-active|is-enabled|--failed|list-units|cat)|firewall-cmd\s+(--list|--state|--get|--query)|nmcli\s+(con(nection)?\s+show|dev(ice)?(\s+status)?\s*$|-g)|semanage\s+\S+\s+-l|httpd\s+-t|apachectl\s+(configtest|-t)|sshd\s+-[tT]|visudo\s+-c|findmnt|swapon\s+(--show|-s)\s*$|passwd\s+-S|faillock\s+--user\s+\S+\s*$|incident)/;
  const report = (i) => {
    const sc = SCENARIOS[i.name];
    const cmds = (i.cmds || S.history.slice(i.hist0)).flatMap((l) => l.split(/\s*(?:;|&&)\s*/)).map((l) => l.trim())
      .filter((l) => l && !/^(sudo\s+)?(incident|clear|history)(\s|$)|^sudo\s+-i$|^exit$/.test(l));
    const uniq = (xs) => [...new Set(xs)];
    const looked = uniq(cmds.filter((c) => LOOK.test(c))).slice(0, 8);
    const did = uniq(cmds.filter((c) => !LOOK.test(c))).slice(0, 10);
    const quote = (sc.ticket.find((l) => l.startsWith('"')) || sc.ticket[1] || '').replace(/^"|"$/g, '');
    return [
      '========== 장애 처리 보고서 ==========',
      `제목      : ${sc.title}`,
      `대상      : ${S.hostname}`,
      `접수 시각 : ${i.at0}`,
      `조치 완료 : ${i.at1 || stamp()} (걸린 시간 ${fmt(i.took ?? Date.now() - i.start)}, 힌트 ${i.hints}개)`,
      '',
      '1. 증상', `   ${quote}`,
      '2. 원인', `   ${sc.report.cause}`,
      '3. 확인한 내용', ...(looked.length ? looked.map((c) => `   - ${c}`) : ['   (기록 없음)']),
      '4. 조치 내용', ...(did.length ? did.map((c) => `   - ${c}`) : ['   (기록 없음)']),
      '5. 재발 방지', `   ${sc.report.prevent}`,
      '======================================',
      { t: '(파일로 남기려면 incident report > /root/report.txt · 실제 보고서에는 영향 범위와 연락한 사람도 적습니다)', c: 'dim' },
    ];
  };
  // 상황 하나 준비하기 (다른 상황은 치운다). 실패하면 오류 결과
  const begin = (name) => {
    Object.keys(SCENARIOS).forEach((k) => stopDemo(k));
    if (SETUP[name]) SETUP[name].up();
    else { const r = C[SCENARIOS[name].demo](['start']); if (r.code) return r; }
    S.incident = { name, start: Date.now(), hints: 0, done: false, hist0: S.history.length, at0: stamp() };
    return null;
  };
  const judge = (name) => {
    if (name === 'dns') {
      const q = dns.query('repo.corp.example');
      if (!q.ip) {
        const h = dns.lookup('repo.corp.example');
        return { ok: false, why: h.hosts ? '/etc/hosts 에 적어 이 이름 하나만 맞췄어요. 다른 내부 이름(ntp, db01 등)은 여전히 안 풀립니다. DNS 서버 설정을 고치세요.' : `DNS 로 아직 안 풀려요 (${q.error === 'TIMEOUT' ? '지금 DNS 서버에 닿지 않음' : '찾을 수 없음'}).` };
      }
      const con = (S.net?.cons || []).find((c) => c.active && !c.controller && c.type === 'ethernet');
      if (!con || !(con.dns || '').split(',').includes('192.0.2.53')) return { ok: false, why: '지금은 풀리지만 /etc/resolv.conf 만 고쳤어요. nmcli con up 이나 재부팅 때 NetworkManager 가 연결 설정(ipv4.dns)으로 다시 써서 되돌아갑니다.' };
      const notes = [];
      if (q.skipped > 0) notes.push('닿지 않는 외부 DNS 가 앞에 남아 있어 이름을 풀 때마다 몇 초씩 기다립니다. 폐쇄망에서는 빼세요.');
      if (!(con.search || '').split(',').includes('corp.example')) notes.push('ipv4.dns-search corp.example 을 넣으면 repo 처럼 짧은 이름도 풀립니다.');
      return { ok: true, note: notes.join(' ') || '연결 설정에 넣어서 재부팅해도 유지되고, 짧은 이름도 풀립니다.' };
    }
    if (name === 'disk') {
      const use = rootUse(); const svc = S.services.orderapi;
      if (use >= 90) return { ok: false, why: `아직 / 사용량이 ${use}% 입니다.` };
      if (!svc || !svc.active) return { ok: false, why: '공간은 돌아왔지만 orderapi 서비스가 멈춰 있어요. 주문이 다시 저장되려면 서비스가 떠 있어야 합니다.' };
      const rot = getNode('/etc/logrotate.d/orderapi');
      return { ok: true, note: rot ? '재발 방지용 logrotate 설정까지 만들었어요.' : '다음에 또 차지 않게 /etc/logrotate.d/orderapi 를 만들어 두면 좋아요 (로그 돌리기).' };
    }
    if (name === 'net') {
      const r = C.ssh(['client01', 'curl -m 3 http://192.0.2.50:8080']);
      if (r.code) return { ok: false, why: `고객 PC 에서 아직 안 됩니다: ${plain(r.err[0] || r.out[0] || '')}` };
      const perm = (S.fw.pPorts || []).includes('8080/tcp');
      return { ok: true, note: perm ? '방화벽을 저장(--permanent)까지 해서 재부팅해도 유지됩니다.' : '주의: 방화벽을 지금만 열었어요. 재부팅하면 다시 막힙니다 (--permanent 로 저장하고 --reload).' };
    }
    if (name === 'ntp') {
      const ok = S.services.chronyd?.active && S.ntp?.synced && !S.clockSkew;
      if (!ok) return { ok: false, why: S.services.chronyd?.active ? '아직 시간 서버와 맞지 않았어요 (chronyc sources 에 ^* 가 없거나 시계 차이가 남아 있음).' : 'chronyd 가 멈춰 있어요.' };
      const conf = getNode('/etc/chrony.conf')?.content || '';
      return { ok: true, note: /^pool\s/m.test(conf) ? '닿지 않는 외부 pool 줄은 주석 처리해 두면 로그가 깨끗해요.' : '설정 파일에 내부 서버만 남겨 두었어요.' };
    }
    if (name === 'web') {
      if (S.selinux !== 'Enforcing') return { ok: false, why: `SELinux 가 ${S.selinux} 입니다. 끄거나 Permissive 로 두는 것은 해결로 치지 않아요 (setenforce 1 로 되돌리고 원인을 고치세요).` };
      const first = plain(runLine('curl -I localhost').lines[0] || '');
      if (!/ 200 /.test(first)) return { ok: false, why: `아직 ${first || '응답 없음'} 입니다.` };
      const rule = S.sel.fcontext.some((f) => f.spec.startsWith('/data/www') && f.type === 'httpd_sys_content_t');
      return { ok: true, note: rule ? 'semanage fcontext 로 규칙까지 남겨서 restorecon 이나 전체 재라벨 뒤에도 유지됩니다.' : '주의: 규칙 없이 chcon 으로만 바꿨다면 restorecon 이나 전체 재라벨 때 되돌아갑니다. semanage fcontext 로 규칙을 남기세요.' };
    }
    if (name === 'cert') {
      const conf = getNode('/etc/httpd/conf.d/ssl.conf');
      if (!conf) return { ok: false, why: 'ssl.conf 가 없어졌어요. https 를 끄는 건 해결이 아닙니다.' };
      const val = (k) => ((conf.content.match(new RegExp(`^\\s*${k}\\s+(\\S+)`, 'm')) || [])[1] || '').replace(/"/g, '');
      if (!/^\s*SSLEngine\s+on/mi.test(conf.content)) return { ok: false, why: 'SSLEngine on 이 빠졌어요.' };
      const cn = getNode(val('SSLCertificateFile')); const kn = getNode(val('SSLCertificateKeyFile'));
      const crt = cn && parsePem(cn.content).find((x) => x.t === 'crt'); const key = kn && parsePem(kn.content).find((x) => x.t === 'key');
      const t0 = Date.now() + (S.clockSkew || 0) * 1000;
      if (!crt) return { ok: false, why: 'ssl.conf 에 적힌 인증서 파일을 읽을 수 없어요.' };
      if (crt.na < t0) return { ok: false, why: '서버에 걸린 인증서가 아직 만료된 인증서예요. /root/renew 의 새 인증서를 확인하세요.' };
      if (crt.issuer === `CN = ${crt.cn}`) return { ok: false, why: '자체 서명 인증서로 바꿨어요. 브라우저 경고는 그대로 납니다. 받은 갱신 인증서를 쓰세요.' };
      if (!key || key.key !== crt.key) return { ok: false, why: '인증서와 키가 짝이 아니에요 (modulus 비교). 새 인증서는 새 키로 만든 CSR 로 나왔습니다.' };
      if (+String(kn.mode).slice(-2) !== 0) return { ok: false, why: `키 파일(${val('SSLCertificateKeyFile')})을 다른 사람도 읽을 수 있어요. chmod 600 으로 막으세요.` };
      if (!S.services.httpd?.active) return { ok: false, why: 'httpd 가 꺼져 있어요.' };
      if (!S.tlsLive || S.tlsLive.serial !== crt.serial) return { ok: false, why: '파일은 바꿨지만 httpd 가 아직 옛 인증서를 내보내요. systemctl restart(또는 reload) httpd 를 하세요.' };
      return { ok: true, note: '다음에는 만료 전에 알 수 있게: openssl x509 -checkend 2592000 -noout -in 인증서 (30일 안에 만료면 "will expire", 종료 코드 1). 이걸 cron 이나 모니터링에 걸어 두세요. 그리고 인증서만 바꾸고 키를 안 바꾸면 httpd 가 AH02565 로 아예 안 뜬다는 것도 기억해 두세요.' };
    }
    if (name === 'perm') {
      const s = S.services.shopapi;
      if (!s) return { ok: false, why: 'shopapi 서비스가 사라졌어요.' };
      if (s.user !== 'shop') return { ok: false, why: 'shopapi 를 root 로 돌리게 바꾸면 뜨긴 하지만, 앱에 구멍이 생기면 서버 전체가 넘어갑니다. User=shop 으로 두고 파일 주인을 고치세요.' };
      const loose = ['/var/log/shopapi', '/var/log/shopapi/app.log', '/var/lib/shopapi/cache'].find((p) => { const n = getNode(p); return n && +String(n.mode).slice(-1) & 2; });
      if (loose) return { ok: false, why: `${loose} 를 누구나 쓸 수 있게(777/666) 열었어요. 증상은 사라지지만 보안 점검에서 지적됩니다. 권한은 되돌리고 주인을 shop 으로 바꾸세요.` };
      if (!s.active) return { ok: false, why: 'shopapi 가 아직 안 떠 있어요. 고친 뒤 systemctl restart shopapi' };
      return { ok: true, note: '서비스 계정으로 도는 앱을 시험할 때는 sudo -u shop /opt/shopapi/bin/shopapi 처럼 같은 계정으로 실행하세요. root 로 한 번 돌리면 그때 생긴 로그·캐시·PID 파일이 root 소유로 남아 다음 정상 기동을 막습니다.' };
    }
    if (name === 'cron') {
      if (!/^\S+(\s+\S+){4}\s+\/opt\/backup\/backup\.sh/m.test(S.crontabs?.root || '')) return { ok: false, why: 'root 의 crontab 에서 백업 줄이 사라졌어요. 스크립트를 고쳐야지 일정을 지우면 안 됩니다.' };
      const sc = getNode('/opt/backup/backup.sh');
      if (!sc) return { ok: false, why: '/opt/backup/backup.sh 가 없어요.' };
      if (sc.content.includes('\r')) return { ok: false, why: '스크립트에 아직 윈도 줄 끝(\\r, cat -A 에서 ^M)이 남아 있어요.' };
      if (!/^[1357]$/.test(sc.mode.slice(-3, -2))) return { ok: false, why: '스크립트에 실행 권한이 없어요. cron 이 직접 실행하므로 chmod +x 가 필요합니다.' };
      if (!sc.content.startsWith('#!/bin/bash')) return { ok: false, why: '스크립트 첫 줄(#!/bin/bash)이 바뀌었어요.' };
      const today = new Date(Date.now() + (S.clockSkew || 0) * 1000 + 9 * 3600000).toISOString().slice(0, 10);
      if (!getNode(`/backup/db-${today}.sql.gz`)) return { ok: false, why: '고친 스크립트를 한 번 직접 돌려 오늘 날짜 백업(/backup/db-오늘.sql.gz)이 생기는지 확인하세요. 새벽까지 기다리지 않고 확인하는 게 실무 습관입니다.' };
      return { ok: true, note: 'cron 이 결과를 /var/log/backup.log 로 남겨 둔 덕에 원인을 바로 찾았습니다. 스크립트에 >> 로그 2>&1 을 붙여 두는 습관, 그리고 윈도에서 고친 파일은 올린 뒤 file 로 줄 끝을 확인하는 습관을 들이세요.' };
    }
    if (name === 'oom') {
      const swapOn = !S.noPartSwap || (S.swaps || []).length > 0;
      if (!swapOn) return { ok: false, why: '아직 swap 이 없어요 (free -h 의 Swap 이 0).' };
      const fst = (getNode('/etc/fstab')?.content || '').split('\n').filter((l) => /^[^#\s]\S*\s+\S+\s+swap\s/.test(l)).map((l) => l.split(/\s+/)[0]);
      const persists = (!S.noPartSwap && fst.includes('/dev/mapper/rl-swap')) || (S.swaps || []).some((s) => fst.includes(s.path));
      if (!persists) return { ok: false, why: 'swap 을 지금만 켰어요. /etc/fstab 에 없으면 재부팅 뒤 다시 사라집니다.' };
      if (!S.services.reportd?.active) return { ok: false, why: 'swap 은 돌아왔지만 reportd 가 아직 멈춰 있어요.' };
      return { ok: true, note: 'swap 은 버티는 시간을 벌어 줄 뿐입니다. 배치가 실제로 얼마나 쓰는지(--heap 3g 같은 자바 힙 설정) 보고, 필요하면 메모리를 늘리거나 힙을 줄이세요. 누가 왜 swap 을 껐는지도 확인해 두세요.' };
    }
    if (name === 'ssh') {
      const cfg = getNode('/etc/ssh/sshd_config')?.content || '';
      if (!/^Port\s+2222\s*$/m.test(cfg)) return { ok: false, why: '요청은 포트 2222 유지입니다. 설정을 22 로 되돌리면 점검 조치가 취소됩니다.' };
      if (S.selinux !== 'Enforcing') return { ok: false, why: `SELinux 가 ${S.selinux} 입니다. 끄는 것은 해결로 치지 않아요 (setenforce 1 로 되돌리고 포트 표시를 추가하세요).` };
      if (!S.services.sshd?.active) return { ok: false, why: 'sshd 가 아직 멈춰 있어요.' };
      if (!/:2222\s/.test(runLine('ss -tlnp').lines.map(plain).join('\n'))) return { ok: false, why: 'sshd 가 2222 에서 듣고 있지 않아요.' };
      if (!S.fw.ports.includes('2222/tcp')) return { ok: false, why: '방화벽이 지금 2222 를 막고 있어요 (firewall-cmd --list-ports).' };
      if (!S.fw.pPorts.includes('2222/tcp')) return { ok: false, why: '방화벽을 지금만 열었어요. 재부팅하면 다시 막힙니다 (--permanent 로 저장).' };
      const still22 = (S.fw.pServices || []).includes('ssh');
      return { ok: true, note: still22 ? '새 포트로 접속이 되는 것을 확인했으면 firewall-cmd --permanent --remove-service=ssh 로 22 도 닫아 마무리합니다. 포트를 바꿀 때는 기존 세션을 닫지 말고, 새 창으로 2222 접속부터 확인하세요.' : '22 까지 정리했어요. 다음에는 포트를 바꾸기 전에 SELinux 표시와 방화벽을 먼저 열고 재시작하세요.' };
    }
    if (name === 'conf') {
      const site = getNode(SITE_CONF)?.content;
      if (site == null || !/^\s*ServerName\s+www\.example\.com/m.test(site)) return { ok: false, why: '설정 파일(또는 ServerName 줄)을 지우면 바꾸려던 설정도 사라져요. 틀린 줄만 고치세요.' };
      const first = plain(runLine('curl -I localhost').lines[0] || '');
      if (!/ 200 /.test(first)) return { ok: false, why: `아직 ${first || '응답 없음'} 입니다.` };
      return { ok: true, note: '다음에는 설정을 고친 뒤 재시작하기 전에 httpd -t 부터 돌리세요. 문법이 틀리면 서비스를 멈추지 않고 미리 알 수 있습니다.' };
    }
    if (name === 'lock') {
      if ((S.fail.deploy || []).length) return { ok: false, why: '아직 로그인 실패 기록(faillock) 때문에 잠겨 있어요.' };
      if (S.locked.deploy) return { ok: false, why: '실패 기록은 지웠지만 계정 자체가 잠겨 있어요 (passwd -S deploy 가 LK).' };
      return { ok: true, note: '실무에서는 풀기 전에 실패한 곳(192.0.2.77)이 정상 사용자인지 확인하고, 모르는 곳이면 보안팀에 알립니다.' };
    }
    if (name === 'fstab') {
      const v = runLine('findmnt --verify'); const m = runLine('mount -a');
      const cur = fstabNode()?.content || '';
      const lost = (S.incidentFstab || '').split('\n').filter((l) => /^\S/.test(l) && !l.startsWith('#')).filter((l) => !cur.split('\n').includes(l));
      if (lost.length) return { ok: false, why: `원래 있던 줄까지 지워졌어요: ${lost[0]}` };
      if (v.lines.some((l) => /\[E\]/.test(plain(l)))) return { ok: false, why: 'findmnt --verify 에 아직 오류(E)가 있어요.' };
      if (m.lines.some((l) => /mount:/.test(plain(l)))) return { ok: false, why: 'mount -a 가 아직 오류를 냅니다.' };
      const bak = Object.keys(getNode('/etc')?.children || {}).some((k) => /^fstab[.-]/.test(k));
      return { ok: true, note: bak ? '고치기 전에 백업을 남겼어요. 좋은 습관입니다.' : '다음에는 고치기 전에 cp -p /etc/fstab /etc/fstab.bak 으로 백업을 남기세요.' };
    }
    if (name === 'slow') {
      if (S.perfDemo) return { ok: false, why: '아직 디스크를 막는 작업이 돌고 있어요 (vmstat 의 wa 가 높음).' };
      return { ok: true, note: '실무에서는 멈추기 전에 누가 왜 돌렸는지 확인하고 알립니다. 꼭 필요한 작업이면 ionice -c3 로 낮춰 한가한 시간에 다시 돌리게 합니다.' };
    }
    return { ok: false, why: '' };
  };

  const show = (i) => [
    { t: `■ ${SCENARIOS[i.name].title}`, c: 'ok' },
    ...SCENARIOS[i.name].ticket,
    { t: `지난 시간 ${fmt(Date.now() - i.start)} · 힌트 ${i.hints}/3`, c: 'dim' },
  ];

  C.incident = (a) => {
    const sub = a[0] || 'status';
    const i = cur();
    if (sub === 'list') {
      const rec = (hooks.records && hooks.records()) || {};
      return R(Object.entries(SCENARIOS).map(([k, v]) => { const r = rec[k]; return `${k.padEnd(5)} ${'★'.repeat(v.level)}${'☆'.repeat(3 - v.level)} ${v.title}${r ? `  ✓ ${r.n}번, 최고 ${fmt(r.ms)}·힌트 ${r.hints}` : ''}`; }));
    }
    if (sub === 'exam') {
      if (!isRoot()) return E('incident: root 로 실행하세요 (sudo -i)');
      if (i && !i.done) return E(`이미 받은 장애가 있어요: ${SCENARIOS[i.name].title}. 포기하려면 incident giveup`);
      const list = Object.keys(SCENARIOS).sort(() => Math.random() - 0.5).slice(0, EXAM_N);
      const r = begin(list[0]); if (r) return r;
      S.exam = { list, idx: 0, start: Date.now(), hints: 0 };
      return R([
        { t: `장애 대응 모의고사: 장애 ${EXAM_N}개를 이어서 풉니다. 하나를 해결하면 다음 장애가 바로 나오고, 전체 시간과 힌트 수를 기록합니다.`, c: 'dim' },
        '', `[1/${EXAM_N}]`, ...show(S.incident), '',
        { t: '고쳤다고 생각하면 incident check · 막히면 incident hint · 그만하려면 incident giveup', c: 'dim' },
      ]);
    }
    if (sub === 'start') {
      if (!isRoot()) return E('incident: root 로 실행하세요 (sudo -i)');
      if (i && !i.done) return E(`이미 받은 장애가 있어요: ${SCENARIOS[i.name].title}. 포기하려면 incident giveup`);
      const keys = Object.keys(SCENARIOS);
      // 이름 없이 받으면 아직 안 푼 상황부터, 다 풀었으면 바로 전 상황은 빼고 고른다
      const rec = (hooks.records && hooks.records()) || {};
      const fresh = keys.filter((k) => !rec[k]);
      const pool = fresh.length ? fresh : keys.filter((k) => k !== i?.name);
      const name = a[1] ? a[1] : pool[Math.floor(Math.random() * pool.length)];
      if (!SCENARIOS[name]) return E(`incident: 모르는 상황 '${name}'. incident list 로 보세요`);
      S.exam = null;
      const r = begin(name); if (r) return r;
      return R([
        { t: '장애 대응 실전 모드입니다. 단계 안내 없이 원인을 찾아 고쳐 보세요.', c: 'dim' },
        '',
        ...show(S.incident),
        '',
        { t: '고쳤다고 생각하면 incident check · 막히면 incident hint · 그만하려면 incident giveup', c: 'dim' },
      ]);
    }
    if (!i) return R([{ t: '받은 장애가 없어요. sudo -i 뒤 incident start 로 시작하세요 (incident list: 상황 목록)', c: 'dim' }]);
    if (sub === 'status') return R((S.exam ? [`모의고사 ${S.exam.idx + 1}/${EXAM_N} · 전체 ${fmt(Date.now() - S.exam.start)}`] : []).concat(show(i)).concat(i.done ? [{ t: '이미 해결한 장애입니다. 새로 받으려면 incident start', c: 'dim' }] : []));
    if (sub === 'report') {
      if (!i.done) return E('아직 해결하지 않은 장애예요. 해결한 뒤 incident check 가 통과하면 보고서를 만들 수 있어요.');
      return R(report(i));
    }
    if (sub === 'hint') {
      if (i.done) return R([{ t: '이미 해결했어요.', c: 'dim' }]);
      const hs = SCENARIOS[i.name].hints;
      if (i.hints >= hs.length) return R([{ t: `힌트를 모두 봤어요. 그래도 막히면 incident giveup 으로 풀이를 보거나 /drill/${SCENARIOS[i.name].drill} 연습을 따라 해 보세요.`, c: 'dim' }]);
      i.hints += 1;
      return R([`힌트 ${i.hints}/${hs.length}: ${hs[i.hints - 1]}`]);
    }
    if (sub === 'check') {
      if (i.done) return R([{ t: '이미 해결한 장애입니다. 새로 받으려면 incident start', c: 'dim' }]);
      const j = judge(i.name);
      if (!j.ok) return E(`아직 해결되지 않았어요. ${j.why}`);
      i.done = true; i.took = Date.now() - i.start; i.cmds = S.history.slice(Math.min(i.hist0, S.history.length)); i.at1 = stamp();
      let best = false;
      try { best = !!(hooks.onSolved && hooks.onSolved({ name: i.name, ms: i.took, hints: i.hints })); } catch { /* 기록 실패는 무시 */ }
      const ex = S.exam;
      if (ex && ex.list[ex.idx] === i.name) {
        ex.hints += i.hints; ex.idx += 1;
        const head = [{ t: `해결했습니다 (${ex.idx}/${EXAM_N}): ${SCENARIOS[i.name].title}`, c: 'ok' }, `걸린 시간 ${fmt(i.took)} · 힌트 ${i.hints}개`, j.note];
        if (ex.idx < EXAM_N) {
          stopDemo(i.name);
          const r = begin(ex.list[ex.idx]); if (r) { S.exam = null; return R([...head, '다음 장애를 준비하지 못해 모의고사를 끝냈어요.']); }
          return R([...head, '', `[${ex.idx + 1}/${EXAM_N}] 다음 장애`, ...show(S.incident)]);
        }
        const total = Date.now() - ex.start; S.exam = null;
        let bestEx = false;
        try { bestEx = !!(hooks.onSolved && hooks.onSolved({ name: 'exam', ms: total, hints: ex.hints })); } catch { /* 무시 */ }
        return R([...head, '', { t: `모의고사 끝: ${EXAM_N}개 모두 해결, 전체 ${fmt(total)} · 힌트 ${ex.hints}개${bestEx ? '  (최고 기록)' : ''}`, c: 'ok' }, { t: '다시 도전: incident exam · 연습 상황 치우기: incident giveup', c: 'dim' }]);
      }
      return R([
        { t: `해결했습니다: ${SCENARIOS[i.name].title}`, c: 'ok' },
        `걸린 시간 ${fmt(i.took)} · 힌트 ${i.hints}개${best ? '  (최고 기록)' : ''}`,
        j.note,
        { t: `보고서로 정리하려면 incident report · 단계별 연습 /drill/${SCENARIOS[i.name].drill} · 다른 장애는 incident start`, c: 'dim' },
      ]);
    }
    if (sub === 'giveup' || sub === 'stop') {
      const name = i.name; const was = i.done;
      stopDemo(name); S.incident = null;
      if (S.exam) { const n = S.exam.idx; S.exam = null; if (!was) return R([`모의고사를 그만뒀어요 (${n}/${EXAM_N} 해결). 이번 장애 풀이: ${SCENARIOS[name].title}`, ...SCENARIOS[name].hints.map((h, k) => `  ${k + 1}. ${h}`)]); }
      if (was) return R([{ t: '연습 상황을 치웠어요.', c: 'dim' }]);
      return R([
        `풀이: ${SCENARIOS[name].title}`,
        ...SCENARIOS[name].hints.map((h, k) => `  ${k + 1}. ${h}`),
        { t: `단계별 연습: /drill/${SCENARIOS[name].drill} (연습 상황은 치웠어요)`, c: 'dim' },
      ]);
    }
    return E('사용법: incident start [dns|disk|net|ntp|slow|web|lock|fstab|conf|ssh|cert|perm|cron|oom] | exam | status | hint | check | report | giveup | list  (체험 셸에만 있는 연습용 명령)');
  };
}
