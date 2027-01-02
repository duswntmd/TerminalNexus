// 장애 대응 실전 상황의 정보(제목·접수·힌트·보고서). 셸 동작은 incident.js.
// 화면(연습 목록, 홈, 내 학습, /incident)은 이 파일만 불러 셸 코드를 싣지 않는다.
export const SCENARIOS = {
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
  umask: {
    title: '새로 배포한 파일만 403',
    level: 2,
    ticket: [
      '[장애 접수] 마케팅팀',
      '"어제 올린 새 배너 이미지와 이벤트 페이지만 403 Forbidden 이 떠요. 예전 페이지는 다 잘 나옵니다. 배포는 늘 하던 대로 deploy 계정으로 했어요."',
      '대상 서버: 지금 접속한 서버 (nginx, 웹 폴더 /usr/share/nginx/html/shop)',
    ],
    hints: [
      '403 의 이유는 nginx error.log 에 있습니다: tail /var/log/nginx/error.log (13: Permission denied). 새 파일과 옛 파일의 권한을 비교합니다: ls -l /usr/share/nginx/html/shop/img, ls -ld /usr/share/nginx/html/shop/event',
      '새 파일만 640·750 이면 만든 계정의 umask 가 바뀐 것입니다. 로그인 때 읽는 파일을 봅니다: grep -r umask /etc/profile.d /etc/profile /etc/bashrc ~deploy/.bashrc. 보안 조치로 umask 027 이 들어갔습니다',
      '지금 파일은 chmod 로(폴더 755, 파일 644 또는 find ... -exec chmod) 고치고, 다음 배포 때 또 나지 않게 합니다. 전체 umask 027 은 두고 deploy 계정만 ~deploy/.bashrc 에 umask 022, 또는 웹 폴더 그룹을 nginx 로 바꾸고 setgid(chmod g+s)',
    ],
    drill: 'selinux-web-403',
    report: { cause: '보안 조치로 /etc/profile.d 에 umask 027 이 들어가 deploy 계정이 새로 만든 파일이 640·폴더가 750 이 되었고, 그룹도 기타도 아닌 nginx 작업 프로세스가 읽지 못해 403', prevent: '전체 umask 027 은 유지하고 deploy 계정만 umask 022(또는 웹 폴더를 nginx 그룹 + setgid). 배포 스크립트 끝에 권한 정리(find -type d -exec chmod 755, -type f -exec chmod 644)와 curl -I 확인 추가' },
  },
  expire: {
    title: '보안 점검 뒤 야간 배치가 안 돎',
    level: 1,
    ticket: [
      '[장애 접수] 정산팀',
      '"지난달 보안 점검 조치(비밀번호 90일 변경) 이후로 매일 새벽 도는 정산 리포트가 어제부터 안 만들어져요. 스크립트는 아무도 안 건드렸습니다."',
      '대상 서버: 지금 접속한 서버 (batch 계정의 crontab)',
    ],
    hints: [
      'cron 이 왜 안 돌렸는지는 /var/log/cron 과 /var/log/secure 에 남습니다: tail /var/log/cron, tail /var/log/secure. su - batch 로 그 계정이 되어 보는 것도 방법입니다',
      'password aged 는 비밀번호 나이(최대 사용일)가 지났다는 뜻입니다: chage -l batch. 90일 정책을 적용한 날부터 계산해 어제 만료됐습니다. 만료된 계정은 cron 도 PAM 에서 막힙니다',
      '사람이 로그인하지 않는 서비스 계정은 만료 대상에서 뺍니다: chage -M 99999 batch (또는 -1). 전체 정책(/etc/login.defs PASS_MAX_DAYS 90)은 그대로 두고, 예외 계정 목록을 점검 보고서에 남깁니다',
    ],
    drill: 'account-lock-policy',
    report: { cause: '보안 조치로 PASS_MAX_DAYS 90 을 batch 계정에도 적용(chage -M 90)해 90일째 비밀번호가 만료, crond 의 PAM account 단계에서 거부되어 정산 배치가 실행되지 않음', prevent: '서비스 계정(batch)은 chage -M 99999 로 만료 제외하고 예외 목록과 사유를 점검 보고서에 기록. 정책 적용 전 cron·서비스를 돌리는 계정 목록 확인, /var/log/cron 의 PAM ERROR 감시' },
  },
  inode: {
    title: '공간은 남았는데 파일을 못 만듦',
    level: 2,
    ticket: [
      '[장애 접수] 운영팀',
      '"새벽부터 알림 발송이 멈췄고, 로그를 남기려 해도 No space left on device 가 나와요. 그런데 df -h 로 보면 / 가 절반도 안 찼습니다. 디스크가 고장 난 건가요?"',
      '대상 서버: 지금 접속한 서버 (notifier 서비스, 큐 폴더 /var/spool/notifier)',
    ],
    hints: [
      'df -h 는 공간만 봅니다. 파일 개수 한도(inode)는 df -i 로 봅니다. IUse% 가 100% 면 공간이 남아도 새 파일을 못 만듭니다',
      '어디에 파일이 몰렸는지 inode 수로 좁혀 갑니다: du --inodes -xd1 / | sort -n | tail, 이어서 /var, /var/spool ... rm 큐/* 는 파일이 너무 많아 Argument list too long 이 납니다',
      '오래된 파일만 find 로 지웁니다: find /var/spool/notifier/queue -type f -mtime +7 -delete (폴더는 남겨 둠). 그리고 다시 차지 않게 같은 find 를 /etc/cron.d 에 매일 돌도록 남깁니다',
    ],
    drill: 'inode-exhaustion',
    report: { cause: 'notifier 가 보낸 알림 파일을 지우지 않아 /var/spool/notifier/queue 에 파일 수백만 개가 쌓였고 / 의 inode 가 100% 가 되어 공간이 남았는데도 새 파일 생성 실패', prevent: '7일 지난 큐 파일을 지우는 find -mtime +7 -delete 를 /etc/cron.d 에 등록. 감시 항목에 df -h 와 함께 df -i(IUse%) 추가' },
  },
  proxy: {
    title: 'nginx 를 앞에 붙였더니 502 Bad Gateway',
    level: 3,
    ticket: [
      '[장애 접수] 개발팀',
      '"새 API 서버(8080) 앞에 nginx 를 붙였는데 curl localhost 하면 502 Bad Gateway 가 나와요. 백엔드는 curl localhost:8080 으로 직접 치면 잘 됩니다. nginx 설정은 인터넷 예제 그대로인데 뭐가 문제죠?"',
      '대상 서버: 지금 접속한 서버 (nginx → 127.0.0.1:8080 api 서비스)',
    ],
    hints: [
      'curl -I localhost 와 curl localhost:8080 을 비교하고, nginx 가 왜 못 붙었는지 봅니다: tail /var/log/nginx/error.log (111 은 백엔드가 안 받음, 13 은 권한)',
      '(13: Permission denied) 인데 파일이 아니라 네트워크 연결이면 SELinux 를 의심합니다: ausearch -m avc -ts recent, 또는 ausearch -m avc | audit2why. name_connect 거부가 보입니다',
      'SELinux 는 끄지 않습니다: setsebool -P httpd_can_network_connect on (-P 가 있어야 재부팅 뒤에도 유지), getsebool httpd_can_network_connect, curl -I localhost',
    ],
    drill: 'nginx-reverse-proxy-selinux',
    report: { cause: 'SELinux 정책상 nginx(httpd_t)가 8080(http_cache_port_t)으로 나가는 연결이 막혀(name_connect 거부) upstream 연결이 13: Permission denied 로 실패, 502 응답', prevent: 'setsebool -P httpd_can_network_connect on 으로 허용(영구). 리버스 프록시 구성 절차서에 SELinux boolean 확인 항목 추가, setenforce 0 같은 우회는 금지' },
  },
  sshkey: {
    title: '배포 계정 키 로그인이 갑자기 안 됨',
    level: 2,
    ticket: [
      '[장애 접수] 개발팀',
      '"배포 서버가 deploy 계정으로 키 로그인해서 배포하는데 어제부터 Permission denied (publickey) 로 실패해요. 키는 안 바꿨습니다. 어제 누가 root 로 /home/deploy 권한을 정리했다는 말이 있어요. 배포 서버 키 사본은 /root/deploy_key 에 있습니다."',
      '대상 서버: 지금 접속한 서버 (계정 deploy)',
    ],
    hints: [
      '같은 키로 재현합니다: ssh -i /root/deploy_key -o BatchMode=yes deploy@localhost id. 클라이언트 쪽 메시지는 이유를 안 알려 주니 서버 로그를 봅니다: tail /var/log/secure',
      'Authentication refused: bad ownership or modes 는 sshd 가 홈·~/.ssh·authorized_keys 중 하나를 남이 고칠 수 있다고 보고 키를 거절한 것입니다. ls -ld /home/deploy /home/deploy/.ssh 와 ls -l /home/deploy/.ssh',
      'chown -R deploy:deploy /home/deploy/.ssh, chmod 700 /home/deploy/.ssh, chmod 600 /home/deploy/.ssh/authorized_keys, chmod go-w /home/deploy, 그리고 다시 ssh 로 확인 (로그는 한 번에 하나씩 알려 줍니다)',
    ],
    drill: 'ssh-key-login',
    report: { cause: '권한 정리 작업 중 /home/deploy 가 그룹 쓰기(775), ~/.ssh·authorized_keys 가 root 소유·666 이 되어 sshd StrictModes 가 키 인증을 거절 (bad ownership or modes)', prevent: '홈 go-w, ~/.ssh 700, authorized_keys 600 으로 복구하고 소유자 deploy 로. 계정 홈의 권한 일괄 변경은 금지, 키 로그인 계정은 변경 후 ssh -o BatchMode=yes 로 확인하는 절차 추가' },
  },
  journal: {
    title: '/ 사용률 95% 경보, 앱 로그는 정리된다는데',
    level: 2,
    ticket: [
      '[장애 접수] 모니터링 담당',
      '"이 서버 / 사용률 95% 경보가 며칠째 계속 와요. 개발팀은 애플리케이션 로그는 logrotate 로 7일만 남기고 있어서 자기들 건 아니라고 합니다. 곧 100% 가 될 것 같아요."',
      '대상 서버: 지금 접속한 서버 (/ = /dev/mapper/rl-root)',
    ],
    hints: [
      'df -h / 로 확인하고, 어디가 큰지 좁혀 갑니다: du -sh /var/* | sort -h, 그다음 du -sh /var/log/* | sort -h',
      '/var/log/journal 이 크다면 journald(시스템 저널)입니다: journalctl --disk-usage. 왜 이렇게 커졌는지 설정을 봅니다: grep -v "^#" /etc/systemd/journald.conf',
      'journald.conf 의 SystemMaxUse 를 2G 처럼 적당히 고치고 systemctl restart systemd-journald (재시작 때 넘치는 보관 파일을 지움). 당장 비우려면 journalctl --vacuum-size=2G. 디렉터리를 rm -rf 로 지우지는 마세요',
    ],
    drill: 'journald-persist-limit',
    report: { cause: '예전 장애 분석 때 journald.conf 에 SystemMaxUse=40G 로 올려 둔 설정이 남아 시스템 저널이 /var/log/journal 에 약 20G 쌓임', prevent: 'SystemMaxUse=2G 로 바꾸고 systemd-journald 재시작(보관 파일 정리). 임시로 바꾼 설정은 작업 기록에 되돌릴 날짜를 남기고, 디스크 경보 때 journalctl --disk-usage 를 확인 목록에 추가' },
  },
  repo: {
    title: '폐쇄망 서버에 패키지 설치가 안 됨',
    level: 3,
    ticket: [
      '[장애 접수] 보안관제팀',
      '"인터넷이 막힌 운영망 서버에서 패킷을 떠 봐야 해서 tcpdump 를 설치하려는데 dnf 가 에러만 내요. 서버 가상 DVD 드라이브에 설치 ISO 는 넣어 뒀습니다."',
      '대상 서버: 지금 접속한 서버 (외부 인터넷 안 됨, /dev/sr0 에 Rocky 9 설치 DVD)',
    ],
    hints: [
      'dnf install -y tcpdump 의 에러를 끝까지 읽습니다: Curl error (6) Could not resolve host 는 인터넷 저장소에 못 간다는 뜻. dnf repolist all 로 켜진 저장소를 봅니다',
      'DVD 를 붙여 로컬 저장소로 씁니다: mkdir -p /mnt/iso, mount /dev/sr0 /mnt/iso, ls /mnt/iso (BaseOS 와 AppStream 두 개). 인터넷 저장소는 꺼야 dnf 가 매번 헤매지 않습니다',
      "/etc/yum.repos.d/local.repo 에 [local-baseos] baseurl=file:///mnt/iso/BaseOS 와 [local-appstream] baseurl=file:///mnt/iso/AppStream (gpgcheck=1, gpgkey=file:///etc/pki/rpm-gpg/RPM-GPG-KEY-Rocky-9), dnf config-manager --set-disabled baseos appstream extras, dnf repolist, dnf install -y tcpdump",
    ],
    drill: 'local-repo-iso',
    report: { cause: '외부 인터넷이 없는 망에서 기본 인터넷 저장소(mirrorlist)만 켜져 있어 dnf 메타데이터 다운로드 실패(Curl error 6)', prevent: '설치 DVD 를 /mnt/iso 에 붙여 로컬 저장소(BaseOS·AppStream) 구성, 인터넷 저장소 비활성화 후 tcpdump 설치. 폐쇄망 서버 표준 구성에 로컬 저장소(또는 사내 미러)와 fstab 마운트 포함' },
  },
  port: {
    title: '점검 재부팅 뒤 홈페이지 대신 테스트 페이지가 나옴',
    level: 1,
    ticket: [
      '[장애 접수] 마케팅팀',
      '"어젯밤 정기 점검으로 서버를 재부팅한 뒤부터 홈페이지 주소로 들어가면 우리 사이트 대신 영문 테스트 페이지가 나와요. 사이트는 nginx 로 돌린다고 들었습니다."',
      '대상 서버: 지금 접속한 서버 (웹 서버 nginx, 사이트 파일 /usr/share/nginx/html)',
    ],
    hints: [
      'systemctl status nginx 로 상태를 보고, journalctl -u nginx 로 왜 못 떴는지 봅니다. 그리고 curl -I localhost 의 Server: 줄로 지금 누가 응답하는지',
      '80 번을 누가 잡고 있는지: ss -tlnp | grep :80. 같은 포트는 한 프로그램만 쓸 수 있습니다. systemctl is-enabled 로 재부팅 때 누가 먼저 뜨게 되어 있는지도 봅니다',
      'systemctl disable --now httpd (필요 없는 쪽을 끄고 부팅 때도 안 뜨게), systemctl enable --now nginx, curl -I localhost',
    ],
    drill: 'port-not-reachable',
    report: { cause: '테스트용으로 설치된 httpd 가 부팅 자동 시작(enabled)으로 80 번을 먼저 잡아, nginx 가 bind() 실패(98: Address already in use)로 기동하지 못함', prevent: 'httpd 중지·자동 시작 해제, nginx 기동·자동 시작 확인. 점검 재부팅 뒤 확인 목록에 curl -I 로 Server 헤더 확인 추가, 안 쓰는 패키지는 제거' },
  },
  sudo: {
    title: 'sudoers 고친 뒤 아무도 sudo 가 안 됨',
    level: 2,
    ticket: [
      '[장애 접수] 운영팀',
      '"배포 계정 deploy 가 shopapi 재시작만 할 수 있게 어제 /etc/sudoers.d 에 파일을 하나 만들었어요. 그 뒤로 운영팀 전원이 sudo 를 치면 parse error 가 납니다. 지금은 콘솔 root 로 들어와 있어요. deploy 는 systemctl restart shopapi 만 비밀번호 없이 되면 됩니다."',
      '대상 서버: 지금 접속한 서버 (/etc/sudoers.d/deploy)',
    ],
    hints: [
      'visudo -c 로 어느 파일 몇째 줄이 틀렸는지, 권한이 맞는지(0440) 먼저 봅니다. cat /etc/sudoers.d/deploy',
      '태그 뒤에는 콜론이 붙습니다: NOPASSWD: 명령. 파일을 지우면 sudo 는 살아나지만 deploy 의 권한이 없어지고, ALL 을 주면 너무 넓습니다',
      "printf 'deploy ALL=(root) NOPASSWD: /usr/bin/systemctl restart shopapi\\n' > /etc/sudoers.d/deploy, chmod 440 /etc/sudoers.d/deploy, visudo -c, 그리고 sudo -l -U deploy",
    ],
    drill: 'sudoers-limited-command',
    report: { cause: '/etc/sudoers.d/deploy 의 NOPASSWD 뒤 콜론 누락(문법 오류)으로 sudoers 전체를 읽지 못해 모든 사용자의 sudo 불가. 파일 권한도 0644 였음', prevent: '규칙 수정, 권한 0440. sudoers 는 visudo(또는 visudo -cf 파일)로만 고치고, 바꾼 뒤 다른 세션에서 sudo 를 시험하고 나서 root 세션을 닫는 절차로 변경' },
  },
  nofile: {
    title: '접속이 몰리면 게이트웨이가 죽음',
    level: 3,
    ticket: [
      '[장애 접수] 개발팀',
      '"점심시간처럼 접속이 몰릴 때마다 API 게이트웨이가 죽어요. 로그에 Too many open files 가 있어서 어제 /etc/security/limits.conf 에 nofile 을 65535 로 올렸는데 오늘도 똑같이 죽었습니다."',
      '대상 서버: 지금 접속한 서버 (gateway 서비스, 실행 계정 gw)',
    ],
    hints: [
      'journalctl -u gateway -n 20 으로 오류를 보고, 서비스가 실제로 받은 한도를 봅니다: systemctl show gateway -p LimitNOFILE,LimitNOFILESoft (앱이 보통 부딪히는 건 soft 값 1024). 떠 있는 프로세스는 cat /proc/$(pidof gateway)/limits',
      'limits.conf 는 로그인(PAM) 세션에만 적용되고 systemd 서비스에는 먹지 않습니다. 서비스 한도는 unit 의 LimitNOFILE 로 정하고, 원본 unit 대신 drop-in(systemctl edit)으로 덧붙입니다',
      "mkdir -p /etc/systemd/system/gateway.service.d, printf '[Service]\\nLimitNOFILE=65535\\n' > /etc/systemd/system/gateway.service.d/override.conf, systemctl daemon-reload, systemctl restart gateway, 그리고 systemctl show gateway -p LimitNOFILE",
    ],
    drill: 'systemd-limit-dropin',
    report: { cause: 'gateway 서비스의 열린 파일 한도가 systemd 기본값(soft 1024)이라 접속이 몰리면 Too many open files 로 종료. limits.conf 변경은 systemd 서비스에 적용되지 않아 효과 없었음', prevent: 'drop-in(override.conf)으로 LimitNOFILE=65535 적용, 서비스 한도 변경은 systemctl show 로 확인하는 절차 추가, 열린 파일 수 모니터링' },
  },
  lvm: {
    title: '/data 가 꽉 차서 파일이 안 올라감',
    level: 2,
    ticket: [
      '[장애 접수] 업무팀',
      '"자료실에 파일을 올리면 저장 공간이 부족하다고 나와요. 자료는 지우면 안 되는 거라 정리는 어렵습니다. 스토리지 담당자가 오늘 아침 서버에 10G 디스크를 하나 더 붙여 줬다고 합니다."',
      '대상 서버: 지금 접속한 서버 (/data, 볼륨 그룹 datavg)',
    ],
    hints: [
      '어디가 찼는지: df -h /data. 그 파일시스템이 어떤 LV 인지는 df 의 장치 이름(/dev/mapper/datavg-data)이나 lsblk',
      '새 디스크 찾기: lsblk 에서 아무 데도 안 쓰는 디스크(마운트·파티션 없음). 그리고 vgs 로 datavg 에 남은 공간(VFree) 확인',
      'pvcreate /dev/sdc, vgextend datavg /dev/sdc, lvextend -r -l +100%FREE /dev/datavg/data (-r 이 xfs_growfs 까지), 그다음 df -h /data',
    ],
    drill: 'lvm-add-extend',
    report: { cause: '/data(datavg-data, xfs) 사용률 100% 로 업로드 실패. 보관 자료라 삭제 불가', prevent: '새 디스크(/dev/sdc)를 datavg 에 넣고 LV·파일시스템 확장. 사용률 80% 경보 설정, 자료 증가 추세를 보고 다음 증설 시점 미리 계획' },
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

export const INCIDENT_TITLES = Object.fromEntries(Object.entries(SCENARIOS).map(([k, v]) => [k, v.title]));
/** 안내 화면용 공개 정보 */
export const INCIDENT_LIST = Object.entries(SCENARIOS).map(([key, v]) => ({ key, title: v.title, level: v.level, ticket: v.ticket, hints: v.hints, drill: v.drill }));
